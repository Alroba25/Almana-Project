const { ApiError } = require('../../utils/ApiError');
const { TranslationProviderError } = require('./errors');
const { createGeminiTranslationProvider } = require('./gemini.provider');
const { TRANSLATABLE_FIELDS, hasNumericDiscrepancy } = require('./guardrails');
const { createOpenAITranslationProvider } = require('./providers/openai.provider');

function sanitizeTranslatedFields(sourceContent, rawTranslated) {
  const sanitized = {};
  for (const field of TRANSLATABLE_FIELDS) {
    const hasSource = String(sourceContent?.[field] ?? '').trim().length > 0;
    const translatedVal = rawTranslated?.[field];
    sanitized[field] =
      hasSource && typeof translatedVal === 'string'
        ? translatedVal.trim()
        : '';
  }
  return sanitized;
}

function resolveProvider(config, deps = {}) {
  if (deps.translationProvider) {
    return deps.translationProvider;
  }

  const providerName = config?.TRANSLATION_PROVIDER || 'gemini';

  if (providerName === 'gemini') {
    if (!config?.GEMINI_API_KEY) {
      throw new ApiError(503, 'Translation service is not configured', [
        { code: 'TRANSLATION_NOT_CONFIGURED' },
      ]);
    }
    return createGeminiTranslationProvider(config, {
      fetchImpl: deps.fetchImpl,
      timeoutMs: deps.translationTimeoutMs,
      maxRetries: deps.translationMaxRetries,
      retryBaseDelayMs: deps.translationRetryBaseDelayMs,
      fallbackModels: deps.translationFallbackModels,
      logger: deps.logger,
    });
  }

  if (providerName === 'openai') {
    if (!config?.OPENAI_API_KEY) {
      throw new ApiError(503, 'Translation service is not configured', [
        { code: 'TRANSLATION_NOT_CONFIGURED' },
      ]);
    }
    return createOpenAITranslationProvider(config, {
      fetchImpl: deps.fetchImpl,
    });
  }

  throw new ApiError(503, 'Translation service is not configured', [
    { code: 'TRANSLATION_NOT_CONFIGURED' },
  ]);
}

function classifyAllFailedOutcome(errorCodesMap, errorsMap) {
  const codes = Object.values(errorCodesMap);
  const firstPublicMessage = Object.values(errorsMap)[0];

  if (codes.length > 0 && codes.every((c) => c === 'INVALID_API_KEY')) {
    return {
      statusCode: 503,
      code: 'TRANSLATION_CREDENTIALS_INVALID',
      message: 'Translation service credentials are invalid',
    };
  }

  if (codes.includes('RATE_LIMITED')) {
    return {
      statusCode: 429,
      code: 'TRANSLATION_RATE_LIMITED',
      message:
        'Translation service is temporarily rate limited. Please try again shortly.',
    };
  }

  if (codes.includes('PROVIDER_TIMEOUT')) {
    return {
      statusCode: 504,
      code: 'TRANSLATION_TIMEOUT',
      message: 'Translation request timed out. Please try again.',
    };
  }

  if (codes.includes('PROVIDER_OVERLOADED')) {
    return {
      statusCode: 503,
      code: 'TRANSLATION_UNAVAILABLE',
      message:
        'Translation service is temporarily experiencing high demand. Please try again shortly.',
    };
  }

  return {
    statusCode: 502,
    code: 'TRANSLATION_FAILED',
    message:
      firstPublicMessage ||
      'Unable to translate medicine content right now. Please try again.',
  };
}

/**
 * Server-side translation orchestration service.
 * Never fabricates translations and always assigns `needs_review` to generated results.
 */
function createTranslationService(config, deps = {}) {
  const logger = deps.logger;

  return {
    async translateMedicineContent({
      sourceLanguage,
      targetLanguages,
      sourceContent,
    }) {
      const provider = resolveProvider(config, deps);
      const startedAt = Date.now();
      const uniqueTargets = Array.from(
        new Set(targetLanguages.filter((lang) => lang !== sourceLanguage)),
      );

      const settled = await Promise.allSettled(
        uniqueTargets.map(async (targetLanguage) => {
          const rawTranslated = await provider.translate({
            sourceLanguage,
            targetLanguage,
            sourceContent,
          });

          const fields = sanitizeTranslatedFields(sourceContent, rawTranslated);
          const numericWarning = hasNumericDiscrepancy(sourceContent, fields);

          return {
            targetLanguage,
            fields,
            numericWarning,
          };
        }),
      );

      const translations = {};
      const statuses = {};
      const warnings = {};
      const errors = {};
      const errorCodes = {};

      settled.forEach((result, index) => {
        const lang = uniqueTargets[index];
        if (!lang) return;

        if (result.status === 'fulfilled') {
          translations[lang] = result.value.fields;
          statuses[lang] = 'needs_review';
          warnings[lang] = {
            numericDiscrepancy: result.value.numericWarning,
          };
        } else {
          const isTyped = result.reason instanceof TranslationProviderError;
          const reasonCode = isTyped ? result.reason.code : 'PROVIDER_ERROR';
          logger?.warn?.(
            {
              event: 'medicine.translate.failed',
              provider: provider.id,
              model: provider.model || null,
              targetLanguage: lang,
              reasonCode,
              httpStatus: isTyped ? result.reason.httpStatus : null,
              upstreamStatus: isTyped ? result.reason.upstreamStatus : null,
            },
            'Translation provider failed for target language',
          );
          statuses[lang] = 'failed';
          errorCodes[lang] = reasonCode;
          errors[lang] = isTyped
            ? result.reason.publicMessage
            : 'Translation failed for this language';
        }
      });

      const succeededCount = Object.keys(translations).length;
      const failedCount = Object.keys(errors).length;
      const allFailed = uniqueTargets.length > 0 && succeededCount === 0;
      const partial = succeededCount > 0 && failedCount > 0;
      const failureSummary = allFailed
        ? classifyAllFailedOutcome(errorCodes, errors)
        : null;

      logger?.info?.(
        {
          event: 'medicine.translate.completed',
          provider: provider.id,
          targetCount: uniqueTargets.length,
          succeededCount,
          failedCount,
          durationMs: Date.now() - startedAt,
        },
        'Medicine translation batch finished',
      );

      return {
        provider: provider.id,
        sourceLanguage,
        partial,
        allFailed,
        translations,
        statuses,
        warnings,
        errors,
        failureSummary,
      };
    },
  };
}

module.exports = {
  TranslationProviderError,
  createTranslationService,
  resolveProvider,
  hasNumericDiscrepancy,
};
