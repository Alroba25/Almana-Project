import { NextResponse, type NextRequest } from 'next/server';
import { resolveUpstreamApiBaseUrl } from './public-proxy';

export const ALLOWED_ADMIN_COOKIE_NAMES: ReadonlySet<string> = new Set([
  '__Secure-smartmed_admin_token',
  'smartmed_admin_token',
]);

export const ADMIN_COOKIE_PROXY_PATH = '/api/admin';
export const ADMIN_PROXY_TIMEOUT_MS = 55_000;
export const MAX_ADMIN_PROXY_BODY_BYTES = 6 * 1024 * 1024; // 6 MiB (5 MB image + multipart overhead)

const ALLOWED_ADMIN_SUBGROUPS: ReadonlySet<string> = new Set([
  'auth',
  'medicines',
  'analytics',
  'feedback',
]);

const ALLOWED_HTTP_METHODS: ReadonlySet<string> = new Set([
  'GET',
  'POST',
  'PUT',
  'PATCH',
  'DELETE',
]);

const STATE_CHANGING_METHODS: ReadonlySet<string> = new Set([
  'POST',
  'PUT',
  'PATCH',
  'DELETE',
]);

const MAX_PATH_SEGMENTS = 6;
const SAFE_SEGMENT_PATTERN = /^[A-Za-z0-9._-]+$/;

const ADMIN_NO_STORE_HEADERS: Readonly<Record<string, string>> = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, private',
  Pragma: 'no-cache',
  Vary: 'Cookie',
};

function createAdminErrorResponse(
  message: string,
  status: number,
  code?: string
): NextResponse {
  return NextResponse.json(
    {
      success: false,
      message,
      errors: code ? [{ code, message }] : [],
    },
    {
      status,
      headers: ADMIN_NO_STORE_HEADERS,
    }
  );
}

function isAbortError(error: unknown): boolean {
  return (
    (error instanceof DOMException && error.name === 'AbortError') ||
    (error instanceof Error && error.name === 'AbortError')
  );
}

function parseOrigin(rawValue: string | null): string | null {
  if (!rawValue || rawValue.trim().length === 0) {
    return null;
  }
  try {
    return new URL(rawValue.trim()).origin;
  } catch {
    return 'INVALID_ORIGIN';
  }
}

/**
 * Resolves the canonical origin of the incoming Next.js request, accounting for
 * reverse-proxy headers (`x-forwarded-proto`, `x-forwarded-host`) on Vercel.
 */
export function resolveRequestOrigin(request: NextRequest): string {
  const forwardedHost = request.headers
    .get('x-forwarded-host')
    ?.split(',')[0]
    ?.trim();
  const forwardedProto = request.headers
    .get('x-forwarded-proto')
    ?.split(',')[0]
    ?.trim()
    ?.toLowerCase();
  const host = forwardedHost || request.headers.get('host')?.trim();

  if (host) {
    const protocol =
      forwardedProto === 'http' || forwardedProto === 'https'
        ? forwardedProto
        : request.nextUrl.protocol.replace(/:$/, '') || 'https';
    try {
      return new URL(`${protocol}://${host}`).origin;
    } catch {
      // Fall back to NextRequest URL origin
    }
  }

  return request.nextUrl.origin;
}

/**
 * Validates and normalizes catch-all `/api/admin/[...path]` segments.
 * Prevents path traversal, unknown admin prefixes, and open-proxy abuse.
 */
export function normalizeAdminPathSegments(rawSegments: readonly string[]): string[] | null {
  if (rawSegments.length === 0 || rawSegments.length > MAX_PATH_SEGMENTS) {
    return null;
  }

  const normalized: string[] = [];
  for (const raw of rawSegments) {
    let decoded: string;
    try {
      decoded = decodeURIComponent(raw);
    } catch {
      return null;
    }

    const segment = decoded.trim();
    if (
      segment.length === 0 ||
      segment === '.' ||
      segment === '..' ||
      segment.includes('..') ||
      segment.includes('/') ||
      segment.includes('\\') ||
      !SAFE_SEGMENT_PATTERN.test(segment)
    ) {
      return null;
    }

    normalized.push(segment);
  }

  const subgroup = normalized[0];
  if (!subgroup || !ALLOWED_ADMIN_SUBGROUPS.has(subgroup)) {
    return null;
  }

  return normalized;
}

/**
 * Builds the upstream Express `/api/v1/admin/...` URL while enforcing that the
 * resolved URL stays strictly on the configured backend origin.
 */
export function buildUpstreamAdminUrl(
  segments: readonly string[],
  searchParams?: URLSearchParams,
  env?: Record<string, string | undefined>
): string {
  const baseUrl = resolveUpstreamApiBaseUrl(env);
  const baseOrigin = new URL(baseUrl).origin;
  const encodedPath = segments.map((segment) => encodeURIComponent(segment)).join('/');
  const url = new URL(`${baseUrl}/admin/${encodedPath}`);

  if (url.origin !== baseOrigin) {
    throw new Error('Upstream URL origin mismatch');
  }

  if (searchParams) {
    searchParams.forEach((value, key) => {
      url.searchParams.append(key, value);
    });
  }

  return url.toString();
}

/**
 * Filters the incoming browser `Cookie` header so ONLY allowlisted Admin
 * authentication cookies are forwarded to the Express backend.
 */
export function extractForwardableAdminCookieHeader(
  rawCookieHeader: string | null
): string | null {
  if (!rawCookieHeader || rawCookieHeader.trim().length === 0) {
    return null;
  }

  const forwardedPairs: string[] = [];
  const seenNames = new Set<string>();

  for (const rawPart of rawCookieHeader.split(';')) {
    const part = rawPart.trim();
    if (part.length === 0) continue;

    const eqIndex = part.indexOf('=');
    if (eqIndex <= 0) continue;

    const name = part.slice(0, eqIndex).trim();
    const value = part.slice(eqIndex + 1).trim();

    if (
      ALLOWED_ADMIN_COOKIE_NAMES.has(name) &&
      value.length > 0 &&
      !seenNames.has(name)
    ) {
      seenNames.add(name);
      forwardedPairs.push(`${name}=${value}`);
    }
  }

  return forwardedPairs.length > 0 ? forwardedPairs.join('; ') : null;
}

/**
 * Extracts individual `Set-Cookie` headers from a Fetch `Headers` instance
 * without breaking `Expires=Thu, 01 Jan 1970 00:00:00 GMT` commas.
 */
export function getSetCookieHeaders(headers: Headers): string[] {
  const headersWithGetSetCookie = headers as Headers & {
    getSetCookie?: () => string[];
  };
  if (typeof headersWithGetSetCookie.getSetCookie === 'function') {
    return headersWithGetSetCookie.getSetCookie();
  }

  const combined = headers.get('set-cookie');
  if (!combined) {
    return [];
  }

  // Fallback split: only split on commas followed by a `<cookie-name>=` token,
  // avoiding commas inside HTTP-date `Expires=Thu, 01 Jan 1970 ...` attributes.
  return combined.split(/,(?=\s*[^;,=\s]+=[^;,]*)/g).map((entry) => entry.trim());
}

/**
 * Rewrites a backend `Set-Cookie` header for same-origin first-party storage
 * on the Next.js frontend domain:
 * - Restricts forwarding to allowlisted Admin session cookie names.
 * - Strips any `Domain` attribute (enforces strict host-only cookie).
 * - Rewrites `Path` (e.g. `/api/v1/admin`) to `/api/admin` for both login and logout.
 * - Upgrades `SameSite=None` (or omitted) to `SameSite=Lax` while preserving `SameSite=Strict`.
 * - Always preserves/enforces `HttpOnly` and preserves/enforces `Secure` on HTTPS or `__Secure-` cookies.
 * - Preserves `Max-Age` and `Expires` verbatim.
 */
export function rewriteAdminSetCookieHeader(
  rawSetCookie: string,
  options: { isHttpsRequest: boolean }
): string | null {
  const parts = rawSetCookie
    .split(';')
    .map((part) => part.trim())
    .filter((part) => part.length > 0);

  const nameValue = parts[0];
  if (!nameValue) {
    return null;
  }

  const eqIndex = nameValue.indexOf('=');
  if (eqIndex <= 0) {
    return null;
  }

  const cookieName = nameValue.slice(0, eqIndex).trim();
  const cookieValue = nameValue.slice(eqIndex + 1);

  if (!ALLOWED_ADMIN_COOKIE_NAMES.has(cookieName)) {
    return null;
  }

  const preservedAttributes: string[] = [];
  let hasSecure = false;
  let sameSite: 'Strict' | 'Lax' = 'Lax';

  for (const attr of parts.slice(1)) {
    const attrEqIndex = attr.indexOf('=');
    const attrName = (
      attrEqIndex === -1 ? attr : attr.slice(0, attrEqIndex)
    )
      .trim()
      .toLowerCase();
    const attrValue =
      attrEqIndex === -1 ? '' : attr.slice(attrEqIndex + 1).trim();

    switch (attrName) {
      case 'domain':
      case 'path':
      case 'httponly':
      case 'partitioned':
        // Rewritten or stripped intentionally below
        break;
      case 'secure':
        hasSecure = true;
        break;
      case 'samesite':
        if (attrValue.toLowerCase() === 'strict') {
          sameSite = 'Strict';
        } else {
          // Upgrade SameSite=None (cross-site legacy) or Lax to first-party Lax
          sameSite = 'Lax';
        }
        break;
      case 'max-age':
      case 'expires':
        if (attrValue.length > 0) {
          preservedAttributes.push(attr);
        }
        break;
      default:
        break;
    }
  }

  const mustBeSecure =
    hasSecure ||
    options.isHttpsRequest ||
    cookieName.startsWith('__Secure-') ||
    cookieName.startsWith('__Host-');

  const rewrittenParts: string[] = [
    `${cookieName}=${cookieValue}`,
    ...preservedAttributes,
    `Path=${ADMIN_COOKIE_PROXY_PATH}`,
    'HttpOnly',
  ];

  if (mustBeSecure) {
    rewrittenParts.push('Secure');
  }

  rewrittenParts.push(`SameSite=${sameSite}`);

  return rewrittenParts.join('; ');
}

interface CsrfCheckResult {
  readonly ok: boolean;
  readonly forwardOrigin: string | null;
  readonly errorResponse?: NextResponse;
}

/**
 * Verifies same-origin CSRF headers on state-changing Admin proxy requests
 * (`POST`, `PUT`, `PATCH`, `DELETE`) before contacting the Express backend.
 */
export function verifyAdminProxyCsrf(request: NextRequest): CsrfCheckResult {
  const expectedOrigin = resolveRequestOrigin(request);

  if (!STATE_CHANGING_METHODS.has(request.method.toUpperCase())) {
    return { ok: true, forwardOrigin: null };
  }

  const secFetchSite = request.headers.get('sec-fetch-site')?.trim().toLowerCase();
  if (secFetchSite === 'cross-site') {
    return {
      ok: false,
      forwardOrigin: null,
      errorResponse: createAdminErrorResponse(
        'Cross-site state-changing request blocked',
        403,
        'CSRF_CROSS_SITE_BLOCKED'
      ),
    };
  }

  const rawOrigin = request.headers.get('origin');
  if (rawOrigin !== null) {
    const parsedOrigin = parseOrigin(rawOrigin);
    if (!parsedOrigin || parsedOrigin !== expectedOrigin) {
      return {
        ok: false,
        forwardOrigin: null,
        errorResponse: createAdminErrorResponse(
          'Request origin is not permitted',
          403,
          'CSRF_ORIGIN_MISMATCH'
        ),
      };
    }
    return { ok: true, forwardOrigin: parsedOrigin };
  }

  const rawReferer = request.headers.get('referer');
  if (rawReferer !== null) {
    const parsedRefererOrigin = parseOrigin(rawReferer);
    if (!parsedRefererOrigin || parsedRefererOrigin !== expectedOrigin) {
      return {
        ok: false,
        forwardOrigin: null,
        errorResponse: createAdminErrorResponse(
          'Request referer is not permitted',
          403,
          'CSRF_REFERER_MISMATCH'
        ),
      };
    }
    return { ok: true, forwardOrigin: parsedRefererOrigin };
  }

  return { ok: true, forwardOrigin: null };
}

export interface ProxyAdminRequestOptions {
  readonly request: NextRequest;
  readonly pathSegments: readonly string[];
  readonly timeoutMs?: number;
  readonly fetchImpl?: typeof fetch;
  readonly env?: Record<string, string | undefined>;
}

/**
 * Securely proxies Admin authentication and protected API requests from the
 * same-origin Next.js domain (`/api/admin/...`) to the Express backend
 * (`/api/v1/admin/...`), rewriting `Set-Cookie` for first-party persistence on
 * iPhone Safari and all modern browsers.
 */
export async function proxyAdminBackendRequest({
  request,
  pathSegments,
  timeoutMs = ADMIN_PROXY_TIMEOUT_MS,
  fetchImpl = fetch,
  env,
}: ProxyAdminRequestOptions): Promise<NextResponse> {
  const method = request.method.toUpperCase();
  if (!ALLOWED_HTTP_METHODS.has(method)) {
    return createAdminErrorResponse('Method not allowed', 405, 'METHOD_NOT_ALLOWED');
  }

  const normalizedSegments = normalizeAdminPathSegments(pathSegments);
  if (!normalizedSegments) {
    return createAdminErrorResponse('Admin route not found', 404, 'ROUTE_NOT_FOUND');
  }

  const csrfCheck = verifyAdminProxyCsrf(request);
  if (!csrfCheck.ok && csrfCheck.errorResponse) {
    return csrfCheck.errorResponse;
  }

  let upstreamUrl: string;
  try {
    upstreamUrl = buildUpstreamAdminUrl(
      normalizedSegments,
      request.nextUrl.searchParams,
      env
    );
  } catch {
    return createAdminErrorResponse('Admin route not found', 404, 'ROUTE_NOT_FOUND');
  }

  // Enforce payload size limit before reading into memory
  const declaredLength = Number(request.headers.get('content-length'));
  if (Number.isFinite(declaredLength) && declaredLength > MAX_ADMIN_PROXY_BODY_BYTES) {
    return createAdminErrorResponse(
      'Request payload exceeds maximum allowed size',
      413,
      'PAYLOAD_TOO_LARGE'
    );
  }

  let bodyBytes: ArrayBuffer | undefined;
  if (method !== 'GET' && method !== 'HEAD') {
    try {
      const buffer = await request.arrayBuffer();
      if (buffer.byteLength > MAX_ADMIN_PROXY_BODY_BYTES) {
        return createAdminErrorResponse(
          'Request payload exceeds maximum allowed size',
          413,
          'PAYLOAD_TOO_LARGE'
        );
      }
      if (buffer.byteLength > 0) {
        bodyBytes = buffer;
      }
    } catch {
      return createAdminErrorResponse(
        'Invalid request body',
        400,
        'INVALID_REQUEST_BODY'
      );
    }
  }

  const upstreamHeaders: Record<string, string> = {
    Accept: 'application/json',
  };

  if (bodyBytes) {
    const incomingContentType = request.headers.get('content-type');
    if (incomingContentType) {
      upstreamHeaders['Content-Type'] = incomingContentType;
    }
  }

  const forwardedCookie = extractForwardableAdminCookieHeader(
    request.headers.get('cookie')
  );
  if (forwardedCookie) {
    upstreamHeaders.Cookie = forwardedCookie;
  }

  if (csrfCheck.forwardOrigin) {
    upstreamHeaders.Origin = csrfCheck.forwardOrigin;
  }

  const requestId = request.headers.get('x-request-id');
  if (requestId && requestId.trim().length > 0 && requestId.length <= 128) {
    upstreamHeaders['X-Request-Id'] = requestId.trim();
  }

  const controller = new AbortController();
  let timedOut = false;

  const onParentAbort = () => {
    controller.abort();
  };

  if (request.signal) {
    if (request.signal.aborted) {
      controller.abort();
    } else {
      request.signal.addEventListener('abort', onParentAbort, { once: true });
    }
  }

  const timeoutHandle = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const requestOrigin = resolveRequestOrigin(request);
  const isHttpsRequest = requestOrigin.startsWith('https://');

  try {
    const upstreamResponse = await fetchImpl(upstreamUrl, {
      method,
      headers: upstreamHeaders,
      body: bodyBytes,
      cache: 'no-store',
      redirect: 'manual',
      signal: controller.signal,
    });

    const responseHeaders = new Headers(ADMIN_NO_STORE_HEADERS);

    const upstreamRequestId = upstreamResponse.headers.get('x-request-id');
    if (upstreamRequestId) {
      responseHeaders.set('X-Request-Id', upstreamRequestId);
    }

    const retryAfter = upstreamResponse.headers.get('retry-after');
    if (retryAfter) {
      responseHeaders.set('Retry-After', retryAfter);
    }

    const rateLimitHeader = upstreamResponse.headers.get('ratelimit');
    if (rateLimitHeader) {
      responseHeaders.set('RateLimit', rateLimitHeader);
    }

    const rawSetCookies = getSetCookieHeaders(upstreamResponse.headers);
    for (const rawSetCookie of rawSetCookies) {
      const rewritten = rewriteAdminSetCookieHeader(rawSetCookie, {
        isHttpsRequest,
      });
      if (rewritten) {
        responseHeaders.append('Set-Cookie', rewritten);
      }
    }

    if (upstreamResponse.status === 204) {
      return new NextResponse(null, {
        status: 204,
        headers: responseHeaders,
      });
    }

    const contentType = upstreamResponse.headers.get('content-type') ?? '';
    if (contentType.toLowerCase().includes('application/json')) {
      try {
        const parsed: unknown = await upstreamResponse.json();
        return NextResponse.json(parsed, {
          status: upstreamResponse.status,
          headers: responseHeaders,
        });
      } catch {
        // Fall through to sanitized unavailable response if JSON body was truncated
      }
    }

    const safeStatus =
      upstreamResponse.status >= 400 && upstreamResponse.status < 600
        ? upstreamResponse.status
        : 502;

    return NextResponse.json(
      {
        success: false,
        message: 'The service is temporarily unavailable. Please try again shortly.',
        errors: [],
      },
      {
        status: safeStatus,
        headers: responseHeaders,
      }
    );
  } catch (error) {
    if (timedOut) {
      return createAdminErrorResponse(
        'The request took too long to respond. Please try again.',
        504,
        'UPSTREAM_TIMEOUT'
      );
    }

    if (isAbortError(error) && request.signal?.aborted) {
      return createAdminErrorResponse(
        'The request was canceled.',
        499,
        'REQUEST_CANCELED'
      );
    }

    return createAdminErrorResponse(
      'Unable to reach the admin service right now. Please try again shortly.',
      502,
      'UPSTREAM_UNAVAILABLE'
    );
  } finally {
    clearTimeout(timeoutHandle);
    if (request.signal) {
      request.signal.removeEventListener('abort', onParentAbort);
    }
  }
}
