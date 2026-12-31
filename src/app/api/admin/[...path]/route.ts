import type { NextRequest } from 'next/server';
import { proxyAdminBackendRequest } from '@/lib/admin-proxy';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

interface RouteParams {
  params: Promise<{ path: string[] }>;
}

async function handleAdminProxy(request: NextRequest, { params }: RouteParams) {
  const { path } = await params;
  return proxyAdminBackendRequest({
    request,
    pathSegments: path,
  });
}

export async function GET(request: NextRequest, context: RouteParams) {
  return handleAdminProxy(request, context);
}

export async function POST(request: NextRequest, context: RouteParams) {
  return handleAdminProxy(request, context);
}

export async function PUT(request: NextRequest, context: RouteParams) {
  return handleAdminProxy(request, context);
}

export async function PATCH(request: NextRequest, context: RouteParams) {
  return handleAdminProxy(request, context);
}

export async function DELETE(request: NextRequest, context: RouteParams) {
  return handleAdminProxy(request, context);
}
