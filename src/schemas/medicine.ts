import { z } from 'zod';
import { SUPPORTED_LANGUAGES, type SupportedLanguage } from '@/constants/languages';
import type { AdminDictionary } from '@/i18n';
import type {
  SourceLanguage,
  TranslationReviewStatus,
} from '@/lib/translation/types';
import type { AdminMedicine, CreateMedicinePayload } from '@/types/medicine';

const ARABIC_SCRIPT_PATTERN = /[\u0600-\u06FF]/;

export function createMedicineFormSchema(
  messages: AdminDictionary['medicineForm']['validation']
) {
  const translationFieldsSchema = z.object({
    name: z.string().trim().max(200, messages.max200),
    description: z.string().trim().max(4000, messages.max4000),
    indications: z.string().trim().max(4000, messages.max4000),
    usageInstructions: z.string().trim().max(4000, messages.max4000),
    warnings: z.string().trim().max(4000, messages.max4000),
    sideEffects: z.string().trim().max(4000, messages.max4000),
  });

  return z.object({
    sourceLanguage: z.enum(['en', 'ar']),
    supportedLanguages: z
      .array(z.enum(['en', 'ar', 'ku', 'hi']))
      .min(1),
    name: z
      .string()
      .trim()
      .min(1, messages.nameRequired)
      .max(200, messages.max200),
    genericName: z
      .string()
      .trim()
      .min(1, messages.genericNameRequired)
      .max(200, messages.max200),
    description: z.string().trim().max(4000, messages.max4000),
    indications: z.string().trim().max(4000, messages.max4000),
    usageInstructions: z.string().trim().max(4000, messages.max4000),
    warnings: z.string().trim().max(4000, messages.max4000),
    sideEffects: z.string().trim().max(4000, messages.max4000),
    isActive: z.boolean(),
    translations: z.object({
      en: translationFieldsSchema,
      ar: translationFieldsSchema,
      ku: translationFieldsSchema,
      hi: translationFieldsSchema,
    }),
  });
}

export type MedicineFormValues = z.infer<ReturnType<typeof createMedicineFormSchema>>;

const EMPTY_TRANSLATION = {
  name: '',
  description: '',
  indications: '',
  usageInstructions: '',
  warnings: '',
  sideEffects: '',
};

function hasEntryContent(entry?: Partial<typeof EMPTY_TRANSLATION>): boolean {
  if (!entry) return false;
  return Boolean(
    entry.name?.trim() ||
      entry.description?.trim() ||
      entry.indications?.trim() ||
      entry.usageInstructions?.trim() ||
      entry.warnings?.trim() ||
      entry.sideEffects?.trim()
  );
}

export function inferSourceLanguage(medicine: AdminMedicine): SourceLanguage {
  if (medicine.sourceLanguage === 'ar' || medicine.sourceLanguage === 'en') {
    return medicine.sourceLanguage;
  }

  const baseSample = `${medicine.name} ${medicine.description} ${medicine.usageInstructions}`;
  if (ARABIC_SCRIPT_PATTERN.test(baseSample)) {
    return 'ar';
  }

  const hasAr = hasEntryContent(medicine.translations.ar);
  const hasEn = hasEntryContent(medicine.translations.en);
  if (hasAr && !hasEn) {
    return 'ar';
  }

  return 'en';
}

export function inferSupportedLanguages(
  medicine: AdminMedicine,
  sourceLanguage: SourceLanguage
): SupportedLanguage[] {
  if (Array.isArray(medicine.supportedLanguages) && medicine.supportedLanguages.length > 0) {
    return Array.from(new Set<SupportedLanguage>([sourceLanguage, ...medicine.supportedLanguages]));
  }

  const detected = SUPPORTED_LANGUAGES.filter(
    (lang) =>
      lang === sourceLanguage ||
      hasEntryContent(medicine.translations[lang]) ||
      Boolean(medicine.audioFiles[lang])
  );

  return detected.length > 0 ? detected : [sourceLanguage];
}

export function inferInitialReviewStatuses(
  medicine: AdminMedicine,
  sourceLanguage: SourceLanguage
): Record<SupportedLanguage, TranslationReviewStatus> {
  const result: Record<SupportedLanguage, TranslationReviewStatus> = {
    en: 'not_translated',
    ar: 'not_translated',
    ku: 'not_translated',
    hi: 'not_translated',
  };

  for (const lang of SUPPORTED_LANGUAGES) {
    if (lang === sourceLanguage) {
      result[lang] = 'approved';
      continue;
    }

    const persisted = medicine.translationStatus?.[lang];
    if (persisted) {
      result[lang] = persisted;
      continue;
    }

    result[lang] = hasEntryContent(medicine.translations[lang])
      ? 'needs_review'
      : 'not_translated';
  }

  return result;
}

export function createEmptyMedicineFormValues(
  defaultSource: SourceLanguage = 'en'
): MedicineFormValues {
  return {
    sourceLanguage: defaultSource,
    supportedLanguages: ['en', 'ar', 'ku', 'hi'],
    name: '',
    genericName: '',
    description: '',
    indications: '',
    usageInstructions: '',
    warnings: '',
    sideEffects: '',
    isActive: true,
    translations: {
      en: { ...EMPTY_TRANSLATION },
      ar: { ...EMPTY_TRANSLATION },
      ku: { ...EMPTY_TRANSLATION },
      hi: { ...EMPTY_TRANSLATION },
    },
  };
}

export function medicineToFormValues(medicine: AdminMedicine): MedicineFormValues {
  const sourceLanguage = inferSourceLanguage(medicine);
  const supportedLanguages = inferSupportedLanguages(medicine, sourceLanguage);
  const sourceEntry = medicine.translations[sourceLanguage];

  return {
    sourceLanguage,
    supportedLanguages,
    name: sourceEntry?.name?.trim() || medicine.name,
    genericName: medicine.genericName,
    description: sourceEntry?.description?.trim() || medicine.description || '',
    indications: sourceEntry?.indications?.trim() || medicine.indications || '',
    usageInstructions:
      sourceEntry?.usageInstructions?.trim() || medicine.usageInstructions || '',
    warnings: sourceEntry?.warnings?.trim() || medicine.warnings || '',
    sideEffects: sourceEntry?.sideEffects?.trim() || medicine.sideEffects || '',
    isActive: medicine.isActive,
    translations: {
      en: { ...EMPTY_TRANSLATION, ...medicine.translations.en },
      ar: { ...EMPTY_TRANSLATION, ...medicine.translations.ar },
      ku: { ...EMPTY_TRANSLATION, ...medicine.translations.ku },
      hi: { ...EMPTY_TRANSLATION, ...medicine.translations.hi },
    },
  };
}

/**
 * Serializes the source-and-target workflow into the backend Medicine payload.
 * Audio files are managed automatically server-side after approval and are never
 * entered manually by administrators.
 */
export function formValuesToMedicinePayload(
  values: MedicineFormValues,
  reviewStatuses?: Record<SupportedLanguage, TranslationReviewStatus>
): CreateMedicinePayload {
  const sourceContent = {
    name: values.name.trim(),
    description: values.description.trim(),
    indications: values.indications.trim(),
    usageInstructions: values.usageInstructions.trim(),
    warnings: values.warnings.trim(),
    sideEffects: values.sideEffects.trim(),
  };

  const supportedLanguages = Array.from(
    new Set<SupportedLanguage>([values.sourceLanguage, ...values.supportedLanguages])
  );
  const supportedSet = new Set<SupportedLanguage>(supportedLanguages);

  const translations: Record<SupportedLanguage, typeof EMPTY_TRANSLATION> = {
    en: { ...EMPTY_TRANSLATION },
    ar: { ...EMPTY_TRANSLATION },
    ku: { ...EMPTY_TRANSLATION },
    hi: { ...EMPTY_TRANSLATION },
  };

  const translationStatus: Record<
    SupportedLanguage,
    'not_translated' | 'needs_review' | 'approved' | 'failed'
  > = {
    en: 'not_translated',
    ar: 'not_translated',
    ku: 'not_translated',
    hi: 'not_translated',
  };

  for (const lang of SUPPORTED_LANGUAGES) {
    if (!supportedSet.has(lang)) {
      translations[lang] = { ...EMPTY_TRANSLATION };
      translationStatus[lang] = 'not_translated';
      continue;
    }

    if (lang === values.sourceLanguage) {
      translations[lang] = { ...sourceContent };
      translationStatus[lang] = 'approved';
    } else {
      const entry = values.translations[lang];
      translations[lang] = {
        name: entry.name.trim(),
        description: entry.description.trim(),
        indications: entry.indications.trim(),
        usageInstructions: entry.usageInstructions.trim(),
        warnings: entry.warnings.trim(),
        sideEffects: entry.sideEffects.trim(),
      };

      const currentStatus = reviewStatuses?.[lang];
      if (
        currentStatus === 'approved' ||
        currentStatus === 'needs_review' ||
        currentStatus === 'failed' ||
        currentStatus === 'not_translated'
      ) {
        translationStatus[lang] = currentStatus;
      } else {
        translationStatus[lang] = hasEntryContent(translations[lang])
          ? 'needs_review'
          : 'not_translated';
      }
    }
  }

  return {
    name: sourceContent.name,
    genericName: values.genericName.trim(),
    description: sourceContent.description,
    indications: sourceContent.indications,
    usageInstructions: sourceContent.usageInstructions,
    warnings: sourceContent.warnings,
    sideEffects: sourceContent.sideEffects,
    sourceLanguage: values.sourceLanguage,
    supportedLanguages,
    translationStatus,
    isActive: values.isActive,
    translations,
  };
}
