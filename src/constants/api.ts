export const DEFAULT_API_URL = 'http://localhost:5000/api/v1';

const rawApiUrl = process.env.NEXT_PUBLIC_API_URL?.trim();
export const API_BASE_URL = (rawApiUrl || DEFAULT_API_URL).replace(/\/+$/, '');

const parsedTimeout = Number(process.env.NEXT_PUBLIC_API_TIMEOUT_MS);
export const API_TIMEOUT_MS =
  Number.isFinite(parsedTimeout) && parsedTimeout > 0 ? parsedTimeout : 15_000;

/**
 * Confirmed backend API endpoint group prefixes for the Express + MongoDB API.
 * Concrete sub-routes and DTO schemas will be bound directly once backend
 * contracts are integrated.
 */
export const API_PREFIXES = {
  ADMIN_AUTH: '/admin/auth',
  ADMIN_MEDICINES: '/admin/medicines',
  ADMIN_ANALYTICS: '/admin/analytics',
  ADMIN_FEEDBACK: '/admin/feedback',
  PUBLIC_MEDICINES: '/public/medicines',
} as const;

export type ApiPrefixKey = keyof typeof API_PREFIXES;
