import type { NextRequest } from 'next/server';
import { API_PREFIXES } from '@/constants/api';
import {
  createInvalidLanguageResponse,
  createInvalidQrTokenResponse,
  normalizePublicLangParam,
  normalizePublicQrToken,
  proxyPublicBackendRequest,
} from '@/lib/public-proxy';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

interface RouteParams {
  params: Promise<{ qrToken: string }>;
}

export async function GET(request: NextRequest, { params }: RouteParams) {
  const { qrToken } = await params;
  const normalizedToken = normalizePublicQrToken(qrToken);
  if (!normalizedToken) {
    return createInvalidQrTokenResponse();
  }

  const normalizedLang = normalizePublicLangParam(
    request.nextUrl.searchParams.get('lang')
  );
  if (!normalizedLang) {
    return createInvalidLanguageResponse();
  }

  return proxyPublicBackendRequest({
    method: 'GET',
    path: `${API_PREFIXES.PUBLIC_MEDICINES}/${encodeURIComponent(normalizedToken)}`,
    queryParams: { lang: normalizedLang },
    signal: request.signal,
  });
}
