const { TtsProviderError } = require('./errors');
const { concatWavBuffers, ensureAudioContainerBuffer } = require('./wav-helper');

const DEFAULT_GEMINI_TTS_MODEL = 'gemini-3.8-flash-tts';
const DEFAULT_GEMINI_TTS_FALLBACK_MODELS = Object.freeze([
  'gemini-3.8-flash-lite-tts',
  'gemini-3.1-flash-tts-preview',
  'gemini-2.5-flash-preview-tts',
  'gemini-2.5-pro-preview-tts',
]);
const DEFAULT_GEMINI_TTS_VOICE = 'Kore';
const DEFAULT_GEMINI_TTS_BASE_URL =
  'https://generativelanguage.googleapis.com/v1beta';
const DEFAULT_TIMEOUT_MS = 120_000;
const DEFAULT_MAX_CHUNK_CHARS = 1200;
const DEFAULT_RETRY_BASE_DELAY_MS = 1_000;
const MAX_RETRYABLE_DELAY_MS = 6_000;

const FALLBACK_ELIGIBLE_CODES = new Set([
  'TTS_QUOTA_EXHAUSTED',
  'TTS_RATE_LIMITED',
  'TTS_OVERLOADED',
  'TTS_TIMEOUT',
  'TTS_PROVIDER_ERROR',
  'TTS_SAFETY_BLOCKED',
  'TTS_MALFORMED_RESPONSE',
]);

const MEDICAL_TTS_SAFETY_SETTINGS = Object.freeze([
  { category: 'HARM_CATEGORY_HARASSMENT', threshold: 'BLOCK_ONLY_HIGH' },
  { category: 'HARM_CATEGORY_HATE_SPEECH', threshold: 'BLOCK_ONLY_HIGH' },
  { category: 'HARM_CATEGORY_SEXUALLY_EXPLICIT', threshold: 'BLOCK_ONLY_HIGH' },
  { category: 'HARM_CATEGORY_DANGEROUS_CONTENT', threshold: 'BLOCK_ONLY_HIGH' },
]);

const LANGUAGE_VOICE_PREFERENCES = Object.freeze({
  ar: 'Kore',
  en: 'Kore',
  ku: 'Kore',
  hi: 'Kore',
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

function isInvalidKeyError(payload) {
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

function parseRetryAfterHeaderMs(response) {
  const headerValue = response?.headers?.get?.('retry-after');
  if (typeof headerValue !== 'string' || headerValue.trim().length === 0) {
    return null;
  }

  const trimmed = headerValue.trim();
  if (/^\d+(?:\.\d+)?$/.test(trimmed)) {
    const seconds = Number(trimmed);
    return Number.isFinite(seconds) && seconds > 0
      ? Math.round(seconds * 1000)
      : null;
  }

  const parsedDate = Date.parse(trimmed);
  if (!Number.isNaN(parsedDate)) {
    const delta = parsedDate - Date.now();
    return delta > 0 ? delta : null;
  }

  return null;
}

function parseExplicitRetryDelayMs(response, payload) {
  const details = payload?.error?.details;
  if (Array.isArray(details)) {
    for (const item of details) {
      if (item && typeof item.retryDelay === 'string') {
        const secMatch = /^(\d+(?:\.\d+)?)s$/i.exec(item.retryDelay.trim());
        if (secMatch) {
          const ms = Math.round(Number(secMatch[1]) * 1000);
          if (ms > 0) return ms;
        }
      }
    }
  }

  const headerMs = parseRetryAfterHeaderMs(response);
  if (headerMs !== null) {
    return headerMs;
  }

  const message = String(payload?.error?.message || '');
  const hourMinMatch = /retry in (\d+)\s*h(?:ours?)?(?:\s+(\d+)\s*m(?:in(?:utes?)?)?)?/i.exec(
    message,
  );
  if (hourMinMatch) {
    const hours = Number(hourMinMatch[1]);
    const mins = hourMinMatch[2] ? Number(hourMinMatch[2]) : 0;
    const totalMs = (hours * 3600 + mins * 60) * 1000;
    if (totalMs > 0) return totalMs;
  }

  const minMatch = /retry in (\d+(?:\.\d+)?)\s*m(?:in(?:utes?)?)?(?:\b|$)/i.exec(
    message,
  );
  if (minMatch) {
    const totalMs = Math.round(Number(minMatch[1]) * 60 * 1000);
    if (totalMs > 0) return totalMs;
  }

  const secInMsg = /retry in (\d+(?:\.\d+)?)\s*s(?:ec(?:onds?)?)?(?:\b|$)/i.exec(
    message,
  );
  if (secInMsg) {
    const totalMs = Math.round(Number(secInMsg[1]) * 1000);
    if (totalMs > 0) return totalMs;
  }

  return null;
}

const QUOTA_EXHAUSTION_MESSAGE_PATTERN =
  /exceeded your current quota|quota exceeded|insufficient[_ ]quota|billing|credits?|per day|daily|limit:\s*0|retry in \d+\s*h/i;

const QUOTA_EXHAUSTION_VIOLATION_PATTERN =
  /perday|daily|billing|credit|freetier|limit:\s*0/i;

function isQuotaExhaustedResponse(payload, retryAfterMs) {
  if (retryAfterMs !== null && retryAfterMs > MAX_RETRYABLE_DELAY_MS) {
    return true;
  }

  const message = String(payload?.error?.message || '');
  if (QUOTA_EXHAUSTION_MESSAGE_PATTERN.test(message)) {
    return true;
  }

  const details = payload?.error?.details;
  if (Array.isArray(details)) {
    for (const item of details) {
      if (!item || typeof item !== 'object') continue;
      const typeName = String(item['@type'] || '');
      if (!/QuotaFailure/i.test(typeName)) continue;

      const violations = Array.isArray(item.violations) ? item.violations : [];
      if (violations.length === 0) {
        return true;
      }

      const hasQuotaExhaustionViolation = violations.some((violation) => {
        const text = [
          violation?.quotaId,
          violation?.quotaMetric,
          violation?.description,
        ]
          .filter(Boolean)
          .join(' ');
        if (/perminute/i.test(text) && !/perday|daily|limit:\s*0/i.test(text)) {
          return false;
        }
        return QUOTA_EXHAUSTION_VIOLATION_PATTERN.test(text) || /quota/i.test(text);
      });

      if (hasQuotaExhaustionViolation) {
        return true;
      }
    }
  }

  return false;
}

function extractInlineAudioPart(payload) {
  const parts = payload?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) return null;

  for (const part of parts) {
    const inlineData = part?.inlineData || part?.inline_data;
    if (
      inlineData &&
      typeof inlineData.data === 'string' &&
      inlineData.data.trim().length > 0
    ) {
      return {
        data: inlineData.data.trim(),
        mimeType: inlineData.mimeType || inlineData.mime_type || 'audio/wav',
      };
    }
  }

  return null;
}

function splitScriptIntoChunks(text, maxChunkChars = DEFAULT_MAX_CHUNK_CHARS) {
  const cleaned = String(text || '').trim();
  if (!cleaned) return [];
  if (cleaned.length <= maxChunkChars) return [cleaned];

  const paragraphs = cleaned
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  const units = [];
  for (const para of paragraphs) {
    if (para.length <= maxChunkChars) {
      units.push(para);
      continue;
    }
    const lines = para
      .split(/(?<=[.!?।؟\n])\s+|\n+/)
      .map((s) => s.trim())
      .filter(Boolean);
    for (const line of lines) {
      if (line.length <= maxChunkChars) {
        units.push(line);
      } else {
        for (let i = 0; i < line.length; i += maxChunkChars) {
          units.push(line.slice(i, i + maxChunkChars).trim());
        }
      }
    }
  }

  const chunks = [];
  let current = '';
  for (const unit of units) {
    const candidate = current ? `${current}\n\n${unit}` : unit;
    if (candidate.length <= maxChunkChars) {
      current = candidate;
    } else {
      if (current) chunks.push(current);
      current = unit;
    }
  }
  if (current) chunks.push(current);

  return chunks;
}

function createGeminiTtsProvider(config, options = {}) {
  const fetchImpl = options.fetchImpl || globalThis.fetch;
  const logger = options.logger;
  const apiKey = (
    config?.GEMINI_TTS_API_KEY ||
    config?.GEMINI_API_KEY ||
    ''
  ).trim();
  const primaryModel = (
    config?.GEMINI_TTS_MODEL || DEFAULT_GEMINI_TTS_MODEL
  ).trim();
  const fallbackModels = Array.isArray(options.fallbackModels)
    ? options.fallbackModels
    : config?.NODE_ENV === 'test'
      ? []
      : DEFAULT_GEMINI_TTS_FALLBACK_MODELS;
  const candidateModels = Array.from(
    new Set([primaryModel, ...fallbackModels].filter(Boolean)),
  );
  const defaultVoice = (
    config?.GEMINI_TTS_VOICE || DEFAULT_GEMINI_TTS_VOICE
  ).trim();
  const baseUrl = (
    config?.GEMINI_TTS_BASE_URL ||
    config?.GEMINI_BASE_URL ||
    DEFAULT_GEMINI_TTS_BASE_URL
  ).replace(/\/+$/, '');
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

  async function synthesizeWithModel({ model, language, voiceName, requestBody }) {
    const endpoint = `${baseUrl}/models/${encodeURIComponent(model)}:generateContent`;

    let response;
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
          throw new TtsProviderError(
            'TTS_TIMEOUT',
            'Speech generation timed out',
            { stage: 'tts_generation', httpStatus: 504, upstreamStatus: 'TIMEOUT' },
          );
        }
        if (attempt < maxRetries) {
          await sleep(retryBaseDelayMs * (attempt + 1));
          continue;
        }
        throw new TtsProviderError(
          'TTS_PROVIDER_ERROR',
          'Unable to reach speech generation provider',
          { stage: 'tts_generation', upstreamStatus: 'NETWORK_ERROR' },
        );
      }

      if (response.ok) {
        break;
      }

      let errorPayload = null;
      try {
        errorPayload = await response.json();
      } catch {
        errorPayload = null;
      }

      const upstreamStatus = String(errorPayload?.error?.status || '');
      const retryAfterMs = parseExplicitRetryDelayMs(response, errorPayload);
      const isLongQuotaExhaustion =
        response.status === 429 &&
        isQuotaExhaustedResponse(errorPayload, retryAfterMs);
      const canRetry =
        attempt < maxRetries &&
        (response.status === 503 ||
          response.status === 500 ||
          (response.status === 429 && !isLongQuotaExhaustion));

      logger?.warn?.(
        {
          event: 'gemini.tts.upstream_error',
          model,
          language,
          attempt: attempt + 1,
          maxAttempts: maxRetries + 1,
          httpStatus: response.status,
          upstreamStatus: upstreamStatus || 'UNKNOWN',
          retryAfterMs,
        },
        'Gemini TTS upstream returned an error response',
      );

      if (canRetry) {
        const waitMs =
          retryAfterMs !== null
            ? Math.min(retryAfterMs, MAX_RETRYABLE_DELAY_MS)
            : retryBaseDelayMs * (attempt + 1);
        await sleep(waitMs);
        continue;
      }

      if (
        response.status === 401 ||
        response.status === 403 ||
        (response.status === 400 && isInvalidKeyError(errorPayload))
      ) {
        throw new TtsProviderError(
          'TTS_INVALID_API_KEY',
          'Speech generation provider credentials are invalid',
          {
            stage: 'tts_generation',
            httpStatus: response.status,
            upstreamStatus: upstreamStatus || 'INVALID_API_KEY',
          },
        );
      }

      if (response.status === 429) {
        throw new TtsProviderError(
          isLongQuotaExhaustion ? 'TTS_QUOTA_EXHAUSTED' : 'TTS_RATE_LIMITED',
          isLongQuotaExhaustion
            ? 'Speech generation quota has been reached for this model'
            : 'Speech generation is temporarily rate limited',
          {
            stage: 'tts_generation',
            httpStatus: 429,
            upstreamStatus: upstreamStatus || 'RESOURCE_EXHAUSTED',
            retryAfterMs,
          },
        );
      }

      if (response.status === 408 || response.status === 504) {
        throw new TtsProviderError(
          'TTS_TIMEOUT',
          'Speech generation timed out',
          {
            stage: 'tts_generation',
            httpStatus: response.status,
            upstreamStatus: upstreamStatus || 'DEADLINE_EXCEEDED',
          },
        );
      }

      if (response.status === 503 || upstreamStatus === 'UNAVAILABLE') {
        throw new TtsProviderError(
          'TTS_OVERLOADED',
          'Speech generation service is temporarily experiencing high demand',
          {
            stage: 'tts_generation',
            httpStatus: 503,
            upstreamStatus: upstreamStatus || 'UNAVAILABLE',
          },
        );
      }

      throw new TtsProviderError(
        'TTS_PROVIDER_ERROR',
        'Speech generation provider failed',
        {
          stage: 'tts_generation',
          httpStatus: response.status,
          upstreamStatus: upstreamStatus || 'ERROR',
        },
      );
    }

    let body;
    try {
      body = await response.json();
    } catch {
      throw new TtsProviderError(
        'TTS_MALFORMED_RESPONSE',
        'Speech generation returned a malformed response',
        { stage: 'tts_generation', httpStatus: 200, upstreamStatus: 'INVALID_JSON_ENVELOPE' },
      );
    }

    const inlineAudio = extractInlineAudioPart(body);
    if (!inlineAudio) {
      const finishReason = String(
        body?.candidates?.[0]?.finishReason || 'NO_AUDIO_PART',
      );
      if (finishReason === 'SAFETY' || finishReason === 'PROHIBITED_CONTENT') {
        logger?.warn?.(
          {
            event: 'gemini.tts.safety_blocked',
            model,
            language,
            finishReason,
          },
          'Gemini TTS model blocked legitimate medical narration with safety filter',
        );
        throw new TtsProviderError(
          'TTS_SAFETY_BLOCKED',
          'Speech generation was blocked by provider safety filter',
          { stage: 'tts_generation', httpStatus: 200, upstreamStatus: finishReason },
        );
      }
      throw new TtsProviderError(
        'TTS_MALFORMED_RESPONSE',
        'Speech generation response did not contain audio data',
        { stage: 'tts_generation', httpStatus: 200, upstreamStatus: finishReason },
      );
    }

    const rawBuffer = Buffer.from(inlineAudio.data, 'base64');
    if (rawBuffer.length === 0) {
      throw new TtsProviderError(
        'TTS_MALFORMED_RESPONSE',
        'Speech generation returned empty audio data',
        { stage: 'audio_conversion', httpStatus: 200, upstreamStatus: 'EMPTY_AUDIO_BYTES' },
      );
    }

    let normalized;
    try {
      normalized = ensureAudioContainerBuffer(rawBuffer, inlineAudio.mimeType);
    } catch {
      throw new TtsProviderError(
        'TTS_AUDIO_CONVERSION_FAILED',
        'Generated audio could not be prepared for storage',
        { stage: 'audio_conversion', upstreamStatus: inlineAudio.mimeType },
      );
    }

    return {
      audioBuffer: normalized.buffer,
      mimeType: normalized.mimeType,
      voiceName,
      model,
    };
  }

  return {
    id: 'gemini',
    model: primaryModel,

    async synthesize({ language, text }) {
      if (!apiKey) {
        throw new TtsProviderError(
          'TTS_NOT_CONFIGURED',
          'Speech generation service is not configured',
          { stage: 'tts_generation' },
        );
      }

      const trimmedText = String(text || '').trim();
      if (!trimmedText) {
        throw new TtsProviderError(
          'EMPTY_SCRIPT',
          'No approved content available for speech generation',
          { stage: 'tts_generation' },
        );
      }

      const voiceName =
        defaultVoice ||
        LANGUAGE_VOICE_PREFERENCES[language] ||
        DEFAULT_GEMINI_TTS_VOICE;

      const maxChunkChars =
        Number.isFinite(options.maxChunkChars) && options.maxChunkChars > 100
          ? options.maxChunkChars
          : DEFAULT_MAX_CHUNK_CHARS;
      const chunks = splitScriptIntoChunks(trimmedText, maxChunkChars);
      const exhaustedModels = new Set();

      async function synthesizeSingleChunk(chunkText) {
        // Send only the verbatim medicine text so Gemini TTS begins reading
        // the medicine details immediately without speaking meta instructions.
        const requestBody = JSON.stringify({
          contents: [
            {
              role: 'user',
              parts: [{ text: chunkText }],
            },
          ],
          safetySettings: MEDICAL_TTS_SAFETY_SETTINGS,
          generationConfig: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: {
                  voiceName,
                },
              },
            },
          },
        });

        let lastError = null;
        for (let i = 0; i < candidateModels.length; i += 1) {
          const model = candidateModels[i];
          if (exhaustedModels.has(model)) {
            continue;
          }
          try {
            return await synthesizeWithModel({
              model,
              language,
              voiceName,
              requestBody,
            });
          } catch (error) {
            lastError = error;
            if (
              error instanceof TtsProviderError &&
              error.code === 'TTS_QUOTA_EXHAUSTED'
            ) {
              exhaustedModels.add(model);
            }
            const nextModel = candidateModels
              .slice(i + 1)
              .find((m) => !exhaustedModels.has(m));
            const canFallback =
              Boolean(nextModel) &&
              error instanceof TtsProviderError &&
              FALLBACK_ELIGIBLE_CODES.has(error.code);

            if (canFallback) {
              logger?.warn?.(
                {
                  event: 'gemini.tts.model_fallback',
                  fromModel: model,
                  toModel: nextModel,
                  language,
                  reasonCode: error.code,
                },
                'Primary Gemini TTS model unavailable; switching to fallback TTS model',
              );
              continue;
            }

            throw error;
          }
        }

        throw lastError;
      }

      if (chunks.length === 1) {
        return synthesizeSingleChunk(chunks[0]);
      }

      const wavParts = [];
      let usedModel = primaryModel;
      for (const chunk of chunks) {
        const piece = await synthesizeSingleChunk(chunk);
        wavParts.push(piece.audioBuffer);
        usedModel = piece.model;
      }

      const combinedBuffer = concatWavBuffers(wavParts);
      return {
        audioBuffer: combinedBuffer,
        mimeType: 'audio/wav',
        voiceName,
        model: usedModel,
      };
    },
  };
}

module.exports = {
  DEFAULT_GEMINI_TTS_MODEL,
  DEFAULT_GEMINI_TTS_FALLBACK_MODELS,
  DEFAULT_GEMINI_TTS_VOICE,
  DEFAULT_GEMINI_TTS_BASE_URL,
  splitScriptIntoChunks,
  createGeminiTtsProvider,
};
