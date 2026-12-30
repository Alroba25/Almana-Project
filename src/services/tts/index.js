const { ApiError } = require('../../utils/ApiError');
const { SUPPORTED_LANGUAGES } = require('../../utils/languages');
const { TtsProviderError } = require('./errors');
const { createGeminiTtsProvider } = require('./gemini.tts.provider');
const {
  buildApprovedMedicineSpeechScript,
  computeApprovedContentHash,
} = require('./script-builder');

function resolveTtsProvider(config, deps = {}) {
  if (deps.ttsProvider) {
    return deps.ttsProvider;
  }

  const providerName = config?.TTS_PROVIDER || 'gemini';
  if (providerName === 'gemini') {
    const apiKey = (config?.GEMINI_TTS_API_KEY || config?.GEMINI_API_KEY || '').trim();
    if (!apiKey) {
      throw new ApiError(503, 'Speech generation service is not configured', [
        { code: 'TTS_NOT_CONFIGURED' },
      ]);
    }
    return createGeminiTtsProvider(config, {
      fetchImpl: deps.ttsFetchImpl || deps.fetchImpl,
      timeoutMs: deps.ttsTimeoutMs,
      maxRetries: deps.ttsMaxRetries,
      retryBaseDelayMs: deps.ttsRetryBaseDelayMs,
      fallbackModels: deps.ttsFallbackModels,
      logger: deps.logger,
    });
  }

  throw new ApiError(503, 'Speech generation service is not configured', [
    { code: 'TTS_NOT_CONFIGURED' },
  ]);
}

function mapTtsReasonToPublicErrorCode(reasonCode) {
  switch (reasonCode) {
    case 'TTS_QUOTA_EXHAUSTED':
      return 'AUDIO_QUOTA_EXHAUSTED';
    case 'TTS_RATE_LIMITED':
      return 'AUDIO_RATE_LIMITED';
    case 'TTS_OVERLOADED':
    case 'TTS_TIMEOUT':
    case 'TTS_PROVIDER_ERROR':
      return 'AUDIO_SERVICE_UNAVAILABLE';
    case 'TTS_NOT_CONFIGURED':
    case 'TTS_INVALID_API_KEY':
      return 'AUDIO_NOT_CONFIGURED';
    default:
      return 'AUDIO_GENERATION_FAILED';
  }
}

function createEmptyAudioMetaEntry(language) {
  return {
    url: null,
    publicId: null,
    language,
    generatedAt: null,
    contentHash: null,
    status: 'not_generated',
    errorCode: null,
    retryAfter: null,
  };
}

function ensureAudioMetaContainer(doc) {
  if (!doc.audioMeta || typeof doc.audioMeta !== 'object') {
    doc.audioMeta = {};
  }
  for (const lang of SUPPORTED_LANGUAGES) {
    if (!doc.audioMeta[lang] || typeof doc.audioMeta[lang] !== 'object') {
      doc.audioMeta[lang] = createEmptyAudioMetaEntry(lang);
    } else if (!doc.audioMeta[lang].language) {
      doc.audioMeta[lang].language = lang;
    }
  }
}

function withLean(query) {
  return typeof query?.lean === 'function' ? query.lean() : query;
}

async function isAudioPublicIdReferencedByOtherMedicine(
  MedicineModel,
  publicId,
  excludeMedicineId,
) {
  if (!publicId) return false;
  const query = MedicineModel.findOne({
    _id: { $ne: excludeMedicineId },
    $or: SUPPORTED_LANGUAGES.map((lang) => ({
      [`audioMeta.${lang}.publicId`]: publicId,
    })),
  });
  const doc = await withLean(
    typeof query?.select === 'function' ? query.select('_id') : query,
  ).exec();
  return Boolean(doc);
}

const MAX_CONCURRENT_AUDIO_JOBS = 2;

function createMedicineAudioLifecycleService({
  config,
  deps = {},
  MedicineModel,
  cloudinaryService,
}) {
  const logger = deps.logger;
  const activeJobs = new Set();
  const maxConcurrentJobs =
    Number.isInteger(deps.maxConcurrentAudioJobs) &&
    deps.maxConcurrentAudioJobs > 0
      ? deps.maxConcurrentAudioJobs
      : MAX_CONCURRENT_AUDIO_JOBS;
  let runningJobsCount = 0;
  const jobWaitQueue = [];

  function acquireAudioSlot() {
    if (runningJobsCount < maxConcurrentJobs) {
      runningJobsCount += 1;
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      jobWaitQueue.push(resolve);
    });
  }

  function releaseAudioSlot() {
    const next = jobWaitQueue.shift();
    if (next) {
      next();
    } else {
      runningJobsCount = Math.max(0, runningJobsCount - 1);
    }
  }

  function isAudioPipelineConfigured() {
    if (deps.ttsProvider && cloudinaryService.isConfigured()) {
      return true;
    }
    const hasTtsKey = Boolean(
      (config?.GEMINI_TTS_API_KEY || config?.GEMINI_API_KEY || '').trim(),
    );
    return hasTtsKey && cloudinaryService.isConfigured();
  }

  async function generateAudioForLanguage({
    medicineId,
    language,
    force = false,
  }) {
    const medicine = await MedicineModel.findById(medicineId).exec();
    if (!medicine) {
      return { skipped: true, reason: 'MEDICINE_NOT_FOUND' };
    }

    const sourceLanguage = medicine.sourceLanguage || 'en';
    const supportedLanguages = Array.isArray(medicine.supportedLanguages)
      ? medicine.supportedLanguages
      : [...SUPPORTED_LANGUAGES];
    const translationStatus = medicine.translationStatus || {};
    const isApproved =
      language === sourceLanguage || translationStatus[language] === 'approved';

    if (!supportedLanguages.includes(language) || !isApproved) {
      return { skipped: true, reason: 'LANGUAGE_NOT_APPROVED' };
    }

    ensureAudioMetaContainer(medicine);
    const contentHash = computeApprovedContentHash(medicine, language);
    const script = buildApprovedMedicineSpeechScript(medicine, language);

    if (!script) {
      return { skipped: true, reason: 'EMPTY_SCRIPT' };
    }

    const existingMeta = medicine.audioMeta[language];
    if (
      !force &&
      existingMeta?.status === 'ready' &&
      existingMeta?.contentHash === contentHash &&
      existingMeta?.url
    ) {
      return { skipped: true, reason: 'ALREADY_UP_TO_DATE' };
    }

    const previousPublicId = existingMeta?.publicId || null;

    // Mark as generating before calling TTS provider (avoid spreading Mongoose subdocs)
    medicine.audioMeta[language] = {
      url: null,
      publicId: previousPublicId,
      language,
      generatedAt: existingMeta?.generatedAt ?? null,
      contentHash: existingMeta?.contentHash ?? null,
      status: 'generating',
      errorCode: null,
      retryAfter: null,
    };
    await medicine.save();

    let uploadedAsset = null;
    let currentStage = 'tts_generation';

    try {
      const provider = resolveTtsProvider(config, deps);
      const synthesized = await provider.synthesize({ language, text: script });

      currentStage = 'audio_conversion';
      if (!Buffer.isBuffer(synthesized?.audioBuffer) || synthesized.audioBuffer.length === 0) {
        throw new TtsProviderError(
          'TTS_AUDIO_CONVERSION_FAILED',
          'Generated audio buffer is empty',
          { stage: 'audio_conversion' },
        );
      }

      currentStage = 'cloudinary_upload';
      uploadedAsset = await cloudinaryService.uploadMedicineAudio({
        buffer: synthesized.audioBuffer,
        mimeType: synthesized.mimeType,
        medicineId: String(medicineId),
        language,
      });

      currentStage = 'db_persistence';
      // Re-fetch medicine to verify content has not changed or been deleted during generation
      const freshMedicine = await MedicineModel.findById(medicineId).exec();
      if (!freshMedicine) {
        await cloudinaryService.deleteAsset({
          publicId: uploadedAsset.publicId,
          resourceType: 'video',
        });
        return { skipped: true, reason: 'MEDICINE_DELETED_DURING_GENERATION' };
      }

      const freshSource = freshMedicine.sourceLanguage || 'en';
      const freshSupported = Array.isArray(freshMedicine.supportedLanguages)
        ? freshMedicine.supportedLanguages
        : [...SUPPORTED_LANGUAGES];
      const freshApproved =
        language === freshSource ||
        freshMedicine.translationStatus?.[language] === 'approved';
      const freshHash = computeApprovedContentHash(freshMedicine, language);

      if (
        !freshSupported.includes(language) ||
        !freshApproved ||
        freshHash !== contentHash
      ) {
        await cloudinaryService.deleteAsset({
          publicId: uploadedAsset.publicId,
          resourceType: 'video',
        });
        return { skipped: true, reason: 'CONTENT_CHANGED_DURING_GENERATION' };
      }

      ensureAudioMetaContainer(freshMedicine);
      if (!freshMedicine.audioFiles || typeof freshMedicine.audioFiles !== 'object') {
        freshMedicine.audioFiles = { ar: null, en: null, ku: null, hi: null };
      }

      freshMedicine.audioFiles[language] = uploadedAsset.url;
      freshMedicine.audioMeta[language] = {
        url: uploadedAsset.url,
        publicId: uploadedAsset.publicId,
        language,
        generatedAt: new Date(),
        contentHash,
        status: 'ready',
        errorCode: null,
        retryAfter: null,
      };

      await freshMedicine.save();

      // Safely clean up replaced audio asset only after DB update succeeds
      if (previousPublicId && previousPublicId !== uploadedAsset.publicId) {
        const stillReferenced = await isAudioPublicIdReferencedByOtherMedicine(
          MedicineModel,
          previousPublicId,
          medicineId,
        );
        if (!stillReferenced) {
          await cloudinaryService.deleteAsset({
            publicId: previousPublicId,
            resourceType: 'video',
          });
        }
      }

      logger?.info?.(
        {
          event: 'medicine.audio_generation.completed',
          medicineId: String(medicineId),
          language,
          model: synthesized.model || null,
          bytes: synthesized.audioBuffer.length,
        },
        'Automatic audio generation completed',
      );

      return { status: 'ready', url: uploadedAsset.url };
    } catch (error) {
      // Clean up newly uploaded asset if DB save threw after upload
      if (uploadedAsset?.publicId) {
        await cloudinaryService.deleteAsset({
          publicId: uploadedAsset.publicId,
          resourceType: 'video',
        });
      }

      const failureStage =
        error instanceof TtsProviderError && error.stage
          ? error.stage
          : currentStage;
      const reasonCode =
        error instanceof TtsProviderError
          ? error.code
          : error instanceof ApiError
            ? error.errors?.[0]?.code || `HTTP_${error.statusCode}`
            : 'TTS_GENERATION_FAILED';
      const httpStatus =
        error instanceof TtsProviderError
          ? error.httpStatus
          : error instanceof ApiError
            ? error.statusCode
            : null;
      const upstreamStatus =
        error instanceof TtsProviderError ? error.upstreamStatus : null;
      const publicErrorCode = mapTtsReasonToPublicErrorCode(reasonCode);
      const retryAfter =
        error instanceof TtsProviderError &&
        Number.isFinite(error.retryAfterMs) &&
        error.retryAfterMs > 0
          ? new Date(Date.now() + error.retryAfterMs)
          : null;

      logger?.warn?.(
        {
          event: 'medicine.audio_generation.failed',
          medicineId: String(medicineId),
          language,
          stage: failureStage,
          reasonCode,
          publicErrorCode,
          httpStatus,
          upstreamStatus,
          retryAfter: retryAfter ? retryAfter.toISOString() : null,
        },
        'Automatic audio generation failed; approved text preserved',
      );

      // Preserve approved text and mark audio status as failed with sanitized error metadata
      const latest = await MedicineModel.findById(medicineId).exec();
      if (latest) {
        ensureAudioMetaContainer(latest);
        const currentMeta = latest.audioMeta[language];
        latest.audioMeta[language] = {
          url: null,
          publicId: currentMeta?.publicId ?? previousPublicId,
          language,
          generatedAt: currentMeta?.generatedAt ?? null,
          contentHash: currentMeta?.contentHash ?? null,
          status: 'failed',
          errorCode: publicErrorCode,
          retryAfter,
        };
        if (latest.audioFiles && typeof latest.audioFiles === 'object') {
          latest.audioFiles[language] = null;
        }
        await latest.save();
      }

      return {
        status: 'failed',
        stage: failureStage,
        reasonCode,
        errorCode: publicErrorCode,
        retryAfter: retryAfter ? retryAfter.toISOString() : null,
      };
    }
  }

  function scheduleForApprovedLanguages(medicineDoc, languages, options = {}) {
    if (!Array.isArray(languages) || languages.length === 0) {
      return Promise.resolve();
    }

    // Do not mark generating/failed automatically when neither TTS nor Cloudinary is configured
    // unless explicitly requested (such as an Admin Retry action)
    if (!options.explicit && !isAudioPipelineConfigured()) {
      return Promise.resolve();
    }

    const medicineId = medicineDoc._id
      ? medicineDoc._id.toString()
      : String(medicineDoc.id);
    const uniqueLanguages = Array.from(new Set(languages));

    const interLanguageDelayMs = Number.isFinite(deps.ttsLanguageDelayMs)
      ? Math.max(0, deps.ttsLanguageDelayMs)
      : config?.NODE_ENV === 'test'
        ? 0
        : 1_500;

    const runAll = async () => {
      await acquireAudioSlot();
      try {
        for (let idx = 0; idx < uniqueLanguages.length; idx += 1) {
          const language = uniqueLanguages[idx];
          await generateAudioForLanguage({
            medicineId,
            language,
            force: Boolean(options.force),
          });
          if (interLanguageDelayMs > 0 && idx < uniqueLanguages.length - 1) {
            await new Promise((resolve) => setTimeout(resolve, interLanguageDelayMs));
          }
        }
      } finally {
        releaseAudioSlot();
      }
    };

    const jobPromise = runAll()
      .catch((err) => {
        logger?.error?.(
          { event: 'medicine.audio_job.unhandled', medicineId, reason: err?.message },
          'Unhandled error in background audio generation job',
        );
      })
      .finally(() => {
        activeJobs.delete(jobPromise);
      });

    activeJobs.add(jobPromise);

    if (deps.awaitAudioGeneration || options.awaitCompletion) {
      return jobPromise;
    }

    return Promise.resolve();
  }

  async function waitForPendingJobs() {
    while (activeJobs.size > 0) {
      await Promise.allSettled(Array.from(activeJobs));
    }
  }

  return {
    isAudioPipelineConfigured,
    generateAudioForLanguage,
    scheduleForApprovedLanguages,
    waitForPendingJobs,
  };
}

module.exports = {
  TtsProviderError,
  resolveTtsProvider,
  createMedicineAudioLifecycleService,
  createEmptyAudioMetaEntry,
  ensureAudioMetaContainer,
  isAudioPublicIdReferencedByOtherMedicine,
};
