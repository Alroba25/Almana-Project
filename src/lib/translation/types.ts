import type { SupportedLanguage } from '@/constants/languages';

export type SourceLanguage = 'en' | 'ar';

export type TranslationReviewStatus =
  | 'not_translated'
  | 'translating'
  | 'needs_review'
  | 'approved'
  | 'failed';

export type PersistedTranslationReviewStatus = Exclude<
  TranslationReviewStatus,
  'translating'
>;

export interface TranslatableMedicineFields {
  name: string;
  description: string;
  indications: string;
  usageInstructions: string;
  warnings: string;
  sideEffects: string;
}

export interface ProviderTranslateInput {
  sourceLanguage: SourceLanguage;
  targetLanguage: SupportedLanguage;
  fields: TranslatableMedicineFields;
}

export interface TranslationProvider {
  readonly id: string;
  translate(input: ProviderTranslateInput): Promise<TranslatableMedicineFields>;
}

export interface TranslateMedicineRequest {
  sourceLanguage: SourceLanguage;
  targetLanguages: SupportedLanguage[];
  fields: TranslatableMedicineFields;
}

export type LanguageTranslationOutcome =
  | {
      readonly status: 'needs_review';
      readonly fields: TranslatableMedicineFields;
      readonly numericWarning: boolean;
    }
  | {
      readonly status: 'failed';
      readonly reason: string;
    };

export interface TranslateMedicineResponse {
  readonly results: Partial<Record<SupportedLanguage, LanguageTranslationOutcome>>;
}

export class TranslationConfigError extends Error {
  public readonly code = 'TRANSLATION_NOT_CONFIGURED';

  constructor(message = 'Translation provider credentials are not configured on the server.') {
    super(message);
    this.name = 'TranslationConfigError';
  }
}
