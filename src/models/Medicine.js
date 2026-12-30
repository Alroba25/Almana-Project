const mongoose = require('mongoose');
const { computeApprovedContentHash } = require('../services/tts/script-builder');
const {
  AUDIO_STATUSES,
  DEFAULT_LANGUAGE,
  SOURCE_LANGUAGES,
  SUPPORTED_LANGUAGES,
  TRANSLATION_STATUSES,
  isAudioStatus,
  isSourceLanguage,
  isSupportedLanguage,
  isTranslationStatus,
} = require('../utils/languages');

const { Schema } = mongoose;

const medicineImageSchema = new Schema(
  {
    url: { type: String, required: true, trim: true },
    publicId: { type: String, required: true, trim: true },
    format: { type: String, trim: true, default: null },
    width: { type: Number, default: null },
    height: { type: Number, default: null },
  },
  { _id: false },
);

const audioMetaEntrySchema = new Schema(
  {
    url: { type: String, trim: true, default: null },
    publicId: { type: String, trim: true, default: null },
    language: { type: String, enum: SUPPORTED_LANGUAGES, required: true },
    generatedAt: { type: Date, default: null },
    contentHash: { type: String, trim: true, default: null },
    status: { type: String, enum: AUDIO_STATUSES, default: 'not_generated' },
    errorCode: { type: String, trim: true, default: null },
    retryAfter: { type: Date, default: null },
  },
  { _id: false },
);

const translationContentSchema = new Schema(
  {
    name: { type: String, trim: true, default: '' },
    description: { type: String, trim: true, default: '' },
    indications: { type: String, trim: true, default: '' },
    warnings: { type: String, trim: true, default: '' },
    sideEffects: { type: String, trim: true, default: '' },
    usageInstructions: { type: String, trim: true, default: '' },
  },
  { _id: false },
);

const translationStatusSchema = new Schema(
  {
    ar: { type: String, enum: TRANSLATION_STATUSES, default: 'not_translated' },
    en: { type: String, enum: TRANSLATION_STATUSES, default: 'not_translated' },
    ku: { type: String, enum: TRANSLATION_STATUSES, default: 'not_translated' },
    hi: { type: String, enum: TRANSLATION_STATUSES, default: 'not_translated' },
  },
  { _id: false },
);

function hasValidSupportedLanguages(languages) {
  if (!Array.isArray(languages) || languages.length === 0) {
    return false;
  }
  const seen = new Set();
  for (const lang of languages) {
    if (!isSupportedLanguage(lang) || seen.has(lang)) {
      return false;
    }
    seen.add(lang);
  }
  const sourceLang = isSourceLanguage(this.sourceLanguage)
    ? this.sourceLanguage
    : DEFAULT_LANGUAGE;
  return seen.has(sourceLang);
}

const medicineSchema = new Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    genericName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    description: {
      type: String,
      trim: true,
      default: '',
      maxlength: 4000,
    },
    indications: {
      type: String,
      trim: true,
      default: '',
      maxlength: 4000,
    },
    warnings: {
      type: String,
      trim: true,
      default: '',
      maxlength: 4000,
    },
    sideEffects: {
      type: String,
      trim: true,
      default: '',
      maxlength: 4000,
    },
    usageInstructions: {
      type: String,
      trim: true,
      default: '',
      maxlength: 4000,
    },
    sourceLanguage: {
      type: String,
      enum: SOURCE_LANGUAGES,
      required: true,
      default: DEFAULT_LANGUAGE,
    },
    supportedLanguages: {
      type: [String],
      required: true,
      default: () => [...SUPPORTED_LANGUAGES],
      validate: {
        validator: hasValidSupportedLanguages,
        message:
          'supportedLanguages must contain unique supported language codes and include sourceLanguage',
      },
    },
    translationStatus: {
      type: translationStatusSchema,
      default: () => ({
        ar: 'not_translated',
        en: 'approved',
        ku: 'not_translated',
        hi: 'not_translated',
      }),
    },
    translations: {
      ar: { type: translationContentSchema, default: () => ({}) },
      en: { type: translationContentSchema, default: () => ({}) },
      ku: { type: translationContentSchema, default: () => ({}) },
      hi: { type: translationContentSchema, default: () => ({}) },
    },
    image: {
      type: medicineImageSchema,
      default: null,
    },
    audioFiles: {
      ar: { type: String, trim: true, default: null },
      en: { type: String, trim: true, default: null },
      ku: { type: String, trim: true, default: null },
      hi: { type: String, trim: true, default: null },
    },
    audioMeta: {
      ar: {
        type: audioMetaEntrySchema,
        default: () => ({
          url: null,
          publicId: null,
          language: 'ar',
          generatedAt: null,
          contentHash: null,
          status: 'not_generated',
          errorCode: null,
          retryAfter: null,
        }),
      },
      en: {
        type: audioMetaEntrySchema,
        default: () => ({
          url: null,
          publicId: null,
          language: 'en',
          generatedAt: null,
          contentHash: null,
          status: 'not_generated',
          errorCode: null,
          retryAfter: null,
        }),
      },
      ku: {
        type: audioMetaEntrySchema,
        default: () => ({
          url: null,
          publicId: null,
          language: 'ku',
          generatedAt: null,
          contentHash: null,
          status: 'not_generated',
          errorCode: null,
          retryAfter: null,
        }),
      },
      hi: {
        type: audioMetaEntrySchema,
        default: () => ({
          url: null,
          publicId: null,
          language: 'hi',
          generatedAt: null,
          contentHash: null,
          status: 'not_generated',
          errorCode: null,
          retryAfter: null,
        }),
      },
    },
    qrCode: {
      token: {
        type: String,
        required: true,
        trim: true,
      },
      url: {
        type: String,
        required: true,
        trim: true,
      },
      generatedAt: {
        type: Date,
        required: true,
        default: Date.now,
      },
    },
    isActive: {
      type: Boolean,
      required: true,
      default: true,
    },
  },
  {
    collection: 'medicines',
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.__v;
        return ret;
      },
    },
    toObject: {
      transform(_doc, ret) {
        delete ret.__v;
        return ret;
      },
    },
  },
);

medicineSchema.index({ 'qrCode.token': 1 }, { unique: true });
medicineSchema.index({ isActive: 1, createdAt: -1 });
medicineSchema.index({ 'image.publicId': 1 }, { sparse: true });

const Medicine =
  mongoose.models.Medicine || mongoose.model('Medicine', medicineSchema);

function hasTranslationEntryContent(entry = {}) {
  return Boolean(
    (typeof entry.name === 'string' && entry.name.trim().length > 0) ||
      (typeof entry.description === 'string' &&
        entry.description.trim().length > 0) ||
      (typeof entry.indications === 'string' &&
        entry.indications.trim().length > 0) ||
      (typeof entry.warnings === 'string' && entry.warnings.trim().length > 0) ||
      (typeof entry.sideEffects === 'string' &&
        entry.sideEffects.trim().length > 0) ||
      (typeof entry.usageInstructions === 'string' &&
        entry.usageInstructions.trim().length > 0),
  );
}

function normalizeTranslations(translations = {}) {
  const result = {};
  for (const lang of SUPPORTED_LANGUAGES) {
    const entry = translations?.[lang] ?? {};
    result[lang] = {
      name: entry.name ?? '',
      description: entry.description ?? '',
      indications: entry.indications ?? '',
      warnings: entry.warnings ?? '',
      sideEffects: entry.sideEffects ?? '',
      usageInstructions: entry.usageInstructions ?? '',
    };
  }
  return result;
}

function normalizeMedicineImage(image) {
  if (!image || typeof image !== 'object') {
    return null;
  }
  const url = typeof image.url === 'string' ? image.url.trim() : '';
  const publicId =
    typeof image.publicId === 'string' ? image.publicId.trim() : '';
  if (!url || !publicId) {
    return null;
  }
  return {
    url,
    publicId,
    format:
      typeof image.format === 'string' && image.format.trim().length > 0
        ? image.format.trim()
        : null,
    width: typeof image.width === 'number' ? image.width : null,
    height: typeof image.height === 'number' ? image.height : null,
  };
}

function normalizeAudioFiles(audioFiles = {}) {
  const result = {};
  for (const lang of SUPPORTED_LANGUAGES) {
    const value = audioFiles?.[lang];
    result[lang] =
      typeof value === 'string' && value.trim().length > 0
        ? value.trim()
        : null;
  }
  return result;
}

/**
 * Resolves the authoritative audio state for a single language.
 * Strictly language-specific: never substitutes another language's audio,
 * and automatically marks ready audio as outdated if its contentHash no longer
 * matches the currently approved content for that language.
 */
function resolveLanguageAudioState(doc, lang) {
  const rawMeta = doc.audioMeta?.[lang];
  const legacyUrl = normalizeAudioFiles(doc.audioFiles)[lang];
  const rawStatus =
    rawMeta && isAudioStatus(rawMeta.status) ? rawMeta.status : 'not_generated';
  const rawContentHash =
    typeof rawMeta?.contentHash === 'string' && rawMeta.contentHash.trim().length > 0
      ? rawMeta.contentHash.trim()
      : null;
  const rawPublicId =
    typeof rawMeta?.publicId === 'string' && rawMeta.publicId.trim().length > 0
      ? rawMeta.publicId.trim()
      : null;
  const rawUrl =
    typeof rawMeta?.url === 'string' && rawMeta.url.trim().length > 0
      ? rawMeta.url.trim()
      : null;
  const generatedAt = rawMeta?.generatedAt
    ? new Date(rawMeta.generatedAt).toISOString()
    : null;
  const rawErrorCode =
    rawStatus === 'failed' &&
    typeof rawMeta?.errorCode === 'string' &&
    rawMeta.errorCode.trim().length > 0
      ? rawMeta.errorCode.trim()
      : null;
  const rawRetryAfter =
    rawStatus === 'failed' && rawMeta?.retryAfter
      ? (() => {
          const parsed = new Date(rawMeta.retryAfter);
          return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
        })()
      : null;

  const isTracked = Boolean(
    rawContentHash || rawPublicId || rawStatus !== 'not_generated',
  );

  if (isTracked) {
    if (rawStatus === 'ready') {
      const currentHash = computeApprovedContentHash(doc, lang);
      if (rawUrl && rawContentHash && rawContentHash === currentHash) {
        return {
          url: rawUrl,
          publicId: rawPublicId,
          language: lang,
          generatedAt,
          contentHash: rawContentHash,
          status: 'ready',
          errorCode: null,
          retryAfter: null,
        };
      }
      return {
        url: null,
        publicId: rawPublicId,
        language: lang,
        generatedAt,
        contentHash: rawContentHash,
        status: 'outdated',
        errorCode: null,
        retryAfter: null,
      };
    }

    return {
      url: null,
      publicId: rawPublicId,
      language: lang,
      generatedAt,
      contentHash: rawContentHash,
      status: rawStatus,
      errorCode: rawErrorCode,
      retryAfter: rawRetryAfter,
    };
  }

  // Backward compatibility for legacy records with pre-existing per-language audioFiles URL
  if (legacyUrl) {
    return {
      url: legacyUrl,
      publicId: null,
      language: lang,
      generatedAt: null,
      contentHash: null,
      status: 'ready',
      errorCode: null,
      retryAfter: null,
    };
  }

  return {
    url: null,
    publicId: null,
    language: lang,
    generatedAt: null,
    contentHash: null,
    status: 'not_generated',
    errorCode: null,
    retryAfter: null,
  };
}

function normalizeAudioMeta(doc) {
  const result = {};
  for (const lang of SUPPORTED_LANGUAGES) {
    result[lang] = resolveLanguageAudioState(doc, lang);
  }
  return result;
}

function normalizeSourceLanguage(sourceLanguage) {
  return isSourceLanguage(sourceLanguage) ? sourceLanguage : DEFAULT_LANGUAGE;
}

function normalizeSupportedLanguages(supportedLanguages, sourceLanguage) {
  const safeSource = normalizeSourceLanguage(sourceLanguage);
  if (!Array.isArray(supportedLanguages) || supportedLanguages.length === 0) {
    return [...SUPPORTED_LANGUAGES];
  }

  const unique = [];
  const seen = new Set();
  for (const lang of supportedLanguages) {
    if (isSupportedLanguage(lang) && !seen.has(lang)) {
      seen.add(lang);
      unique.push(lang);
    }
  }

  if (!seen.has(safeSource)) {
    unique.unshift(safeSource);
  }

  return unique;
}

function isLegacyMedicineDocument(doc) {
  return (
    doc.sourceLanguage === undefined &&
    doc.supportedLanguages === undefined &&
    doc.translationStatus === undefined
  );
}

function normalizeTranslationStatus(doc) {
  const sourceLanguage = normalizeSourceLanguage(doc.sourceLanguage);
  const translations = normalizeTranslations(doc.translations);
  const rawStatus = doc.translationStatus;
  const legacy = isLegacyMedicineDocument(doc);
  const result = {};

  for (const lang of SUPPORTED_LANGUAGES) {
    if (rawStatus && isTranslationStatus(rawStatus[lang])) {
      result[lang] = rawStatus[lang];
    } else if (lang === sourceLanguage) {
      result[lang] = 'approved';
    } else if (legacy) {
      result[lang] = hasTranslationEntryContent(translations[lang])
        ? 'approved'
        : 'not_translated';
    } else {
      result[lang] = hasTranslationEntryContent(translations[lang])
        ? 'needs_review'
        : 'not_translated';
    }
  }

  return result;
}

function getPublicApprovedLanguages(doc) {
  const sourceLanguage = normalizeSourceLanguage(doc.sourceLanguage);
  const supportedLanguages = normalizeSupportedLanguages(
    doc.supportedLanguages,
    sourceLanguage,
  );

  // Legacy documents created before translationStatus existed keep all 4 languages accessible
  if (isLegacyMedicineDocument(doc)) {
    return supportedLanguages;
  }

  const translationStatus = normalizeTranslationStatus(doc);

  return supportedLanguages.filter(
    (lang) => lang === sourceLanguage || translationStatus[lang] === 'approved',
  );
}

function toAdminMedicine(doc) {
  const sourceLanguage = normalizeSourceLanguage(doc.sourceLanguage);
  const supportedLanguages = normalizeSupportedLanguages(
    doc.supportedLanguages,
    sourceLanguage,
  );
  const translationStatus = normalizeTranslationStatus(doc);
  const audioMeta = normalizeAudioMeta(doc);
  const audioFiles = {};
  for (const lang of SUPPORTED_LANGUAGES) {
    audioFiles[lang] = audioMeta[lang].status === 'ready' ? audioMeta[lang].url : null;
  }

  return {
    id: doc._id ? doc._id.toString() : String(doc.id),
    name: doc.name,
    genericName: doc.genericName,
    description: doc.description ?? '',
    indications: doc.indications ?? '',
    warnings: doc.warnings ?? '',
    sideEffects: doc.sideEffects ?? '',
    usageInstructions: doc.usageInstructions ?? '',
    image: normalizeMedicineImage(doc.image),
    sourceLanguage,
    supportedLanguages,
    translationStatus,
    translations: normalizeTranslations(doc.translations),
    audioFiles,
    audioMeta,
    qrCode: {
      token: doc.qrCode?.token ?? '',
      url: doc.qrCode?.url ?? '',
      generatedAt: doc.qrCode?.generatedAt
        ? new Date(doc.qrCode.generatedAt).toISOString()
        : null,
    },
    isActive: Boolean(doc.isActive),
    createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : null,
    updatedAt: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : null,
  };
}

function pickField(selected, fallbackSource, baseValue) {
  if (typeof selected === 'string' && selected.trim().length > 0) {
    return selected;
  }
  if (typeof fallbackSource === 'string' && fallbackSource.trim().length > 0) {
    return fallbackSource;
  }
  return baseValue ?? '';
}

function toPublicMedicine(doc, requestedLanguage = DEFAULT_LANGUAGE) {
  const sourceLanguage = normalizeSourceLanguage(doc.sourceLanguage);
  const translations = normalizeTranslations(doc.translations);
  const approvedLanguages = getPublicApprovedLanguages(doc);

  const effectiveLanguage = approvedLanguages.includes(requestedLanguage)
    ? requestedLanguage
    : sourceLanguage;

  const selected = translations[effectiveLanguage] ?? {};
  const sourceFallback = translations[sourceLanguage] ?? {};
  const image = normalizeMedicineImage(doc.image);

  const effectiveAudioState = resolveLanguageAudioState(doc, effectiveLanguage);
  const audioUrl =
    effectiveAudioState.status === 'ready' ? effectiveAudioState.url : null;

  const availableAudioLanguages = approvedLanguages.filter((lang) => {
    const state = resolveLanguageAudioState(doc, lang);
    return state.status === 'ready' && Boolean(state.url);
  });

  return {
    id: doc._id ? doc._id.toString() : String(doc.id),
    qrToken: doc.qrCode?.token ?? '',
    language: effectiveLanguage,
    supportedLanguages: approvedLanguages,
    imageUrl: image?.url ?? null,
    medicine: {
      name: pickField(selected.name, sourceFallback.name, doc.name),
      genericName: doc.genericName,
      description: pickField(
        selected.description,
        sourceFallback.description,
        doc.description,
      ),
      indications: pickField(
        selected.indications,
        sourceFallback.indications,
        doc.indications,
      ),
      warnings: pickField(
        selected.warnings,
        sourceFallback.warnings,
        doc.warnings,
      ),
      sideEffects: pickField(
        selected.sideEffects,
        sourceFallback.sideEffects,
        doc.sideEffects,
      ),
      usageInstructions: pickField(
        selected.usageInstructions,
        sourceFallback.usageInstructions,
        doc.usageInstructions,
      ),
    },
    audioUrl,
    audioStatus: effectiveAudioState.status,
    availableAudioLanguages,
  };
}

module.exports = {
  Medicine,
  medicineSchema,
  hasTranslationEntryContent,
  normalizeMedicineImage,
  normalizeSourceLanguage,
  normalizeSupportedLanguages,
  normalizeTranslationStatus,
  normalizeTranslations,
  normalizeAudioFiles,
  resolveLanguageAudioState,
  normalizeAudioMeta,
  isLegacyMedicineDocument,
  getPublicApprovedLanguages,
  toAdminMedicine,
  toPublicMedicine,
};
