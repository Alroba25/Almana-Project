const { z } = require('zod');
const { TranslationProviderError } = require('./errors');
const {
  MEDICAL_TRANSLATION_SYSTEM_PROMPT,
  PROVIDER_LANGUAGE_NAMES,
  TRANSLATABLE_FIELDS,
  isWrongTargetLanguageOutput,
} = require('./guardrails');

const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';
const DEFAULT_GEMINI_FALLBACK_MODELS = Object.freeze([
  'gemini-flash-lite-latest',
  'gemini-3.1-flash-lite',
]);
const DEFAULT_GEMINI_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta';
const DEFAULT_TIMEOUT_MS = 22_000;
const DEFAULT_RETRY_BASE_DELAY_MS = 700;

const FALLBACK_ELIGIBLE_CODES = new Set([
  'PROVIDER_OVERLOADED',
  'RATE_LIMITED',
  'PROVIDER_TIMEOUT',
  'PROVIDER_ERROR',
  'UNTRANSLATED_OUTPUT',
  'MALFORMED_RESPONSE',
]);

const MEDICAL_TRANSLATION_SAFETY_SETTINGS = Object.freeze([
  { category: 'HARM_CATEGORY_HARASSMENT', threshold: 'BLOCK_ONLY_HIGH' },
  { category: 'HARM_CATEGORY_HATE_SPEECH', threshold: 'BLOCK_ONLY_HIGH' },
  { category: 'HARM_CATEGORY_SEXUALLY_EXPLICIT', threshold: 'BLOCK_ONLY_HIGH' },
  { category: 'HARM_CATEGORY_DANGEROUS_CONTENT', threshold: 'BLOCK_ONLY_HIGH' },
]);

const translatedFieldsSchema = z.object({
  name: z.string().nullable().optional(),
  description: z.string().nullable().optional(),
  indications: z.string().nullable().optional(),
  warnings: z.string().nullable().optional(),
  sideEffects: z.string().nullable().optional(),
  usageInstructions: z.string().nullable().optional(),
});

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isTimeoutError(error) {
  if (!error || typeof error !== 'object') return false;
  return (
    error.name === 'TimeoutError' ||
    error.name === 'AbortError' ||
    error.code === 'ABORT_ERR' ||
    error.code === 'ETIMEDOUT'
  );
}

function isInvalidApiKeyPayload(payload) {
  if (!payload || typeof payload !== 'object') return false;
  const errObj = payload.error;
  if (!errObj || typeof errObj !== 'object') return false;

  const message = String(errObj.message || '');
  const status = String(errObj.status || '');
  if (
    status === 'UNAUTHENTICATED' ||
    status === 'PERMISSION_DENIED' ||
    /api[_\s-]?key/i.test(message)
  ) {
    return true;
  }

  if (Array.isArray(errObj.details)) {
    return errObj.details.some(
      (detail) =>
        detail &&
        typeof detail === 'object' &&
        detail.reason === 'API_KEY_INVALID',
    );
  }

  return false;
}

function stripJsonCodeFences(rawText) {
  const trimmed = rawText.trim();
  const fenced = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(trimmed);
  if (fenced) {
    return fenced[1].trim();
  }
  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace > 0 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1).trim();
  }
  return trimmed;
}

function extractGeminiCandidateText(payload) {
  const candidates = payload?.candidates;
  if (!Array.isArray(candidates) || candidates.length === 0) {
    return '';
  }

  const parts = candidates[0]?.content?.parts;
  if (!Array.isArray(parts) || parts.length === 0) {
    return '';
  }

  // Filter out Gemini reasoning/thought parts so they never corrupt JSON extraction
  return parts
    .filter((part) => !part?.thought && typeof part?.text === 'string')
    .map((part) => part.text)
    .join('')
    .trim();
}

function createGeminiTranslationProvider(config, options = {}) {
  const fetchImpl = options.fetchImpl || globalThis.fetch;
  const logger = options.logger;
  const apiKey =
    typeof config?.GEMINI_API_KEY === 'string'
      ? config.GEMINI_API_KEY.trim()
      : '';
  const primaryModel = (config?.GEMINI_MODEL || DEFAULT_GEMINI_MODEL).trim();
  const fallbackModels = Array.isArray(options.fallbackModels)
    ? options.fallbackModels
    : config?.NODE_ENV === 'test'
      ? []
      : DEFAULT_GEMINI_FALLBACK_MODELS;
  const candidateModels = Array.from(
    new Set([primaryModel, ...fallbackModels].filter(Boolean)),
  );
  const baseUrl = (config?.GEMINI_BASE_URL || DEFAULT_GEMINI_BASE_URL).replace(
    /\/+$/,
    '',
  );
  const timeoutMs =
    Number.isFinite(options.timeoutMs) && options.timeoutMs > 0
      ? options.timeoutMs
      : DEFAULT_TIMEOUT_MS;
  const maxRetries = Number.isInteger(options.maxRetries)
    ? Math.max(0, options.maxRetries)
    : config?.NODE_ENV === 'test'
      ? 0
      : 1;
  const retryBaseDelayMs =
    Number.isFinite(options.retryBaseDelayMs) && options.retryBaseDelayMs >= 0
      ? options.retryBaseDelayMs
      : DEFAULT_RETRY_BASE_DELAY_MS;

  async function translateWithModel({
    model,
    sourceLanguage,
    targetLanguage,
    requestBody,
    nonEmptyPayload,
  }) {
    const endpoint = `${baseUrl}/models/${encodeURIComponent(model)}:generateContent`;

    let response;
    let lastErrorPayload = null;

    for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
      try {
        response = await fetchImpl(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey,
          },
          signal: AbortSignal.timeout(timeoutMs),
          body: requestBody,
        });
      } catch (error) {
        if (isTimeoutError(error)) {
          throw new TranslationProviderError(
            'PROVIDER_TIMEOUT',
            'Translation request timed out. Please try again.',
            { httpStatus: 504, upstreamStatus: 'TIMEOUT' },
          );
        }
        if (attempt < maxRetries) {
          await sleep(retryBaseDelayMs * (attempt + 1));
          continue;
        }
        throw new TranslationProviderError(
          'PROVIDER_ERROR',
          'Unable to reach translation provider. Please try again.',
          { upstreamStatus: 'NETWORK_ERROR' },
        );
      }

      if (response.ok) {
        break;
      }

      lastErrorPayload = null;
      try {
        lastErrorPayload = await response.json();
      } catch {
        lastErrorPayload = null;
      }

      const upstreamStatus = String(lastErrorPayload?.error?.status || '');
      const isTransient =
        response.status === 503 ||
        response.status === 500 ||
        upstreamStatus === 'UNAVAILABLE';

      logger?.warn?.(
        {
          event: 'gemini.translate.upstream_error',
          model,
          targetLanguage,
          attempt: attempt + 1,
          maxAttempts: maxRetries + 1,
          httpStatus: response.status,
          upstreamStatus: upstreamStatus || 'UNKNOWN',
        },
        'Gemini translation upstream returned an error response',
      );

      if (isTransient && attempt < maxRetries) {
        await sleep(retryBaseDelayMs * (attempt + 1));
        continue;
      }

      if (
        response.status === 401 ||
        response.status === 403 ||
        (response.status === 400 && isInvalidApiKeyPayload(lastErrorPayload))
      ) {
        throw new TranslationProviderError(
          'INVALID_API_KEY',
          'Translation provider credentials are invalid',
          {
            httpStatus: response.status,
            upstreamStatus: upstreamStatus || 'INVALID_API_KEY',
          },
        );
      }

      if (response.status === 429) {
        throw new TranslationProviderError(
          'RATE_LIMITED',
          'Translation service is temporarily rate limited. Please try again shortly.',
          {
            httpStatus: 429,
            upstreamStatus: upstreamStatus || 'RESOURCE_EXHAUSTED',
          },
        );
      }

      if (response.status === 408 || response.status === 504) {
        throw new TranslationProviderError(
          'PROVIDER_TIMEOUT',
          'Translation request timed out. Please try again.',
          {
            httpStatus: response.status,
            upstreamStatus: upstreamStatus || 'DEADLINE_EXCEEDED',
          },
        );
      }

      if (response.status === 503 || upstreamStatus === 'UNAVAILABLE') {
        throw new TranslationProviderError(
          'PROVIDER_OVERLOADED',
          'Translation service is temporarily experiencing high demand. Please try again shortly.',
          {
            httpStatus: 503,
            upstreamStatus: upstreamStatus || 'UNAVAILABLE',
          },
        );
      }

      throw new TranslationProviderError(
        'PROVIDER_ERROR',
        'Translation provider request failed',
        { httpStatus: response.status, upstreamStatus: upstreamStatus || 'ERROR' },
      );
    }

    let body;
    try {
      body = await response.json();
    } catch {
      throw new TranslationProviderError(
        'MALFORMED_RESPONSE',
        'Translation provider returned a malformed response',
        { httpStatus: response.status, upstreamStatus: 'INVALID_JSON_ENVELOPE' },
      );
    }

    const rawText = extractGeminiCandidateText(body);
    if (!rawText) {
      const finishReason = body?.candidates?.[0]?.finishReason || 'NO_CANDIDATES';
      logger?.warn?.(
        {
          event: 'gemini.translate.empty_candidate',
          model,
          targetLanguage,
          finishReason,
        },
        'Gemini translation returned no text candidate',
      );
      throw new TranslationProviderError(
        'MALFORMED_RESPONSE',
        'Translation provider returned a malformed response',
        { httpStatus: 200, upstreamStatus: String(finishReason) },
      );
    }

    let parsedJson;
    try {
      parsedJson = JSON.parse(stripJsonCodeFences(rawText));
    } catch {
      throw new TranslationProviderError(
        'MALFORMED_RESPONSE',
        'Translation provider returned a malformed response',
        { httpStatus: 200, upstreamStatus: 'INVALID_JSON_CONTENT' },
      );
    }

    const validated = translatedFieldsSchema.safeParse(parsedJson);
    if (!validated.success) {
      throw new TranslationProviderError(
        'MALFORMED_RESPONSE',
        'Translation provider returned a malformed response',
        { httpStatus: 200, upstreamStatus: 'SCHEMA_MISMATCH' },
      );
    }

    const result = {
      name: nonEmptyPayload.name ? (validated.data.name?.trim() ?? '') : '',
      description: nonEmptyPayload.description
        ? (validated.data.description?.trim() ?? '')
        : '',
      indications: nonEmptyPayload.indications
        ? (validated.data.indications?.trim() ?? '')
        : '',
      warnings: nonEmptyPayload.warnings
        ? (validated.data.warnings?.trim() ?? '')
        : '',
      sideEffects: nonEmptyPayload.sideEffects
        ? (validated.data.sideEffects?.trim() ?? '')
        : '',
      usageInstructions: nonEmptyPayload.usageInstructions
        ? (validated.data.usageInstructions?.trim() ?? '')
        : '',
    };

    const hasAnyTranslatedOutput = Object.keys(nonEmptyPayload).some(
      (key) => result[key].length > 0,
    );
    if (!hasAnyTranslatedOutput) {
      throw new TranslationProviderError(
        'MALFORMED_RESPONSE',
        'Translation provider returned a malformed response',
        { httpStatus: 200, upstreamStatus: 'EMPTY_FIELDS' },
      );
    }

    if (
      isWrongTargetLanguageOutput(
        sourceLanguage,
        targetLanguage,
        nonEmptyPayload,
        result,
      )
    ) {
      logger?.warn?.(
        {
          event: 'gemini.translate.wrong_target_script',
          model,
          sourceLanguage,
          targetLanguage,
        },
        'Gemini translation echoed source script instead of target language',
      );
      throw new TranslationProviderError(
        'UNTRANSLATED_OUTPUT',
        'Translation output did not match the target language. Please retry.',
        { httpStatus: 200, upstreamStatus: 'WRONG_TARGET_SCRIPT' },
      );
    }

    return result;
  }

  return {
    id: 'gemini',
    model: primaryModel,

    async translate({ sourceLanguage, targetLanguage, sourceContent }) {
      if (!apiKey) {
        throw new TranslationProviderError(
          'INVALID_API_KEY',
          'Translation provider credentials are invalid',
        );
      }

      const nonEmptyPayload = {};
      for (const field of TRANSLATABLE_FIELDS) {
        const value = String(sourceContent?.[field] ?? '').trim();
        if (value.length > 0) {
          nonEmptyPayload[field] = value;
        }
      }

      if (Object.keys(nonEmptyPayload).length === 0) {
        return {
          name: '',
          description: '',
          indications: '',
          warnings: '',
          sideEffects: '',
          usageInstructions: '',
        };
      }

      const sourceLabel = PROVIDER_LANGUAGE_NAMES[sourceLanguage] || sourceLanguage;
      const targetLabel = PROVIDER_LANGUAGE_NAMES[targetLanguage] || targetLanguage;

      const userPromptParts = [
        `Translate the following medicine information fields from ${sourceLabel} to ${targetLabel}.`,
      ];

      if (sourceContent?.genericName?.trim()) {
        userPromptParts.push(
          `Reference generic name (preserve clinical accuracy): ${sourceContent.genericName.trim()}`,
        );
      }

      userPromptParts.push(JSON.stringify(nonEmptyPayload));

      const responseSchemaProperties = {};
      for (const key of Object.keys(nonEmptyPayload)) {
        responseSchemaProperties[key] = { type: 'STRING' };
      }

      const requestBody = JSON.stringify({
        systemInstruction: {
          parts: [{ text: MEDICAL_TRANSLATION_SYSTEM_PROMPT }],
        },
        contents: [
          {
            role: 'user',
            parts: [{ text: userPromptParts.join('\n') }],
          },
        ],
        safetySettings: MEDICAL_TRANSLATION_SAFETY_SETTINGS,
        generationConfig: {
          temperature: 0.1,
          responseMimeType: 'application/json',
          responseSchema: {
            type: 'OBJECT',
            properties: responseSchemaProperties,
            required: Object.keys(nonEmptyPayload),
          },
        },
      });

      let lastError = null;
      for (let i = 0; i < candidateModels.length; i += 1) {
        const model = candidateModels[i];
        try {
          return await translateWithModel({
            model,
            sourceLanguage,
            targetLanguage,
            requestBody,
            nonEmptyPayload,
          });
        } catch (error) {
          lastError = error;
          const canFallback =
            i < candidateModels.length - 1 &&
            error instanceof TranslationProviderError &&
            FALLBACK_ELIGIBLE_CODES.has(error.code);

          if (canFallback) {
            logger?.warn?.(
              {
                event: 'gemini.translate.model_fallback',
                fromModel: model,
                toModel: candidateModels[i + 1],
                targetLanguage,
                reasonCode: error.code,
              },
              'Primary Gemini translation model unavailable; switching to fallback model',
            );
            continue;
          }

          throw error;
        }
      }

      throw lastError;
    },
  };
}

module.exports = {
  DEFAULT_GEMINI_MODEL,
  DEFAULT_GEMINI_FALLBACK_MODELS,
  DEFAULT_GEMINI_BASE_URL,
  createGeminiTranslationProvider,
  extractGeminiCandidateText,
};
