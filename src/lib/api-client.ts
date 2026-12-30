import axios from 'axios';
import {
  API_BASE_URL,
  API_TIMEOUT_MS,
  PUBLIC_API_TIMEOUT_MS,
  PUBLIC_PROXY_BASE_URL,
} from '@/constants/api';
import { ApiError, normalizeApiError } from './api-error';

type UnauthorizedHandler = (error: ApiError) => void;

let unauthorizedHandler: UnauthorizedHandler | null = null;

/**
 * Registers a centralized handler invoked when the backend responds with HTTP 401
 * (for example, expired or missing HTTP-only session cookies).
 */
export function setUnauthorizedHandler(handler: UnauthorizedHandler | null): void {
  unauthorizedHandler = handler;
}

/**
 * Shared Axios instance configured for the SmartMed QR Express backend.
 * Uses `withCredentials: true` so browser requests automatically carry
 * HTTP-only authentication cookies without exposing tokens to client JavaScript.
 */
export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: API_TIMEOUT_MS,
  withCredentials: true,
  headers: {
    Accept: 'application/json',
    'Content-Type': 'application/json',
  },
});

apiClient.interceptors.request.use((config) => {
  if (typeof FormData !== 'undefined' && config.data instanceof FormData) {
    if (typeof config.headers.delete === 'function') {
      config.headers.delete('Content-Type');
    } else {
      delete (config.headers as Record<string, unknown>)['Content-Type'];
    }
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  (error: unknown) => {
    const normalized = normalizeApiError(error);

    if (normalized.status === 401 && unauthorizedHandler) {
      unauthorizedHandler(normalized);
    }

    return Promise.reject(normalized);
  }
);

/**
 * Dedicated credential-free, same-origin Axios instance for public patient-facing
 * routes (`/api/public/...`). Never sends cookies, never triggers cross-site
 * preflights or ITP cookie restrictions on mobile Safari / QR scanner WebViews,
 * and never triggers Admin session expiration handlers.
 */
export const publicApiClient = axios.create({
  baseURL: PUBLIC_PROXY_BASE_URL,
  timeout: PUBLIC_API_TIMEOUT_MS,
  withCredentials: false,
  headers: {
    Accept: 'application/json',
  },
});

publicApiClient.interceptors.response.use(
  (response) => response,
  (error: unknown) => Promise.reject(normalizeApiError(error))
);
