import axios from 'axios';
import type { ApiErrorShape } from '@/types/api';

const STATUS_MESSAGES: Readonly<Record<number, string>> = {
  400: 'Please check the entered information and try again.',
  401: 'Your session has expired. Please sign in again.',
  403: 'You do not have permission to perform this action.',
  404: 'The requested item could not be found.',
  409: 'This change conflicts with an existing record.',
  422: 'Please review the highlighted fields and try again.',
  429: 'Too many attempts. Please wait a moment and try again.',
  500: 'Something went wrong on our side. Please try again shortly.',
  502: 'The service is temporarily unavailable. Please try again shortly.',
  503: 'The service is temporarily unavailable. Please try again shortly.',
  504: 'The request took too long to respond. Please try again.',
};

interface ApiErrorInit extends Partial<ApiErrorShape> {
  originalError?: unknown;
}

export class ApiError extends Error implements ApiErrorShape {
  public readonly status: number | null;
  public readonly code: string;
  public readonly details: unknown;
  public readonly isNetworkError: boolean;
  public readonly isTimeout: boolean;
  public readonly isCanceled: boolean;
  public readonly originalError: unknown;

  constructor(init: ApiErrorInit = {}) {
    super(init.message ?? 'Something went wrong. Please try again.');
    this.name = 'ApiError';
    this.status = init.status ?? null;
    this.code = init.code ?? 'UNKNOWN_ERROR';
    this.details = init.details ?? null;
    this.isNetworkError = init.isNetworkError ?? false;
    this.isTimeout = init.isTimeout ?? false;
    this.isCanceled = init.isCanceled ?? false;
    this.originalError = init.originalError ?? null;
  }
}

function extractRecordField(value: unknown, key: string): string | null {
  if (typeof value !== 'object' || value === null) return null;
  const candidate = (value as Record<string, unknown>)[key];
  return typeof candidate === 'string' && candidate.trim().length > 0 ? candidate.trim() : null;
}

const TECHNICAL_PATTERNS = [
  /ECONNREFUSED/i,
  /ETIMEDOUT/i,
  /Mongoose/i,
  /Mongo/i,
  /CastError/i,
  /ValidationError/i,
  /TypeError/i,
  /ReferenceError/i,
  /http:\/\/localhost/i,
  /\/api\/v\d/i,
  /stack/i,
];

function isSafeUserMessage(message: string | null): message is string {
  if (!message || message.length > 180) return false;
  return !TECHNICAL_PATTERNS.some((pattern) => pattern.test(message));
}

export function normalizeApiError(error: unknown): ApiError {
  if (error instanceof ApiError) {
    return error;
  }

  if (axios.isCancel(error)) {
    return new ApiError({
      message: 'The request was canceled.',
      code: 'REQUEST_CANCELED',
      isCanceled: true,
      originalError: error,
    });
  }

  if (axios.isAxiosError(error)) {
    const status = error.response?.status ?? null;
    const data: unknown = error.response?.data;

    if (error.code === 'ECONNABORTED') {
      return new ApiError({
        message: 'The request took too long to respond. Please try again.',
        status,
        code: 'REQUEST_TIMEOUT',
        isTimeout: true,
        originalError: error,
      });
    }

    if (!error.response) {
      return new ApiError({
        message: 'Unable to connect right now. Please check your connection and try again.',
        code: 'NETWORK_ERROR',
        isNetworkError: true,
        originalError: error,
      });
    }

    const rawServerMessage =
      extractRecordField(data, 'message') ?? extractRecordField(data, 'error');

    const safeMessage =
      status !== null && status >= 500
        ? STATUS_MESSAGES[status] ?? STATUS_MESSAGES[500]
        : isSafeUserMessage(rawServerMessage)
          ? rawServerMessage
          : (status !== null ? STATUS_MESSAGES[status] : undefined) ??
            'Unable to complete your request. Please try again.';

    return new ApiError({
      message: safeMessage,
      status,
      code: status !== null ? `HTTP_${status}` : 'HTTP_ERROR',
      details: typeof data === 'object' ? data : null,
      originalError: error,
    });
  }

  return new ApiError({
    message: 'Something went wrong. Please try again.',
    originalError: error,
  });
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}

export function getUserFriendlyErrorMessage(
  error: unknown,
  fallback = 'Something went wrong. Please try again.'
): string {
  const normalized = normalizeApiError(error);
  return isSafeUserMessage(normalized.message) ? normalized.message : fallback;
}
