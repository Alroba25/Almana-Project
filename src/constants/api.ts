export const DEFAULT_API_URL = 'http://localhost:5000/api/v1';

const rawApiUrl = process.env.NEXT_PUBLIC_API_URL?.trim();
export const API_BASE_URL = (rawApiUrl || DEFAULT_API_URL).replace(/\/+$/, '');

const parsedTimeout = Number(process.env.NEXT_PUBLIC_API_TIMEOUT_MS);
export const API_TIMEOUT_MS =
  Number.isFinite(parsedTimeout) && parsedTimeout > 0 ? parsedTimeout : 15_000;

/**
 * Same-origin Next.js Route Handler base path used by Admin authenticated
 * requests (`/api/admin/...`) so cookies are stored as first-party on the
 * Frontend domain and never blocked by iPhone Safari ITP.
 */
export const ADMIN_PROXY_BASE_URL = '/api';

/**
 * Extended timeout for Admin proxied requests to tolerate Render backend cold
 * starts while keeping normal responses fast.
 */
export const ADMIN_API_TIMEOUT_MS = Math.max(API_TIMEOUT_MS, 45_000);

/**
 * Same-origin Next.js Route Handler base path used by public patient-facing
 * requests so mobile browsers and QR scanner WebViews never depend on direct
 * cross-site connections or third-party cookies to the Render backend.
 */
export const PUBLIC_PROXY_BASE_URL = '/api';

/**
 * Extended timeout for public patient requests to tolerate backend cold starts
 * on hosted PaaS tiers while keeping normal responses fast.
 */
export const PUBLIC_API_TIMEOUT_MS = Math.max(API_TIMEOUT_MS, 45_000);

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
