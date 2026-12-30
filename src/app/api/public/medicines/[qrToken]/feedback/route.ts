import { NextResponse, type NextRequest } from 'next/server';
import { API_PREFIXES } from '@/constants/api';
import {
  createInvalidQrTokenResponse,
  normalizePublicQrToken,
  proxyPublicBackendRequest,
} from '@/lib/public-proxy';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

interface RouteParams {
  params: Promise<{ qrToken: string }>;
}

export async function POST(request: NextRequest, { params }: RouteParams) {
  const { qrToken } = await params;
  const normalizedToken = normalizePublicQrToken(qrToken);
  if (!normalizedToken) {
    return createInvalidQrTokenResponse();
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      {
        success: false,
        message: 'Invalid request body',
      },
      {
        status: 400,
        headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' },
      }
    );
  }

  return proxyPublicBackendRequest({
    method: 'POST',
    path: `${API_PREFIXES.PUBLIC_MEDICINES}/${encodeURIComponent(normalizedToken)}/feedback`,
    body,
    signal: request.signal,
  });
}
