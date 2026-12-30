import { API_PREFIXES } from '@/constants/api';
import type { SupportedLanguage } from '@/constants/languages';
import { apiClient } from '@/lib/api-client';
import { isApiError } from '@/lib/api-error';
import type {
  LanguageTranslationOutcome,
  SourceLanguage,
  TranslatableMedicineFields,
  TranslateMedicineResponse,
} from '@/lib/translation/types';
import type { ApiSuccessResponse } from '@/types/api';

export class TranslationClientError extends Error {
  public readonly code: string;
  public readonly status: number;
  public readonly languageErrors: Partial<Record<SupportedLanguage, string>>;

  constructor(
    code: string,
    message: string,
    status: number,
    languageErrors: Partial<Record<SupportedLanguage, string>> = {}
  ) {
    super(message);
    this.name = 'TranslationClientError';
    this.code = code;
    this.status = status;
    this.languageErrors = languageErrors;
  }
}

export interface BackendTranslateRequest {
  sourceLanguage: SourceLanguage;
  targetLanguages: SupportedLanguage[];
  sourceContent: TranslatableMedicineFields & { genericName?: string };
}

interface BackendTranslateResponseData {
  readonly provider: string;
  readonly sourceLanguage: SourceLanguage;
  readonly partial?: boolean;
  readonly translations: Partial<Record<SupportedLanguage, TranslatableMedicineFields>>;
  readonly statuses: Partial<Record<SupportedLanguage, 'needs_review' | 'failed'>>;
  readonly warnings: Partial<Record<SupportedLanguage, { numericDiscrepancy?: boolean }>>;
  readonly errors: Partial<Record<SupportedLanguage, string>>;
}

function extractBackendErrorCode(details: unknown): string | null {
  if (typeof details !== 'object' || details === null) return null;
  const errors = (details as { errors?: unknown }).errors;
  if (!Array.isArray(errors) || errors.length === 0) return null;
  const first = errors[0];
  if (typeof first === 'object' && first !== null && 'code' in first) {
    const code = (first as { code?: unknown }).code;
    return typeof code === 'string' ? code : null;
  }
  return null;
}

function extractLanguageErrors(
  details: unknown
): Partial<Record<SupportedLanguage, string>> {
  if (typeof details !== 'object' || details === null) return {};
  const data = (details as { data?: unknown }).data;
  if (typeof data !== 'object' || data === null) return {};
  const errors = (data as { errors?: unknown }).errors;
  if (typeof errors !== 'object' || errors === null) return {};
  return errors as Partial<Record<SupportedLanguage, string>>;
}

/**
 * Calls the Express Admin-authenticated translation endpoint:
 * POST /api/v1/admin/medicines/translate (carrying the HTTP-only admin cookie).
 */
export const translationService = {
  async translateMedicine(
    payload: BackendTranslateRequest,
    signal?: AbortSignal
  ): Promise<TranslateMedicineResponse> {
    try {
      const response = await apiClient.post<
        ApiSuccessResponse<BackendTranslateResponseData>
      >(`${API_PREFIXES.ADMIN_MEDICINES}/translate`, payload, {
        signal,
        timeout: 60_000,
      });

      const data = response.data?.data;
      const statusesMap = data?.statuses ?? {};
      const translationsMap = data?.translations ?? {};
      const warningsMap = data?.warnings ?? {};
      const errorsMap = data?.errors ?? {};
      const results: Partial<Record<SupportedLanguage, LanguageTranslationOutcome>> = {};

      for (const lang of payload.targetLanguages) {
        const status = statusesMap[lang];
        const fields = translationsMap[lang];

        if (status === 'needs_review' && fields) {
          results[lang] = {
            status: 'needs_review',
            fields: {
              name: typeof fields.name === 'string' ? fields.name : '',
              description: typeof fields.description === 'string' ? fields.description : '',
              indications: typeof fields.indications === 'string' ? fields.indications : '',
              usageInstructions:
                typeof fields.usageInstructions === 'string' ? fields.usageInstructions : '',
              warnings: typeof fields.warnings === 'string' ? fields.warnings : '',
              sideEffects: typeof fields.sideEffects === 'string' ? fields.sideEffects : '',
            },
            numericWarning: Boolean(warningsMap[lang]?.numericDiscrepancy),
          };
        } else {
          results[lang] = {
            status: 'failed',
            reason: errorsMap[lang] ?? 'TRANSLATION_FAILED',
          };
        }
      }

      return { results };
    } catch (error) {
      if (isApiError(error)) {
        const backendCode = extractBackendErrorCode(error.details);
        const languageErrors = extractLanguageErrors(error.details);
        const code =
          backendCode ?? (error.status === 503 ? 'TRANSLATION_NOT_CONFIGURED' : error.code);
        throw new TranslationClientError(
          code,
          error.message,
          error.status ?? 500,
          languageErrors
        );
      }

      throw new TranslationClientError(
        'TRANSLATION_ERROR',
        'Unable to translate content right now.',
        500
      );
    }
  },
} as const;
