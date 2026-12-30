import { NextResponse } from 'next/server';
import { DEFAULT_API_URL, PUBLIC_API_TIMEOUT_MS } from '@/constants/api';
import { DEFAULT_LANGUAGE, isSupportedLanguage, type SupportedLanguage } from '@/constants/languages';

export const PUBLIC_QR_TOKEN_PATTERN = /^[A-Za-z0-9_-]{8,128}$/;

const NO_STORE_HEADERS: Readonly<Record<string, string>> = {
  'Cache-Control': 'no-store, no-cache, must-revalidate',
};

/**
 * Resolves the upstream Express API base URL on the Next.js server.
 * Reuses the existing `NEXT_PUBLIC_API_URL` environment variable (or optional
 * server-only `INTERNAL_API_URL`) so no deployment variable changes are required.
 */
export function resolveUpstreamApiBaseUrl(
  env: Record<string, string | undefined> = process.env
): string {
  const candidate = env.INTERNAL_API_URL?.trim() || env.NEXT_PUBLIC_API_URL?.trim();
  return (candidate || DEFAULT_API_URL).replace(/\/+$/, '');
}

export function normalizePublicQrToken(rawToken: string): string | null {
  const trimmed = rawToken.trim();
  if (!PUBLIC_QR_TOKEN_PATTERN.test(trimmed)) {
    return null;
  }
  return trimmed;
}

export function normalizePublicLangParam(rawLang: string | null): SupportedLanguage | null {
  if (rawLang === null || rawLang.trim().length === 0) {
    return DEFAULT_LANGUAGE;
  }
  const normalized = rawLang.trim().toLowerCase();
  return isSupportedLanguage(normalized) ? normalized : null;
}

export function buildUpstreamPublicUrl(
  path: string,
  queryParams?: Record<string, string | undefined>,
  env?: Record<string, string | undefined>
): string {
  const baseUrl = resolveUpstreamApiBaseUrl(env);
  const cleanPath = `/${path.replace(/^\/+/, '')}`;
  const url = new URL(`${baseUrl}${cleanPath}`);

  if (queryParams) {
    for (const [key, value] of Object.entries(queryParams)) {
      if (value !== undefined && value.length > 0) {
        url.searchParams.set(key, value);
      }
    }
  }

  return url.toString();
}

function createJsonResponse(body: unknown, status: number): NextResponse {
  return NextResponse.json(body, {
    status,
    headers: NO_STORE_HEADERS,
  });
}

function isAbortError(error: unknown): boolean {
  return (
    (error instanceof DOMException && error.name === 'AbortError') ||
    (error instanceof Error && error.name === 'AbortError')
  );
}

interface ProxyRequestOptions {
  method: 'GET' | 'POST';
  path: string;
  queryParams?: Record<string, string | undefined>;
  body?: unknown;
  signal?: AbortSignal;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
  env?: Record<string, string | undefined>;
}

/**
 * Forwards an unauthenticated public patient API request server-to-server from
 * Next.js to the Express backend. Never forwards cookies or Authorization headers.
 */
export async function proxyPublicBackendRequest({
  method,
  path,
  queryParams,
  body,
  signal,
  timeoutMs = PUBLIC_API_TIMEOUT_MS,
  fetchImpl = fetch,
  env,
}: ProxyRequestOptions): Promise<NextResponse> {
  const upstreamUrl = buildUpstreamPublicUrl(path, queryParams, env);
  const controller = new AbortController();
  let timedOut = false;

  const onParentAbort = () => {
    controller.abort();
  };

  if (signal) {
    if (signal.aborted) {
      controller.abort();
    } else {
      signal.addEventListener('abort', onParentAbort, { once: true });
    }
  }

  const timeoutHandle = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    const headers: Record<string, string> = {
      Accept: 'application/json',
    };

    const init: RequestInit = {
      method,
      headers,
      cache: 'no-store',
      signal: controller.signal,
    };

    if (method === 'POST') {
      headers['Content-Type'] = 'application/json';
      init.body = JSON.stringify(body ?? {});
    }

    const upstreamResponse = await fetchImpl(upstreamUrl, init);
    const contentType = upstreamResponse.headers.get('content-type') ?? '';
    const isJson = contentType.toLowerCase().includes('application/json');

    if (isJson) {
      try {
        const parsed: unknown = await upstreamResponse.json();
        return createJsonResponse(parsed, upstreamResponse.status);
      } catch {
        // Fall through to sanitized unavailable response if JSON body was truncated
      }
    }

    const safeStatus =
      upstreamResponse.status >= 400 && upstreamResponse.status < 600
        ? upstreamResponse.status
        : 502;

    return createJsonResponse(
      {
        success: false,
        message: 'The service is temporarily unavailable. Please try again shortly.',
      },
      safeStatus
    );
  } catch (error) {
    if (timedOut) {
      return createJsonResponse(
        {
          success: false,
          message: 'The request took too long to respond. Please try again.',
        },
        504
      );
    }

    if (isAbortError(error) && signal?.aborted) {
      return createJsonResponse(
        {
          success: false,
          message: 'The request was canceled.',
        },
        499
      );
    }

    return createJsonResponse(
      {
        success: false,
        message: 'Unable to reach the medication service right now. Please try again shortly.',
      },
      502
    );
  } finally {
    clearTimeout(timeoutHandle);
    if (signal) {
      signal.removeEventListener('abort', onParentAbort);
    }
  }
}

export function createInvalidQrTokenResponse(): NextResponse {
  return createJsonResponse(
    {
      success: false,
      message: 'Invalid QR token format',
    },
    400
  );
}

export function createInvalidLanguageResponse(): NextResponse {
  return createJsonResponse(
    {
      success: false,
      message: 'Unsupported language parameter',
    },
    400
  );
}
