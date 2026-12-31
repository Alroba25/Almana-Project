const {
  Medicine,
  hasTranslationEntryContent,
  normalizeMedicineImage,
  normalizeSourceLanguage,
  normalizeSupportedLanguages,
  normalizeTranslationStatus,
  toAdminMedicine,
} = require('../models/Medicine');
const { createCloudinaryService } = require('../services/cloudinary.service');
const { createTranslationService } = require('../services/translation');
const {
  createEmptyAudioMetaEntry,
  createMedicineAudioLifecycleService,
  ensureAudioMetaContainer,
  isAudioPublicIdReferencedByOtherMedicine,
  resolveTtsProvider,
} = require('../services/tts');
const {
  buildApprovedMedicineSpeechScript,
  computeApprovedContentHash,
} = require('../services/tts/script-builder');
const { ApiError } = require('../utils/ApiError');
const { asyncHandler } = require('../utils/asyncHandler');
const { DEFAULT_LANGUAGE, SUPPORTED_LANGUAGES } = require('../utils/languages');
const {
  buildPublicMedicineUrl,
  generateQrImageDataUrl,
  generateQrSvg,
  generateQrToken,
} = require('../utils/qr');
const { sendSuccess } = require('../utils/response');

function withLean(query) {
  return typeof query?.lean === 'function' ? query.lean() : query;
}

async function isImagePublicIdReferencedByOtherMedicine(
  MedicineModel,
  publicId,
  excludeMedicineId,
) {
  if (!publicId) return false;
  const query = MedicineModel.findOne({
    _id: { $ne: excludeMedicineId },
    'image.publicId': publicId,
  });
  const doc = await withLean(
    typeof query?.select === 'function' ? query.select('_id') : query,
  ).exec();
  return Boolean(doc);
}

function buildInitialAudioMeta() {
  const audioMeta = {};
  for (const lang of SUPPORTED_LANGUAGES) {
    audioMeta[lang] = createEmptyAudioMetaEntry(lang);
  }
  return audioMeta;
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function mergeTranslations(existing = {}, updates = {}) {
  const merged = {};
  for (const lang of SUPPORTED_LANGUAGES) {
    const current = existing?.[lang] ?? {};
    const incoming = updates?.[lang] ?? {};
    merged[lang] = {
      name: incoming.name !== undefined ? incoming.name : (current.name ?? ''),
      description:
        incoming.description !== undefined
          ? incoming.description
          : (current.description ?? ''),
      indications:
        incoming.indications !== undefined
          ? incoming.indications
          : (current.indications ?? ''),
      warnings:
        incoming.warnings !== undefined
          ? incoming.warnings
          : (current.warnings ?? ''),
      sideEffects:
        incoming.sideEffects !== undefined
          ? incoming.sideEffects
          : (current.sideEffects ?? ''),
      usageInstructions:
        incoming.usageInstructions !== undefined
          ? incoming.usageInstructions
          : (current.usageInstructions ?? ''),
    };
  }
  return merged;
}

function mergeAudioFiles(existing = {}, updates = {}) {
  const merged = {};
  for (const lang of SUPPORTED_LANGUAGES) {
    if (updates && Object.prototype.hasOwnProperty.call(updates, lang)) {
      merged[lang] = updates[lang] ?? null;
    } else {
      merged[lang] = existing?.[lang] ?? null;
    }
  }
  return merged;
}

function buildInitialTranslationStatus({
  sourceLanguage,
  translations,
  incomingStatus,
  usesWorkflowFields,
}) {
  const status = {};

  for (const lang of SUPPORTED_LANGUAGES) {
    if (incomingStatus && incomingStatus[lang] !== undefined) {
      status[lang] = incomingStatus[lang];
    } else if (lang === sourceLanguage) {
      status[lang] = 'approved';
    } else if (hasTranslationEntryContent(translations[lang])) {
      // Legacy callers omitting all workflow fields preserve v1 direct-authoring behavior;
      // new workflow submissions never auto-approve target translations unless explicitly approved.
      status[lang] = usesWorkflowFields ? 'needs_review' : 'approved';
    } else {
      status[lang] = 'not_translated';
    }
  }

  return status;
}

function mergeTranslationStatus(existingDoc, updates, nextSourceLanguage) {
  const current = normalizeTranslationStatus(existingDoc);
  const incomingStatus = updates.translationStatus || {};
  const incomingTranslations = updates.translations || {};
  const merged = {};

  for (const lang of SUPPORTED_LANGUAGES) {
    if (incomingStatus[lang] !== undefined) {
      merged[lang] = incomingStatus[lang];
    } else if (lang === nextSourceLanguage) {
      merged[lang] = 'approved';
    } else if (
      incomingTranslations[lang] !== undefined &&
      hasTranslationEntryContent(incomingTranslations[lang]) &&
      current[lang] === 'not_translated'
    ) {
      merged[lang] = 'needs_review';
    } else {
      merged[lang] = current[lang];
    }
  }

  return merged;
}

function createMedicineController(config, deps = {}) {
  const MedicineModel = deps.MedicineModel || Medicine;
  const translationService = createTranslationService(config, {
    translationProvider: deps.translationProvider,
    fetchImpl: deps.fetchImpl,
    translationTimeoutMs: deps.translationTimeoutMs,
    translationMaxRetries: deps.translationMaxRetries,
    translationRetryBaseDelayMs: deps.translationRetryBaseDelayMs,
    translationFallbackModels: deps.translationFallbackModels,
    logger: deps.logger,
  });
  const cloudinaryService = createCloudinaryService(config, {
    cloudinaryClient: deps.cloudinaryClient,
    logger: deps.logger,
  });
  const audioLifecycle = createMedicineAudioLifecycleService({
    config,
    deps,
    MedicineModel,
    cloudinaryService,
  });

  if (typeof deps.onAudioLifecycleCreated === 'function') {
    deps.onAudioLifecycleCreated(audioLifecycle);
  }

  function serializeAdminMedicine(doc) {
    const serialized = toAdminMedicine(doc);
    if (serialized.qrCode?.token) {
      serialized.qrCode = {
        ...serialized.qrCode,
        url: buildPublicMedicineUrl(config.PUBLIC_APP_URL, serialized.qrCode.token),
      };
    }
    return serialized;
  }

  return {
    createMedicine: asyncHandler(async (req, res) => {
      const body = req.validated?.body ?? req.body;
      const qrToken = generateQrToken();
      const qrUrl = buildPublicMedicineUrl(config.PUBLIC_APP_URL, qrToken);

      const usesWorkflowFields =
        body.sourceLanguage !== undefined ||
        body.supportedLanguages !== undefined ||
        body.translationStatus !== undefined;

      const sourceLanguage = body.sourceLanguage ?? DEFAULT_LANGUAGE;
      const supportedLanguages =
        body.supportedLanguages !== undefined
          ? [...body.supportedLanguages]
          : [...SUPPORTED_LANGUAGES];
      const translations = mergeTranslations({}, body.translations);
      const translationStatus = buildInitialTranslationStatus({
        sourceLanguage,
        translations,
        incomingStatus: body.translationStatus,
        usesWorkflowFields,
      });
      const audioFiles = mergeAudioFiles({}, body.audioFiles);
      const audioMeta = buildInitialAudioMeta();
      const image = body.image ? normalizeMedicineImage(body.image) : null;

      const candidateDoc = {
        name: body.name,
        genericName: body.genericName,
        description: body.description ?? '',
        indications: body.indications ?? '',
        warnings: body.warnings ?? '',
        sideEffects: body.sideEffects ?? '',
        usageInstructions: body.usageInstructions ?? '',
        sourceLanguage,
        supportedLanguages,
        translationStatus,
        translations,
      };

      const langsToGenerate = [];
      if (audioLifecycle.isAudioPipelineConfigured()) {
        for (const lang of supportedLanguages) {
          const isApproved =
            lang === sourceLanguage || translationStatus[lang] === 'approved';
          if (!isApproved) continue;
          if (audioFiles[lang]) continue;
          if (!buildApprovedMedicineSpeechScript(candidateDoc, lang)) continue;
          audioMeta[lang].status = 'generating';
          langsToGenerate.push(lang);
        }
      }

      const created = await MedicineModel.create({
        ...candidateDoc,
        image,
        audioFiles,
        audioMeta,
        qrCode: {
          token: qrToken,
          url: qrUrl,
          generatedAt: new Date(),
        },
        isActive: body.isActive ?? true,
      });

      await audioLifecycle.scheduleForApprovedLanguages(
        created,
        langsToGenerate,
      );

      const finalDoc = deps.awaitAudioGeneration
        ? (await MedicineModel.findById(created._id).exec()) || created
        : created;

      const qrImageDataUrl = await generateQrImageDataUrl(qrUrl);

      sendSuccess(res, {
        statusCode: 201,
        message: 'Medicine created successfully',
        data: {
          medicine: serializeAdminMedicine(finalDoc),
          qrImageDataUrl,
        },
      });
    }),

    getAllMedicines: asyncHandler(async (req, res) => {
      const query = req.validated?.query ?? {};
      const filter = {};

      if (query.isActive !== undefined) {
        filter.isActive = query.isActive;
      }

      if (query.search) {
        const pattern = new RegExp(escapeRegex(query.search), 'i');
        filter.$or = [{ name: pattern }, { genericName: pattern }];
      }

      const docs = await withLean(
        MedicineModel.find(filter).sort({ createdAt: -1 }),
      ).exec();

      const medicines = docs.map(serializeAdminMedicine);

      sendSuccess(res, {
        message: 'Medicines retrieved successfully',
        data: {
          medicines,
          count: medicines.length,
        },
      });
    }),

    getMedicineById: asyncHandler(async (req, res) => {
      const { id } = req.validated?.params ?? req.params;
      const doc = await withLean(MedicineModel.findById(id)).exec();

      if (!doc) {
        throw ApiError.notFound('Medicine not found');
      }

      sendSuccess(res, {
        message: 'Medicine retrieved successfully',
        data: {
          medicine: serializeAdminMedicine(doc),
        },
      });
    }),

    updateMedicine: asyncHandler(async (req, res) => {
      const { id } = req.validated?.params ?? req.params;
      const updates = req.validated?.body ?? req.body;

      const existing = await MedicineModel.findById(id).exec();
      if (!existing) {
        throw ApiError.notFound('Medicine not found');
      }

      const currentSource = normalizeSourceLanguage(existing.sourceLanguage);
      const currentSupported = normalizeSupportedLanguages(
        existing.supportedLanguages,
        currentSource,
      );

      const nextSource =
        updates.sourceLanguage !== undefined
          ? updates.sourceLanguage
          : currentSource;
      const nextSupported =
        updates.supportedLanguages !== undefined
          ? [...updates.supportedLanguages]
          : currentSupported;

      if (!nextSupported.includes(nextSource)) {
        throw ApiError.validation('Request validation failed', [
          {
            field: 'body.supportedLanguages',
            message: `supportedLanguages must include sourceLanguage "${nextSource}"`,
            code: 'custom',
          },
        ]);
      }

      const prevHashes = {};
      for (const lang of SUPPORTED_LANGUAGES) {
        prevHashes[lang] = computeApprovedContentHash(existing, lang);
      }
      ensureAudioMetaContainer(existing);

      const directFields = [
        'name',
        'genericName',
        'description',
        'indications',
        'warnings',
        'sideEffects',
        'usageInstructions',
        'isActive',
      ];

      for (const field of directFields) {
        if (updates[field] !== undefined) {
          existing[field] = updates[field];
        }
      }

      if (updates.image !== undefined) {
        existing.image = updates.image
          ? normalizeMedicineImage(updates.image)
          : null;
      }

      existing.sourceLanguage = nextSource;
      existing.supportedLanguages = nextSupported;

      if (updates.translations) {
        existing.translations = mergeTranslations(
          existing.translations,
          updates.translations,
        );
      }

      if (
        updates.translationStatus ||
        updates.translations ||
        updates.sourceLanguage !== undefined
      ) {
        existing.translationStatus = mergeTranslationStatus(
          existing,
          updates,
          nextSource,
        );
      }

      if (updates.audioFiles) {
        existing.audioFiles = mergeAudioFiles(
          existing.audioFiles,
          updates.audioFiles,
        );
      }

      if (!existing.audioFiles || typeof existing.audioFiles !== 'object') {
        existing.audioFiles = { ar: null, en: null, ku: null, hi: null };
      }

      const nextTranslationStatus = normalizeTranslationStatus(existing);
      const langsToGenerate = [];
      const pipelineReady = audioLifecycle.isAudioPipelineConfigured();

      for (const lang of SUPPORTED_LANGUAGES) {
        const nextHash = computeApprovedContentHash(existing, lang);
        const contentChanged = nextHash !== prevHashes[lang];
        const currentMeta = existing.audioMeta[lang];
        const hasExplicitLegacyAudio = Boolean(
          updates.audioFiles && updates.audioFiles[lang],
        );

        const hadPreviousAudio = Boolean(
          currentMeta?.url ||
            existing.audioFiles?.[lang] ||
            currentMeta?.status === 'ready' ||
            currentMeta?.status === 'generating',
        );

        // Immediately invalidate outdated audio when text changes
        if (contentChanged && hadPreviousAudio && !hasExplicitLegacyAudio) {
          existing.audioMeta[lang] = {
            url: null,
            publicId: currentMeta?.publicId ?? null,
            language: lang,
            generatedAt: currentMeta?.generatedAt ?? null,
            contentHash: currentMeta?.contentHash ?? null,
            status: 'outdated',
            errorCode: null,
            retryAfter: null,
          };
          existing.audioFiles[lang] = null;
        }

        const isSupported = nextSupported.includes(lang);
        const isApproved =
          lang === nextSource || nextTranslationStatus[lang] === 'approved';

        if (!isSupported || !isApproved || hasExplicitLegacyAudio) {
          continue;
        }

        const updatedMeta = existing.audioMeta[lang];
        const alreadyReadyAndCurrent =
          updatedMeta?.status === 'ready' &&
          updatedMeta?.contentHash === nextHash &&
          Boolean(updatedMeta?.url);
        const hasUntrackedLegacyAudio =
          updatedMeta?.status === 'not_generated' &&
          !updatedMeta?.contentHash &&
          !updatedMeta?.publicId &&
          Boolean(existing.audioFiles?.[lang]);

        if (alreadyReadyAndCurrent || hasUntrackedLegacyAudio) {
          continue;
        }

        const shouldAutoGenerate =
          contentChanged ||
          updatedMeta?.status === 'not_generated' ||
          updatedMeta?.status === 'outdated' ||
          (updatedMeta?.status === 'ready' &&
            updatedMeta?.contentHash !== nextHash);

        if (
          pipelineReady &&
          shouldAutoGenerate &&
          buildApprovedMedicineSpeechScript(existing, lang)
        ) {
          existing.audioMeta[lang] = {
            url: null,
            publicId: updatedMeta?.publicId ?? null,
            language: lang,
            generatedAt: updatedMeta?.generatedAt ?? null,
            contentHash: updatedMeta?.contentHash ?? null,
            status: 'generating',
            errorCode: null,
            retryAfter: null,
          };
          langsToGenerate.push(lang);
        }
      }

      const saved = await existing.save();

      await audioLifecycle.scheduleForApprovedLanguages(saved, langsToGenerate);

      const finalDoc = deps.awaitAudioGeneration
        ? (await MedicineModel.findById(saved._id).exec()) || saved
        : saved;

      sendSuccess(res, {
        message: 'Medicine updated successfully',
        data: {
          medicine: serializeAdminMedicine(finalDoc),
        },
      });
    }),

    deleteMedicine: asyncHandler(async (req, res) => {
      const { id } = req.validated?.params ?? req.params;
      const deleted = await MedicineModel.findByIdAndDelete(id).exec();

      if (!deleted) {
        throw ApiError.notFound('Medicine not found');
      }

      // Safely clean up Cloudinary image asset if not referenced by another medicine
      if (deleted.image?.publicId) {
        const stillReferenced = await isImagePublicIdReferencedByOtherMedicine(
          MedicineModel,
          deleted.image.publicId,
          id,
        );
        if (!stillReferenced) {
          await cloudinaryService.deleteAsset({
            publicId: deleted.image.publicId,
            resourceType: 'image',
          });
        }
      }

      // Safely clean up Cloudinary audio assets if not referenced by another medicine
      for (const lang of SUPPORTED_LANGUAGES) {
        const audioPublicId = deleted.audioMeta?.[lang]?.publicId;
        if (audioPublicId) {
          const stillReferenced = await isAudioPublicIdReferencedByOtherMedicine(
            MedicineModel,
            audioPublicId,
            id,
          );
          if (!stillReferenced) {
            await cloudinaryService.deleteAsset({
              publicId: audioPublicId,
              resourceType: 'video',
            });
          }
        }
      }

      sendSuccess(res, {
        message: 'Medicine deleted successfully',
        data: { id },
      });
    }),

    uploadStandaloneMedicineImage: asyncHandler(async (req, res) => {
      const uploaded = await cloudinaryService.uploadMedicineImage({
        buffer: req.validatedImage.buffer,
      });

      sendSuccess(res, {
        statusCode: 201,
        message: 'Medicine image uploaded successfully',
        data: {
          image: uploaded,
        },
      });
    }),

    uploadOrReplaceMedicineImage: asyncHandler(async (req, res) => {
      const { id } = req.validated?.params ?? req.params;
      const medicine = await MedicineModel.findById(id).exec();

      if (!medicine) {
        throw ApiError.notFound('Medicine not found');
      }

      const previousPublicId = medicine.image?.publicId || null;

      // Upload new image before modifying database or removing previous asset
      const uploaded = await cloudinaryService.uploadMedicineImage({
        buffer: req.validatedImage.buffer,
      });

      let saved;
      try {
        medicine.image = uploaded;
        saved = await medicine.save();
      } catch (saveError) {
        // Clean up newly uploaded asset if database update fails
        await cloudinaryService.deleteAsset({
          publicId: uploaded.publicId,
          resourceType: 'image',
        });
        throw saveError;
      }

      // Clean up replaced image asset only after database update succeeds
      if (previousPublicId && previousPublicId !== uploaded.publicId) {
        const stillReferenced = await isImagePublicIdReferencedByOtherMedicine(
          MedicineModel,
          previousPublicId,
          id,
        );
        if (!stillReferenced) {
          await cloudinaryService.deleteAsset({
            publicId: previousPublicId,
            resourceType: 'image',
          });
        }
      }

      sendSuccess(res, {
        message: 'Medicine image updated successfully',
        data: {
          medicine: serializeAdminMedicine(saved),
          image: normalizeMedicineImage(saved.image),
        },
      });
    }),

    deleteMedicineImage: asyncHandler(async (req, res) => {
      const { id } = req.validated?.params ?? req.params;
      const medicine = await MedicineModel.findById(id).exec();

      if (!medicine) {
        throw ApiError.notFound('Medicine not found');
      }

      const previousPublicId = medicine.image?.publicId || null;
      medicine.image = null;
      const saved = await medicine.save();

      if (previousPublicId) {
        const stillReferenced = await isImagePublicIdReferencedByOtherMedicine(
          MedicineModel,
          previousPublicId,
          id,
        );
        if (!stillReferenced) {
          await cloudinaryService.deleteAsset({
            publicId: previousPublicId,
            resourceType: 'image',
          });
        }
      }

      sendSuccess(res, {
        message: 'Medicine image removed successfully',
        data: {
          medicine: serializeAdminMedicine(saved),
        },
      });
    }),

    retryMedicineAudio: asyncHandler(async (req, res) => {
      const { id, lang } = req.validated?.params ?? req.params;
      const medicine = await MedicineModel.findById(id).exec();

      if (!medicine) {
        throw ApiError.notFound('Medicine not found');
      }

      const sourceLanguage = normalizeSourceLanguage(medicine.sourceLanguage);
      const supportedLanguages = normalizeSupportedLanguages(
        medicine.supportedLanguages,
        sourceLanguage,
      );
      const translationStatus = normalizeTranslationStatus(medicine);
      const isApproved =
        lang === sourceLanguage || translationStatus[lang] === 'approved';

      if (!supportedLanguages.includes(lang) || !isApproved) {
        throw ApiError.badRequest(
          'Audio can only be generated for supported languages with approved content',
        );
      }

      if (!buildApprovedMedicineSpeechScript(medicine, lang)) {
        throw ApiError.badRequest(
          'No approved content available for audio generation',
        );
      }

      // Validates Cloudinary and TTS provider configuration before queueing background generation
      cloudinaryService.validateConfiguration();
      resolveTtsProvider(config, deps);

      ensureAudioMetaContainer(medicine);
      const currentMeta = medicine.audioMeta[lang];
      medicine.audioMeta[lang] = {
        url: null,
        publicId: currentMeta?.publicId ?? null,
        language: lang,
        generatedAt: currentMeta?.generatedAt ?? null,
        contentHash: currentMeta?.contentHash ?? null,
        status: 'generating',
        errorCode: null,
        retryAfter: null,
      };
      const saved = await medicine.save();

      await audioLifecycle.scheduleForApprovedLanguages(saved, [lang], {
        force: true,
        explicit: true,
      });

      const finalDoc = deps.awaitAudioGeneration
        ? (await MedicineModel.findById(saved._id).exec()) || saved
        : saved;

      sendSuccess(res, {
        message: 'Audio generation started',
        data: {
          medicine: serializeAdminMedicine(finalDoc),
          language: lang,
        },
      });
    }),

    getMedicineQrCode: asyncHandler(async (req, res) => {
      const { id } = req.validated?.params ?? req.params;
      const medicine = await MedicineModel.findById(id).exec();

      if (!medicine) {
        throw ApiError.notFound('Medicine not found');
      }

      const existingToken = medicine.qrCode?.token;
      const token = existingToken || generateQrToken();
      const resolvedQrUrl = buildPublicMedicineUrl(config.PUBLIC_APP_URL, token);

      if (!existingToken || medicine.qrCode?.url !== resolvedQrUrl) {
        medicine.qrCode = {
          token,
          url: resolvedQrUrl,
          generatedAt: medicine.qrCode?.generatedAt ?? new Date(),
        };
        await medicine.save();
      }

      const [imageDataUrl, svg] = await Promise.all([
        generateQrImageDataUrl(resolvedQrUrl),
        generateQrSvg(resolvedQrUrl),
      ]);

      const supportedLanguages = normalizeSupportedLanguages(
        medicine.supportedLanguages,
        normalizeSourceLanguage(medicine.sourceLanguage),
      );

      sendSuccess(res, {
        message: 'Medicine QR code retrieved successfully',
        data: {
          medicineId: medicine._id.toString(),
          medicineName: medicine.name,
          supportedLanguages,
          qrCode: {
            token,
            url: resolvedQrUrl,
            generatedAt: medicine.qrCode.generatedAt
              ? new Date(medicine.qrCode.generatedAt).toISOString()
              : null,
            imageDataUrl,
            svg,
          },
        },
      });
    }),

    translateMedicine: asyncHandler(async (req, res) => {
      const { sourceLanguage, targetLanguages, sourceContent } =
        req.validated?.body ?? req.body;

      const result = await translationService.translateMedicineContent({
        sourceLanguage,
        targetLanguages,
        sourceContent,
      });

      const responseData = {
        provider: result.provider,
        sourceLanguage: result.sourceLanguage,
        partial: result.partial,
        translations: result.translations,
        statuses: result.statuses,
        warnings: result.warnings,
        errors: result.errors,
      };

      // Never return HTTP 200 success:true when every requested target language failed
      if (result.allFailed) {
        const summary = result.failureSummary || {
          statusCode: 502,
          code: 'TRANSLATION_FAILED',
          message:
            'Unable to translate medicine content right now. Please try again.',
        };

        return res.status(summary.statusCode).json({
          success: false,
          message: summary.message,
          data: responseData,
          errors: [
            {
              code: summary.code,
              message: summary.message,
            },
          ],
        });
      }

      sendSuccess(res, {
        message: result.partial
          ? 'Translated available languages for medical review; failed languages can be retried'
          : 'Medicine content translated for medical review',
        data: responseData,
      });
    }),
  };
}

module.exports = { createMedicineController };
