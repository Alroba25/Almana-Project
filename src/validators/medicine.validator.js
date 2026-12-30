const { z } = require('zod');
const {
  DEFAULT_LANGUAGE,
  SOURCE_LANGUAGES,
  SUPPORTED_LANGUAGES,
  TRANSLATION_STATUSES,
} = require('../utils/languages');

const OBJECT_ID_PATTERN = /^[0-9a-fA-F]{24}$/;
const ALLOWED_AUDIO_PROTOCOLS = new Set(['http:', 'https:']);

function isValidAudioUrl(value) {
  if (value.startsWith('/')) {
    return !value.startsWith('//') && value.length <= 2048;
  }

  try {
    const parsed = new URL(value);
    return ALLOWED_AUDIO_PROTOCOLS.has(parsed.protocol) && value.length <= 2048;
  } catch {
    return false;
  }
}

const sourceLanguageSchema = z.enum(SOURCE_LANGUAGES, {
  error: 'Source language must be either "en" or "ar"',
});

const supportedLanguageCodeSchema = z.enum(SUPPORTED_LANGUAGES, {
  error: 'Unsupported language code. Allowed codes are: ar, en, ku, hi',
});

const supportedLanguagesSchema = z
  .array(supportedLanguageCodeSchema)
  .min(1, 'At least one supported language is required')
  .max(SUPPORTED_LANGUAGES.length)
  .refine((langs) => new Set(langs).size === langs.length, {
    message: 'supportedLanguages must not contain duplicate language codes',
  });

const translationStatusValueSchema = z.enum(TRANSLATION_STATUSES, {
  error:
    'Translation status must be one of: not_translated, needs_review, approved, failed',
});

const translationStatusMapSchema = z
  .object({
    ar: translationStatusValueSchema.optional(),
    en: translationStatusValueSchema.optional(),
    ku: translationStatusValueSchema.optional(),
    hi: translationStatusValueSchema.optional(),
  })
  .strict();

const audioUrlSchema = z
  .union([z.string().trim(), z.null()])
  .transform((val) => (val === '' ? null : val))
  .refine((val) => val === null || isValidAudioUrl(val), {
    message:
      'Audio URL must be a valid http(s) URL or relative path starting with /',
  });

const translationContentSchema = z
  .object({
    name: z.string().trim().max(200).optional(),
    description: z.string().trim().max(4000).optional(),
    indications: z.string().trim().max(4000).optional(),
    warnings: z.string().trim().max(4000).optional(),
    sideEffects: z.string().trim().max(4000).optional(),
    usageInstructions: z.string().trim().max(4000).optional(),
  })
  .strict();

const translationsSchema = z
  .object({
    ar: translationContentSchema.optional(),
    en: translationContentSchema.optional(),
    ku: translationContentSchema.optional(),
    hi: translationContentSchema.optional(),
  })
  .strict();

const audioFilesSchema = z
  .object({
    ar: audioUrlSchema.optional(),
    en: audioUrlSchema.optional(),
    ku: audioUrlSchema.optional(),
    hi: audioUrlSchema.optional(),
  })
  .strict();

const medicineIdParamSchema = z.object({
  id: z.string().regex(OBJECT_ID_PATTERN, 'Invalid medicine ID format'),
});

const medicineAudioLangParamSchema = z.object({
  id: z.string().regex(OBJECT_ID_PATTERN, 'Invalid medicine ID format'),
  lang: supportedLanguageCodeSchema,
});

const SAFE_IMAGE_PUBLIC_ID_PATTERN = /^smartmed-qr\/medicines\/[A-Za-z0-9/_-]+$/;

const medicineImageObjectSchema = z
  .object({
    url: z
      .string()
      .trim()
      .max(2048, 'Image URL is too long')
      .url('Image URL must be a valid HTTPS URL')
      .refine((val) => {
        try {
          const parsed = new URL(val);
          return (
            parsed.protocol === 'https:' &&
            !parsed.username &&
            !parsed.password
          );
        } catch {
          return false;
        }
      }, {
        message: 'Image URL must use https:// without embedded credentials',
      }),
    publicId: z
      .string()
      .trim()
      .min(1)
      .max(300)
      .refine(
        (val) =>
          SAFE_IMAGE_PUBLIC_ID_PATTERN.test(val) && !val.includes('..'),
        {
          message:
            'Image publicId must belong to the smartmed-qr/medicines folder',
        },
      ),
    format: z.string().trim().max(20).nullable().optional(),
    width: z.number().int().positive().nullable().optional(),
    height: z.number().int().positive().nullable().optional(),
  })
  .strict()
  .nullable();

const createMedicineBodySchema = z
  .object({
    name: z.string({ error: 'Medicine name is required' }).trim().min(1).max(200),
    genericName: z
      .string({ error: 'Generic name is required' })
      .trim()
      .min(1)
      .max(200),
    description: z.string().trim().max(4000).optional().default(''),
    indications: z.string().trim().max(4000).optional().default(''),
    warnings: z.string().trim().max(4000).optional().default(''),
    sideEffects: z.string().trim().max(4000).optional().default(''),
    usageInstructions: z.string().trim().max(4000).optional().default(''),
    sourceLanguage: sourceLanguageSchema.optional(),
    supportedLanguages: supportedLanguagesSchema.optional(),
    translationStatus: translationStatusMapSchema.optional(),
    translations: translationsSchema.optional(),
    audioFiles: audioFilesSchema.optional(),
    image: medicineImageObjectSchema.optional(),
    isActive: z.boolean().optional().default(true),
  })
  .superRefine((data, ctx) => {
    const effectiveSource = data.sourceLanguage ?? DEFAULT_LANGUAGE;
    if (
      data.supportedLanguages !== undefined &&
      !data.supportedLanguages.includes(effectiveSource)
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['supportedLanguages'],
        message: `supportedLanguages must include sourceLanguage "${effectiveSource}"`,
      });
    }
  });

const updateMedicineBodySchema = z
  .object({
    name: z.string().trim().min(1).max(200).optional(),
    genericName: z.string().trim().min(1).max(200).optional(),
    description: z.string().trim().max(4000).optional(),
    indications: z.string().trim().max(4000).optional(),
    warnings: z.string().trim().max(4000).optional(),
    sideEffects: z.string().trim().max(4000).optional(),
    usageInstructions: z.string().trim().max(4000).optional(),
    sourceLanguage: sourceLanguageSchema.optional(),
    supportedLanguages: supportedLanguagesSchema.optional(),
    translationStatus: translationStatusMapSchema.optional(),
    translations: translationsSchema.optional(),
    audioFiles: audioFilesSchema.optional(),
    image: medicineImageObjectSchema.optional(),
    isActive: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided for update',
  })
  .superRefine((data, ctx) => {
    if (
      data.sourceLanguage !== undefined &&
      data.supportedLanguages !== undefined &&
      !data.supportedLanguages.includes(data.sourceLanguage)
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['supportedLanguages'],
        message: `supportedLanguages must include sourceLanguage "${data.sourceLanguage}"`,
      });
    }
  });

const listMedicinesQuerySchema = z.object({
  search: z.string().trim().max(200).optional(),
  isActive: z
    .enum(['true', 'false'])
    .transform((val) => val === 'true')
    .optional(),
});

const translateSourceContentSchema = z
  .object({
    name: z.string().trim().max(200).optional().default(''),
    genericName: z.string().trim().max(200).optional().default(''),
    description: z.string().trim().max(4000).optional().default(''),
    indications: z.string().trim().max(4000).optional().default(''),
    warnings: z.string().trim().max(4000).optional().default(''),
    sideEffects: z.string().trim().max(4000).optional().default(''),
    usageInstructions: z.string().trim().max(4000).optional().default(''),
  })
  .strict();

const translateMedicineBodySchema = z
  .object({
    sourceLanguage: sourceLanguageSchema,
    targetLanguages: z
      .array(supportedLanguageCodeSchema)
      .min(1, 'At least one target language is required')
      .max(SUPPORTED_LANGUAGES.length)
      .refine((langs) => new Set(langs).size === langs.length, {
        message: 'targetLanguages must not contain duplicate language codes',
      }),
    sourceContent: translateSourceContentSchema,
  })
  .superRefine((data, ctx) => {
    if (data.targetLanguages.includes(data.sourceLanguage)) {
      ctx.addIssue({
        code: 'custom',
        path: ['targetLanguages'],
        message: 'targetLanguages must not include sourceLanguage',
      });
    }

    const translatableValues = [
      data.sourceContent.name,
      data.sourceContent.description,
      data.sourceContent.indications,
      data.sourceContent.warnings,
      data.sourceContent.sideEffects,
      data.sourceContent.usageInstructions,
    ];

    if (!translatableValues.some((val) => val.trim().length > 0)) {
      ctx.addIssue({
        code: 'custom',
        path: ['sourceContent'],
        message: 'At least one source content field must be non-empty',
      });
    }
  });

module.exports = {
  medicineIdParamSchema,
  medicineAudioLangParamSchema,
  createMedicineBodySchema,
  updateMedicineBodySchema,
  listMedicinesQuerySchema,
  translateMedicineBodySchema,
};
