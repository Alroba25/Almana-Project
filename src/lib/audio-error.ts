import type { AdminDictionary, AdminLocale } from '@/i18n';
import { isApiError } from '@/lib/api-error';
import type { MedicineAudioMetaEntry } from '@/types/medicine';

export type AudioErrorKind =
  | 'quota_exhausted'
  | 'rate_limited'
  | 'service_unavailable'
  | 'network'
  | 'auth'
  | 'validation'
  | 'generic';

export interface ResolvedAudioError {
  readonly kind: AudioErrorKind;
  readonly message: string;
}

const CONFIRMED_QUOTA_ERROR_CODES = new Set([
  'AUDIO_QUOTA_EXHAUSTED',
  'TTS_QUOTA_EXHAUSTED',
  'QUOTA_EXHAUSTED',
]);

const RATE_LIMIT_ERROR_CODES = new Set([
  'AUDIO_RATE_LIMITED',
  'TTS_RATE_LIMITED',
  'RATE_LIMIT_EXCEEDED',
]);

const SERVICE_UNAVAILABLE_ERROR_CODES = new Set([
  'AUDIO_SERVICE_UNAVAILABLE',
  'AUDIO_NOT_CONFIGURED',
  'TTS_OVERLOADED',
  'TTS_TIMEOUT',
  'TTS_PROVIDER_ERROR',
  'TTS_NOT_CONFIGURED',
  'TTS_INVALID_API_KEY',
  'CLOUDINARY_NOT_CONFIGURED',
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function extractApiErrorCode(details: unknown): string | null {
  if (!isRecord(details)) return null;

  if (typeof details.code === 'string' && details.code.trim().length > 0) {
    return details.code.trim();
  }

  const errors = details.errors;
  if (Array.isArray(errors) && errors.length > 0) {
    const first = errors[0];
    if (isRecord(first) && typeof first.code === 'string' && first.code.trim().length > 0) {
      return first.code.trim();
    }
  }

  return null;
}

function extractRetryAfterFromDetails(details: unknown): string | null {
  if (!isRecord(details)) return null;

  const direct = details.retryAfter ?? details.resetAt;
  if (typeof direct === 'string' && direct.trim().length > 0) {
    return direct.trim();
  }

  if (typeof details.retryAfterSeconds === 'number' && details.retryAfterSeconds > 0) {
    return new Date(Date.now() + details.retryAfterSeconds * 1000).toISOString();
  }

  const data = details.data;
  if (isRecord(data)) {
    const nested = data.retryAfter ?? data.resetAt;
    if (typeof nested === 'string' && nested.trim().length > 0) {
      return nested.trim();
    }
    if (typeof data.retryAfterSeconds === 'number' && data.retryAfterSeconds > 0) {
      return new Date(Date.now() + data.retryAfterSeconds * 1000).toISOString();
    }
  }

  const errors = details.errors;
  if (Array.isArray(errors) && errors.length > 0 && isRecord(errors[0])) {
    const errRetry = errors[0].retryAfter ?? errors[0].resetAt;
    if (typeof errRetry === 'string' && errRetry.trim().length > 0) {
      return errRetry.trim();
    }
  }

  return null;
}

/**
 * Formats an authoritative future `retryAfter` ISO timestamp into a clean,
 * natural wait duration in Arabic or English. Returns `null` when no reliable
 * future reset time is provided so callers fall back to the 10-hour default.
 */
export function formatAudioRetryWait(
  retryAfter: string | null | undefined,
  locale: AdminLocale,
  nowMs: number = Date.now()
): string | null {
  if (!retryAfter || typeof retryAfter !== 'string') {
    return null;
  }

  const targetMs = Date.parse(retryAfter);
  if (Number.isNaN(targetMs)) {
    return null;
  }

  const remainingMs = targetMs - nowMs;
  if (remainingMs < 60_000) {
    return null;
  }

  const remainingMinutes = Math.ceil(remainingMs / 60_000);
  if (remainingMinutes < 60) {
    if (locale === 'ar') {
      if (remainingMinutes === 1) return 'دقيقة واحدة';
      if (remainingMinutes === 2) return 'دقيقتين';
      if (remainingMinutes <= 10) return `${remainingMinutes} دقائق`;
      return `${remainingMinutes} دقيقة`;
    }
    return remainingMinutes === 1 ? '1 minute' : `${remainingMinutes} minutes`;
  }

  const remainingHours = Math.ceil(remainingMs / 3_600_000);
  if (locale === 'ar') {
    if (remainingHours === 1) return 'ساعة واحدة';
    if (remainingHours === 2) return 'ساعتين';
    if (remainingHours <= 10) return `${remainingHours} ساعات`;
    return `${remainingHours} ساعة`;
  }

  return remainingHours === 1 ? '1 hour' : `${remainingHours} hours`;
}

function formatQuotaExhaustedMessage(
  retryAfter: string | null | undefined,
  t: AdminDictionary,
  locale: AdminLocale,
  nowMs: number
): string {
  const waitDuration = formatAudioRetryWait(retryAfter, locale, nowMs);
  if (waitDuration) {
    return t.toasts.audioQuotaExhaustedWithWait(waitDuration);
  }
  return t.toasts.audioQuotaExhaustedDefault;
}

/**
 * Classifies a failed `audioMeta` entry returned by the backend into a
 * provider-agnostic, user-friendly localized message.
 */
export function resolveAudioMetaError(
  meta: Pick<MedicineAudioMetaEntry, 'errorCode' | 'retryAfter'> | null | undefined,
  t: AdminDictionary,
  locale: AdminLocale,
  nowMs: number = Date.now()
): ResolvedAudioError {
  const code = meta?.errorCode ?? null;

  if (code && CONFIRMED_QUOTA_ERROR_CODES.has(code)) {
    return {
      kind: 'quota_exhausted',
      message: formatQuotaExhaustedMessage(meta?.retryAfter, t, locale, nowMs),
    };
  }

  if (code && RATE_LIMIT_ERROR_CODES.has(code)) {
    return {
      kind: 'rate_limited',
      message: t.toasts.audioRateLimitedError,
    };
  }

  if (code && SERVICE_UNAVAILABLE_ERROR_CODES.has(code)) {
    return {
      kind: 'service_unavailable',
      message: t.toasts.audioServiceUnavailableError,
    };
  }

  return {
    kind: 'generic',
    message: t.toasts.audioRetryError,
  };
}

/**
 * Classifies a synchronous audio API failure (such as HTTP 429/503/network/401/400)
 * while strictly distinguishing confirmed quota exhaustion from generic HTTP 429
 * rate limiting, network failures, auth errors, validation errors, and transient
 * server/service errors. Never exposes provider names or technical details.
 */
export function resolveAudioRequestError(
  error: unknown,
  t: AdminDictionary,
  locale: AdminLocale,
  nowMs: number = Date.now()
): ResolvedAudioError {
  if (isApiError(error)) {
    const backendCode = extractApiErrorCode(error.details);
    const retryAfter = extractRetryAfterFromDetails(error.details);

    if (
      (backendCode && CONFIRMED_QUOTA_ERROR_CODES.has(backendCode)) ||
      CONFIRMED_QUOTA_ERROR_CODES.has(error.code)
    ) {
      return {
        kind: 'quota_exhausted',
        message: formatQuotaExhaustedMessage(retryAfter, t, locale, nowMs),
      };
    }

    if (error.isNetworkError || error.isTimeout) {
      return {
        kind: 'network',
        message: t.toasts.audioNetworkError,
      };
    }

    if (error.status === 401 || error.status === 403) {
      return {
        kind: 'auth',
        message: t.toasts.audioAuthError,
      };
    }

    if (error.status === 400 || error.status === 422) {
      return {
        kind: 'validation',
        message: t.toasts.audioValidationError,
      };
    }

    // Do NOT classify unconfirmed HTTP 429 (e.g. route-level RATE_LIMIT_EXCEEDED) as exhausted credits
    if (
      error.status === 429 ||
      (backendCode && RATE_LIMIT_ERROR_CODES.has(backendCode))
    ) {
      return {
        kind: 'rate_limited',
        message: t.toasts.audioRateLimitedError,
      };
    }

    if (
      (error.status !== null && error.status >= 500) ||
      (backendCode && SERVICE_UNAVAILABLE_ERROR_CODES.has(backendCode))
    ) {
      return {
        kind: 'service_unavailable',
        message: t.toasts.audioServiceUnavailableError,
      };
    }
  }

  return {
    kind: 'generic',
    message: t.toasts.audioRetryError,
  };
}
