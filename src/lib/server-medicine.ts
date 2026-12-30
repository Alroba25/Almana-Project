import { cache } from 'react';
import { API_PREFIXES } from '@/constants/api';
import {
  DEFAULT_LANGUAGE,
  isSupportedLanguage,
  type SupportedLanguage,
} from '@/constants/languages';
import type { ApiSuccessResponse } from '@/types/api';
import type { PublicMedicineResponseData } from '@/types/medicine';
import { buildUpstreamPublicUrl, normalizePublicQrToken } from './public-proxy';

/**
 * Bounded timeout for server-side medicine metadata / SSR hydration fetches.
 * Keeps initial HTML and social crawler responses fast even if Render is cold-starting;
 * on timeout, the page gracefully falls back to branded metadata and client proxy loading.
 */
export const SERVER_MEDICINE_FETCH_TIMEOUT_MS = 8_000;
export const SERVER_MEDICINE_REVALIDATE_SECONDS = 60;

export type ServerPublicMedicineResult =
  | { readonly status: 'ok'; readonly data: PublicMedicineResponseData }
  | { readonly status: 'not_found'; readonly data: null }
  | { readonly status: 'unavailable'; readonly data: null };

interface FetchServerPublicMedicineOptions {
  readonly fetchImpl?: typeof fetch;
  readonly timeoutMs?: number;
  readonly env?: Record<string, string | undefined>;
}

/**
 * Server-side unauthenticated public medicine fetcher shared between
 * `generateMetadata()` and `PublicMedicinePage`.
 * Never reads or sends admin cookies, never throws to callers, and handles
 * Render cold starts gracefully with a bounded timeout.
 */
export async function fetchServerPublicMedicine(
  rawQrToken: string,
  rawLang?: string,
  options: FetchServerPublicMedicineOptions = {}
): Promise<ServerPublicMedicineResult> {
  const normalizedToken = normalizePublicQrToken(rawQrToken);
  if (!normalizedToken) {
    return { status: 'not_found', data: null };
  }

  const normalizedLang: SupportedLanguage = isSupportedLanguage(rawLang)
    ? rawLang
    : DEFAULT_LANGUAGE;

  const fetchImpl = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? SERVER_MEDICINE_FETCH_TIMEOUT_MS;
  const upstreamUrl = buildUpstreamPublicUrl(
    `${API_PREFIXES.PUBLIC_MEDICINES}/${encodeURIComponent(normalizedToken)}`,
    { lang: normalizedLang },
    options.env
  );

  const controller = new AbortController();
  const timeoutHandle = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetchImpl(upstreamUrl, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
      },
      next: { revalidate: SERVER_MEDICINE_REVALIDATE_SECONDS },
      signal: controller.signal,
    });

    if (response.status === 404 || response.status === 400) {
      return { status: 'not_found', data: null };
    }

    if (!response.ok) {
      return { status: 'unavailable', data: null };
    }

    const contentType = response.headers.get('content-type') ?? '';
    if (!contentType.toLowerCase().includes('application/json')) {
      return { status: 'unavailable', data: null };
    }

    const payload = (await response.json()) as Partial<
      ApiSuccessResponse<PublicMedicineResponseData>
    >;
    if (!payload?.success || !payload.data?.medicine) {
      return { status: 'unavailable', data: null };
    }

    return { status: 'ok', data: payload.data };
  } catch {
    return { status: 'unavailable', data: null };
  } finally {
    clearTimeout(timeoutHandle);
  }
}

/**
 * Request-memoized server getter so `generateMetadata()` and `PublicMedicinePage`
 * share a single upstream fetch per request with zero duplicate backend calls.
 */
export const getServerPublicMedicine = cache(
  async (qrToken: string, lang?: string): Promise<ServerPublicMedicineResult> => {
    return fetchServerPublicMedicine(qrToken, lang);
  }
);
