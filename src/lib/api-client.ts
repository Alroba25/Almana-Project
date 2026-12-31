import axios from 'axios';
import {
  ADMIN_API_TIMEOUT_MS,
  ADMIN_PROXY_BASE_URL,
  PUBLIC_API_TIMEOUT_MS,
  PUBLIC_PROXY_BASE_URL,
} from '@/constants/api';
import { ApiError, normalizeApiError } from './api-error';

type UnauthorizedHandler = (error: ApiError) => void;

let unauthorizedHandler: UnauthorizedHandler | null = null;

function isAuthCredentialEndpoint(url: string | undefined): boolean {
  if (!url) return false;
  const cleanPath = url.split('?')[0]?.replace(/\/+$/, '') ?? '';
  return (
    cleanPath.endsWith('/admin/auth/login') ||
    cleanPath.endsWith('/admin/auth/logout')
  );
}

/**
 * Registers a centralized handler invoked when an authenticated admin request
 * responds with HTTP 401 (for example, expired or missing HTTP-only session cookies).
 */
export function setUnauthorizedHandler(handler: UnauthorizedHandler | null): void {
  unauthorizedHandler = handler;
}

/**
 * Shared Axios instance for Admin portal requests, routed through the Next.js
 * same-origin proxy (`/api/admin/...`). Uses `withCredentials: true` so the
 * browser stores and transmits the first-party HTTP-only session cookie cleanly
 * across all browsers including iPhone Safari (ITP), without ever exposing JWTs
 * to client JavaScript or storage.
 */
export const apiClient = axios.create({
  baseURL: ADMIN_PROXY_BASE_URL,
  timeout: ADMIN_API_TIMEOUT_MS,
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
    const requestUrl = axios.isAxiosError(error) ? error.config?.url : undefined;

    if (
      normalized.status === 401 &&
      unauthorizedHandler &&
      !isAuthCredentialEndpoint(requestUrl)
    ) {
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
