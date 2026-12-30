import { describe, expect, it } from 'vitest';
import { getAdminDictionary } from '@/i18n';
import { ApiError } from '../api-error';
import {
  formatAudioRetryWait,
  resolveAudioMetaError,
  resolveAudioRequestError,
} from '../audio-error';

const FORBIDDEN_TECHNICAL_PATTERN =
  /gemini|google|openai|cloudinary|tts|resource_exhausted|model|api key|stack|429/i;

describe('audio-error — Quota Exhaustion Classification & Provider-Agnostic Localization', () => {
  const en = getAdminDictionary('en');
  const ar = getAdminDictionary('ar');

  it('returns the exact required 10-hour Arabic and English messages when credits are exhausted without a backend reset timestamp', () => {
    const enResult = resolveAudioMetaError(
      { errorCode: 'AUDIO_QUOTA_EXHAUSTED', retryAfter: null },
      en,
      'en'
    );
    expect(enResult.kind).toBe('quota_exhausted');
    expect(enResult.message).toBe(
      'Your available audio generation credits have been exhausted. Please try again in 10 hours.'
    );
    expect(enResult.message).not.toMatch(FORBIDDEN_TECHNICAL_PATTERN);

    const arResult = resolveAudioMetaError(
      { errorCode: 'AUDIO_QUOTA_EXHAUSTED', retryAfter: null },
      ar,
      'ar'
    );
    expect(arResult.kind).toBe('quota_exhausted');
    expect(arResult.message).toBe(
      'رصيد إنشاء الصوت المتاح انتهى حاليًا. يمكنك المحاولة مرة أخرى بعد 10 ساعات.'
    );
    expect(arResult.message).not.toMatch(FORBIDDEN_TECHNICAL_PATTERN);
  });

  it('uses an accurate backend retryAfter timestamp when provided instead of hardcoding 10 hours', () => {
    const now = Date.parse('2026-12-30T12:00:00.000Z');
    const fourHoursLater = new Date(now + 4 * 3_600_000).toISOString();

    expect(formatAudioRetryWait(fourHoursLater, 'en', now)).toBe('4 hours');
    expect(formatAudioRetryWait(fourHoursLater, 'ar', now)).toBe('4 ساعات');

    const enResult = resolveAudioMetaError(
      { errorCode: 'AUDIO_QUOTA_EXHAUSTED', retryAfter: fourHoursLater },
      en,
      'en',
      now
    );
    expect(enResult.message).toBe(
      'Your available audio generation credits have been exhausted. Please try again in 4 hours.'
    );

    const arResult = resolveAudioMetaError(
      { errorCode: 'AUDIO_QUOTA_EXHAUSTED', retryAfter: fourHoursLater },
      ar,
      'ar',
      now
    );
    expect(arResult.message).toBe(
      'رصيد إنشاء الصوت المتاح انتهى حاليًا. يمكنك المحاولة مرة أخرى بعد 4 ساعات.'
    );
  });

  it('does NOT classify unconfirmed HTTP 429 (such as route rate limits) as exhausted credits', () => {
    const routeRateLimitError = new ApiError({
      status: 429,
      code: 'HTTP_429',
      message: 'Too many audio generation requests. Please wait before trying again.',
      details: {
        errors: [{ code: 'RATE_LIMIT_EXCEEDED' }],
      },
    });

    const enResult = resolveAudioRequestError(routeRateLimitError, en, 'en');
    expect(enResult.kind).toBe('rate_limited');
    expect(enResult.message).not.toContain('10 hours');
    expect(enResult.message).not.toContain('credits');
    expect(enResult.message).not.toMatch(FORBIDDEN_TECHNICAL_PATTERN);

    const arResult = resolveAudioRequestError(routeRateLimitError, ar, 'ar');
    expect(arResult.kind).toBe('rate_limited');
    expect(arResult.message).not.toContain('10 ساعات');
    expect(arResult.message).not.toMatch(FORBIDDEN_TECHNICAL_PATTERN);
  });

  it('recognizes confirmed HTTP 429 quota exhaustion responses cleanly', () => {
    const confirmedQuotaError = new ApiError({
      status: 429,
      code: 'HTTP_429',
      message: 'Quota reached',
      details: {
        errors: [{ code: 'AUDIO_QUOTA_EXHAUSTED' }],
      },
    });

    const enResult = resolveAudioRequestError(confirmedQuotaError, en, 'en');
    expect(enResult.kind).toBe('quota_exhausted');
    expect(enResult.message).toBe(
      'Your available audio generation credits have been exhausted. Please try again in 10 hours.'
    );
  });

  it('distinguishes temporary service failures, network errors, auth errors, and invalid input from quota exhaustion', () => {
    const tempUnavailable = resolveAudioMetaError(
      { errorCode: 'AUDIO_SERVICE_UNAVAILABLE', retryAfter: null },
      en,
      'en'
    );
    expect(tempUnavailable.kind).toBe('service_unavailable');
    expect(tempUnavailable.message).toBe(en.toasts.audioServiceUnavailableError);
    expect(tempUnavailable.message).not.toMatch(FORBIDDEN_TECHNICAL_PATTERN);

    const networkErr = resolveAudioRequestError(
      new ApiError({ isNetworkError: true, status: null, code: 'NETWORK_ERROR' }),
      en,
      'en'
    );
    expect(networkErr.kind).toBe('network');
    expect(networkErr.message).toBe(en.toasts.audioNetworkError);

    const authErr = resolveAudioRequestError(
      new ApiError({ status: 401, code: 'HTTP_401' }),
      ar,
      'ar'
    );
    expect(authErr.kind).toBe('auth');
    expect(authErr.message).toBe(ar.toasts.audioAuthError);

    const validationErr = resolveAudioRequestError(
      new ApiError({ status: 400, code: 'HTTP_400' }),
      en,
      'en'
    );
    expect(validationErr.kind).toBe('validation');
    expect(validationErr.message).toBe(en.toasts.audioValidationError);
  });
});
