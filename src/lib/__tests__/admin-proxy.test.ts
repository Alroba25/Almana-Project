import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DELETE as deleteAdminRoute,
  GET as getAdminRoute,
  PATCH as patchAdminRoute,
  POST as postAdminRoute,
} from '@/app/api/admin/[...path]/route';
import {
  ADMIN_COOKIE_PROXY_PATH,
  MAX_ADMIN_PROXY_BODY_BYTES,
  buildUpstreamAdminUrl,
  extractForwardableAdminCookieHeader,
  normalizeAdminPathSegments,
  proxyAdminBackendRequest,
  rewriteAdminSetCookieHeader,
} from '../admin-proxy';

const FRONTEND_ORIGIN = 'https://almana-project.vercel.app';
const BACKEND_API_URL = 'https://almana-project.onrender.com/api/v1';
const IPHONE_SAFARI_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1';

function createUpstreamResponse(
  body: unknown,
  init: { status?: number; setCookies?: string[]; headers?: Record<string, string> } = {}
): Response {
  const headers = new Headers({
    'content-type': 'application/json',
    ...(init.headers ?? {}),
  });

  const setCookies = init.setCookies ?? [];
  for (const cookie of setCookies) {
    headers.append('set-cookie', cookie);
  }

  return new Response(JSON.stringify(body), {
    status: init.status ?? 200,
    headers,
  });
}

describe('Admin Same-Origin Proxy & Cookie Rewriting (iPhone Safari Compatibility)', () => {
  const originalNextPublicApiUrl = process.env.NEXT_PUBLIC_API_URL;
  const originalInternalApiUrl = process.env.INTERNAL_API_URL;

  beforeEach(() => {
    process.env.NEXT_PUBLIC_API_URL = `${BACKEND_API_URL}/`;
    delete process.env.INTERNAL_API_URL;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    if (originalNextPublicApiUrl === undefined) {
      delete process.env.NEXT_PUBLIC_API_URL;
    } else {
      process.env.NEXT_PUBLIC_API_URL = originalNextPublicApiUrl;
    }
    if (originalInternalApiUrl === undefined) {
      delete process.env.INTERNAL_API_URL;
    } else {
      process.env.INTERNAL_API_URL = originalInternalApiUrl;
    }
  });

  it('rewrites Set-Cookie headers for first-party host-only storage with Path=/api/admin and SameSite=Lax', () => {
    const rewrittenLogin = rewriteAdminSetCookieHeader(
      '__Secure-smartmed_admin_token=jwt.payload.sig; Max-Age=86400; Domain=almana-project.onrender.com; Path=/api/v1/admin; Expires=Fri, 01 Jan 2027 05:00:00 GMT; HttpOnly; Secure; SameSite=None; Partitioned',
      { isHttpsRequest: true }
    );

    expect(rewrittenLogin).toBe(
      `__Secure-smartmed_admin_token=jwt.payload.sig; Max-Age=86400; Expires=Fri, 01 Jan 2027 05:00:00 GMT; Path=${ADMIN_COOKIE_PROXY_PATH}; HttpOnly; Secure; SameSite=Lax`
    );
    expect(rewrittenLogin).not.toContain('Domain=');
    expect(rewrittenLogin).not.toContain('SameSite=None');
    expect(rewrittenLogin).not.toContain('Partitioned');

    // Preserves SameSite=Strict without downgrading
    const strictCookie = rewriteAdminSetCookieHeader(
      '__Secure-smartmed_admin_token=jwt.payload.sig; Path=/api/v1/admin; HttpOnly; Secure; SameSite=Strict',
      { isHttpsRequest: true }
    );
    expect(strictCookie).toContain('SameSite=Strict');
    expect(strictCookie).toContain('Path=/api/admin');

    // Preserves local HTTP dev cookie without Secure when backend issued non-Secure cookie over HTTP
    const localDevCookie = rewriteAdminSetCookieHeader(
      'smartmed_admin_token=local.jwt; Max-Age=3600; Path=/api/v1/admin; HttpOnly; SameSite=Lax',
      { isHttpsRequest: false }
    );
    expect(localDevCookie).toBe(
      'smartmed_admin_token=local.jwt; Max-Age=3600; Path=/api/admin; HttpOnly; SameSite=Lax'
    );

    // Rejects unknown non-admin cookies from upstream
    expect(
      rewriteAdminSetCookieHeader('tracking_id=abc123; Path=/; HttpOnly', {
        isHttpsRequest: true,
      })
    ).toBeNull();
  });

  it('forwards ONLY allowlisted admin cookies and strips unrelated frontend cookies', () => {
    const filtered = extractForwardableAdminCookieHeader(
      '_ga=GA1.2.999; theme=dark; __Secure-smartmed_admin_token=header.payload.sig; other=value'
    );
    expect(filtered).toBe('__Secure-smartmed_admin_token=header.payload.sig');

    expect(extractForwardableAdminCookieHeader('_ga=123; theme=light')).toBeNull();
    expect(extractForwardableAdminCookieHeader(null)).toBeNull();
  });

  it('supports full iPhone Safari flow: login -> Set-Cookie rewrite -> /me session persistence -> protected requests -> logout -> 401', async () => {
    const issuedJwt = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJhZG1pbi0xIiwidmVyIjowfQ.sig';
    let revoked = false;

    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = new URL(String(input));
      const headers = (init?.headers ?? {}) as Record<string, string>;
      const cookie = headers.Cookie ?? '';
      const hasValidSession =
        !revoked && cookie.includes(`__Secure-smartmed_admin_token=${issuedJwt}`);

      if (url.pathname === '/api/v1/admin/auth/login' && init?.method === 'POST') {
        expect(headers.Origin).toBe(FRONTEND_ORIGIN);
        return createUpstreamResponse(
          {
            success: true,
            message: 'Login successful',
            data: {
              admin: {
                id: 'admin-1',
                name: 'Mohamed ibrahem',
                email: 'moboray96@gmail.com',
                isActive: true,
              },
            },
          },
          {
            status: 200,
            setCookies: [
              `__Secure-smartmed_admin_token=${issuedJwt}; Max-Age=86400; Path=/api/v1/admin; Expires=Fri, 01 Jan 2027 05:00:00 GMT; HttpOnly; Secure; SameSite=None`,
            ],
            headers: { 'x-request-id': 'req-login-1' },
          }
        );
      }

      if (url.pathname === '/api/v1/admin/auth/me' && init?.method === 'GET') {
        if (!hasValidSession) {
          return createUpstreamResponse(
            { success: false, message: 'Authentication required', errors: [] },
            { status: 401 }
          );
        }
        return createUpstreamResponse({
          success: true,
          message: 'Admin profile retrieved successfully',
          data: {
            admin: {
              id: 'admin-1',
              name: 'Mohamed ibrahem',
              email: 'moboray96@gmail.com',
              isActive: true,
            },
          },
        });
      }

      if (url.pathname === '/api/v1/admin/medicines' && init?.method === 'GET') {
        if (!hasValidSession) {
          return createUpstreamResponse({ success: false, message: 'Unauthorized' }, { status: 401 });
        }
        expect(url.searchParams.get('search')).toBe('amox');
        return createUpstreamResponse({
          success: true,
          message: 'Medicines retrieved successfully',
          data: { count: 1, medicines: [{ id: 'med-1', name: 'Amoxicillin' }] },
        });
      }

      if (url.pathname === '/api/v1/admin/analytics' && init?.method === 'GET') {
        if (!hasValidSession) {
          return createUpstreamResponse({ success: false, message: 'Unauthorized' }, { status: 401 });
        }
        expect(url.searchParams.get('limit')).toBe('5');
        return createUpstreamResponse({
          success: true,
          data: { summary: { totalMedicines: 1, activeMedicines: 1, totalScans: 12 } },
        });
      }

      if (url.pathname === '/api/v1/admin/feedback/fb-1/status' && init?.method === 'PATCH') {
        if (!hasValidSession) {
          return createUpstreamResponse({ success: false, message: 'Unauthorized' }, { status: 401 });
        }
        const decodedBody = new TextDecoder().decode(init.body as ArrayBuffer);
        expect(JSON.parse(decodedBody)).toEqual({ status: 'reviewed' });
        return createUpstreamResponse({
          success: true,
          data: { feedback: { id: 'fb-1', status: 'reviewed' } },
        });
      }

      if (url.pathname === '/api/v1/admin/medicines/med-1/image' && init?.method === 'POST') {
        if (!hasValidSession) {
          return createUpstreamResponse({ success: false, message: 'Unauthorized' }, { status: 401 });
        }
        expect(headers['Content-Type']).toContain('multipart/form-data; boundary=');
        expect(init.body).toBeInstanceOf(ArrayBuffer);
        expect((init.body as ArrayBuffer).byteLength).toBeGreaterThan(0);
        return createUpstreamResponse({
          success: true,
          data: { medicine: { id: 'med-1', image: { url: 'https://res.cloudinary.com/demo/image.png' } } },
        });
      }

      if (url.pathname === '/api/v1/admin/medicines/med-1' && init?.method === 'DELETE') {
        if (!hasValidSession) {
          return createUpstreamResponse({ success: false, message: 'Unauthorized' }, { status: 401 });
        }
        return createUpstreamResponse({ success: true, data: { id: 'med-1' } });
      }

      if (url.pathname === '/api/v1/admin/auth/logout' && init?.method === 'POST') {
        if (hasValidSession) {
          revoked = true;
        }
        return createUpstreamResponse(
          { success: true, message: 'Logout successful', data: {} },
          {
            status: 200,
            setCookies: [
              '__Secure-smartmed_admin_token=; Path=/api/v1/admin; Expires=Thu, 01 Jan 1970 00:00:00 GMT; HttpOnly; Secure; SameSite=None',
            ],
          }
        );
      }

      throw new Error(`Unexpected upstream call: ${init?.method} ${url.toString()}`);
    });

    // 1. Login via same-origin proxy
    const loginReq = new NextRequest(`${FRONTEND_ORIGIN}/api/admin/auth/login`, {
      method: 'POST',
      headers: {
        origin: FRONTEND_ORIGIN,
        'sec-fetch-site': 'same-origin',
        'content-type': 'application/json',
        'user-agent': IPHONE_SAFARI_UA,
      },
      body: JSON.stringify({ email: 'moboray96@gmail.com', password: 'demo-password' }),
    });

    const loginRes = await postAdminRoute(loginReq, {
      params: Promise.resolve({ path: ['auth', 'login'] }),
    });

    expect(loginRes.status).toBe(200);
    expect(loginRes.headers.get('cache-control')).toBe(
      'no-store, no-cache, must-revalidate, private'
    );
    expect(loginRes.headers.get('pragma')).toBe('no-cache');
    expect(loginRes.headers.get('vary')).toBe('Cookie');
    expect(loginRes.headers.get('x-request-id')).toBe('req-login-1');

    const loginSetCookie = loginRes.headers.get('set-cookie');
    expect(loginSetCookie).toBeTruthy();
    expect(loginSetCookie).toContain(`__Secure-smartmed_admin_token=${issuedJwt}`);
    expect(loginSetCookie).toContain('Path=/api/admin');
    expect(loginSetCookie).toContain('HttpOnly');
    expect(loginSetCookie).toContain('Secure');
    expect(loginSetCookie).toContain('SameSite=Lax');
    expect(loginSetCookie).not.toContain('Domain=');
    expect(loginSetCookie).not.toContain('SameSite=None');

    const loginBody = (await loginRes.json()) as {
      success: boolean;
      data: { admin: { email: string } };
    };
    expect(loginBody.success).toBe(true);
    expect(loginBody.data.admin.email).toBe('moboray96@gmail.com');
    expect(JSON.stringify(loginBody)).not.toContain(issuedJwt);

    // Simulate iPhone Safari storing the first-party cookie and sending it back with unrelated cookies
    const browserCookiePair = loginSetCookie!.split(';')[0]!;
    const browserCookieHeader = `theme=light; ${browserCookiePair}; _vercel_jwt=unrelated`;

    // 2. Session check (/me) after redirect or page reload
    const meReq = new NextRequest(`${FRONTEND_ORIGIN}/api/admin/auth/me`, {
      method: 'GET',
      headers: {
        cookie: browserCookieHeader,
        'user-agent': IPHONE_SAFARI_UA,
      },
    });
    const meRes = await getAdminRoute(meReq, {
      params: Promise.resolve({ path: ['auth', 'me'] }),
    });
    expect(meRes.status).toBe(200);
    const meJson = (await meRes.json()) as { data: { admin: { id: string } } };
    expect(meJson.data.admin.id).toBe('admin-1');

    // Confirm unrelated cookies were NOT forwarded to Render
    const meUpstreamHeaders = fetchMock.mock.calls[1]?.[1]?.headers as Record<string, string>;
    expect(meUpstreamHeaders.Cookie).toBe(browserCookiePair);
    expect(meUpstreamHeaders.Cookie).not.toContain('_vercel_jwt');
    expect(meUpstreamHeaders.Cookie).not.toContain('theme=');

    // 3. Protected GET medicines with query params
    const medsRes = await getAdminRoute(
      new NextRequest(`${FRONTEND_ORIGIN}/api/admin/medicines?search=amox`, {
        method: 'GET',
        headers: { cookie: browserCookieHeader },
      }),
      { params: Promise.resolve({ path: ['medicines'] }) }
    );
    expect(medsRes.status).toBe(200);

    // 4. Protected GET analytics with query params
    const analyticsRes = await getAdminRoute(
      new NextRequest(`${FRONTEND_ORIGIN}/api/admin/analytics?limit=5`, {
        method: 'GET',
        headers: { cookie: browserCookieHeader },
      }),
      { params: Promise.resolve({ path: ['analytics'] }) }
    );
    expect(analyticsRes.status).toBe(200);

    // 5. Protected PATCH feedback status
    const patchRes = await patchAdminRoute(
      new NextRequest(`${FRONTEND_ORIGIN}/api/admin/feedback/fb-1/status`, {
        method: 'PATCH',
        headers: {
          origin: FRONTEND_ORIGIN,
          cookie: browserCookieHeader,
          'content-type': 'application/json',
        },
        body: JSON.stringify({ status: 'reviewed' }),
      }),
      { params: Promise.resolve({ path: ['feedback', 'fb-1', 'status'] }) }
    );
    expect(patchRes.status).toBe(200);

    // 6. Protected multipart image upload
    const boundary = '----SmartMedTestBoundary';
    const multipartPayload = `--${boundary}\r\nContent-Disposition: form-data; name="image"; filename="pill.png"\r\nContent-Type: image/png\r\n\r\nFAKEPNGDATA\r\n--${boundary}--\r\n`;
    const uploadRes = await postAdminRoute(
      new NextRequest(`${FRONTEND_ORIGIN}/api/admin/medicines/med-1/image`, {
        method: 'POST',
        headers: {
          origin: FRONTEND_ORIGIN,
          cookie: browserCookieHeader,
          'content-type': `multipart/form-data; boundary=${boundary}`,
        },
        body: multipartPayload,
      }),
      { params: Promise.resolve({ path: ['medicines', 'med-1', 'image'] }) }
    );
    expect(uploadRes.status).toBe(200);

    // 7. Protected DELETE medicine
    const deleteRes = await deleteAdminRoute(
      new NextRequest(`${FRONTEND_ORIGIN}/api/admin/medicines/med-1`, {
        method: 'DELETE',
        headers: {
          origin: FRONTEND_ORIGIN,
          cookie: browserCookieHeader,
        },
      }),
      { params: Promise.resolve({ path: ['medicines', 'med-1'] }) }
    );
    expect(deleteRes.status).toBe(200);

    // 8. Logout clears first-party cookie with matching Path=/api/admin and revokes upstream session
    const logoutRes = await postAdminRoute(
      new NextRequest(`${FRONTEND_ORIGIN}/api/admin/auth/logout`, {
        method: 'POST',
        headers: {
          origin: FRONTEND_ORIGIN,
          cookie: browserCookieHeader,
        },
      }),
      { params: Promise.resolve({ path: ['auth', 'logout'] }) }
    );
    expect(logoutRes.status).toBe(200);
    const logoutSetCookie = logoutRes.headers.get('set-cookie');
    expect(logoutSetCookie).toContain('__Secure-smartmed_admin_token=;');
    expect(logoutSetCookie).toContain('Expires=Thu, 01 Jan 1970 00:00:00 GMT');
    expect(logoutSetCookie).toContain('Path=/api/admin');
    expect(logoutSetCookie).toContain('HttpOnly');
    expect(logoutSetCookie).toContain('Secure');
    expect(logoutSetCookie).toContain('SameSite=Lax');

    // 9. Subsequent /me with old cookie is rejected immediately (server-side revocation verified)
    const meAfterLogoutRes = await getAdminRoute(
      new NextRequest(`${FRONTEND_ORIGIN}/api/admin/auth/me`, {
        method: 'GET',
        headers: { cookie: browserCookieHeader },
      }),
      { params: Promise.resolve({ path: ['auth', 'me'] }) }
    );
    expect(meAfterLogoutRes.status).toBe(401);
  });

  it('blocks cross-site CSRF requests and invalid/traversal admin paths before contacting Render', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch');

    // Disallowed Origin -> 403
    const badOriginRes = await postAdminRoute(
      new NextRequest(`${FRONTEND_ORIGIN}/api/admin/auth/logout`, {
        method: 'POST',
        headers: { origin: 'https://evil.example.com' },
      }),
      { params: Promise.resolve({ path: ['auth', 'logout'] }) }
    );
    expect(badOriginRes.status).toBe(403);

    // Disallowed Referer -> 403
    const badRefererRes = await postAdminRoute(
      new NextRequest(`${FRONTEND_ORIGIN}/api/admin/medicines`, {
        method: 'POST',
        headers: { referer: 'https://attacker.example.com/phish' },
        body: JSON.stringify({ name: 'Bad' }),
      }),
      { params: Promise.resolve({ path: ['medicines'] }) }
    );
    expect(badRefererRes.status).toBe(403);

    // Cross-site Sec-Fetch-Site -> 403
    const crossSiteRes = await postAdminRoute(
      new NextRequest(`${FRONTEND_ORIGIN}/api/admin/auth/logout`, {
        method: 'POST',
        headers: { 'sec-fetch-site': 'cross-site' },
      }),
      { params: Promise.resolve({ path: ['auth', 'logout'] }) }
    );
    expect(crossSiteRes.status).toBe(403);

    // Path traversal & non-allowlisted admin paths -> 404
    expect(normalizeAdminPathSegments(['..', 'public', 'medicines'])).toBeNull();
    expect(normalizeAdminPathSegments(['auth', '%2e%2e', 'health'])).toBeNull();
    expect(normalizeAdminPathSegments(['unknown-group'])).toBeNull();
    expect(
      buildUpstreamAdminUrl(['auth', 'me'], undefined, {
        NEXT_PUBLIC_API_URL: BACKEND_API_URL,
      })
    ).toBe(`${BACKEND_API_URL}/admin/auth/me`);

    const traversalRes = await getAdminRoute(
      new NextRequest(`${FRONTEND_ORIGIN}/api/admin/unknown`),
      { params: Promise.resolve({ path: ['unknown'] }) }
    );
    expect(traversalRes.status).toBe(404);

    // Oversized Content-Length -> 413
    const oversizedRes = await postAdminRoute(
      new NextRequest(`${FRONTEND_ORIGIN}/api/admin/medicines`, {
        method: 'POST',
        headers: {
          origin: FRONTEND_ORIGIN,
          'content-length': String(MAX_ADMIN_PROXY_BODY_BYTES + 1),
        },
      }),
      { params: Promise.resolve({ path: ['medicines'] }) }
    );
    expect(oversizedRes.status).toBe(413);

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('sanitizes upstream network failures and timeouts without leaking Render URLs', async () => {
    const req = new NextRequest(`${FRONTEND_ORIGIN}/api/admin/auth/me`, {
      method: 'GET',
    });

    const networkRes = await proxyAdminBackendRequest({
      request: req,
      pathSegments: ['auth', 'me'],
      fetchImpl: vi.fn<typeof fetch>().mockRejectedValue(new TypeError('fetch failed')),
    });
    expect(networkRes.status).toBe(502);
    const networkJson = (await networkRes.json()) as { message: string };
    expect(networkJson.message).not.toContain('onrender.com');

    const timeoutRes = await proxyAdminBackendRequest({
      request: req,
      pathSegments: ['auth', 'me'],
      timeoutMs: 15,
      fetchImpl: vi.fn<typeof fetch>((_url, init) => {
        return new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            reject(new DOMException('Aborted', 'AbortError'));
          });
        });
      }),
    });
    expect(timeoutRes.status).toBe(504);
    const timeoutJson = (await timeoutRes.json()) as { message: string };
    expect(timeoutJson.message).not.toContain('onrender.com');
  });
});
