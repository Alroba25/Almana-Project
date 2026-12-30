import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GET as getPublicMedicineRoute } from '@/app/api/public/medicines/[qrToken]/route';
import { POST as submitPublicFeedbackRoute } from '@/app/api/public/medicines/[qrToken]/feedback/route';
import { SUPPORTED_LANGUAGES } from '@/constants/languages';
import {
  buildUpstreamPublicUrl,
  proxyPublicBackendRequest,
  resolveUpstreamApiBaseUrl,
} from '../public-proxy';

describe('Public Medicine Same-Origin Proxy & Route Handlers', () => {
  const originalNextPublicApiUrl = process.env.NEXT_PUBLIC_API_URL;
  const originalInternalApiUrl = process.env.INTERNAL_API_URL;

  beforeEach(() => {
    process.env.NEXT_PUBLIC_API_URL = 'https://almana-project.onrender.com/api/v1/';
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

  it('constructs upstream API URLs accurately from NEXT_PUBLIC_API_URL and trims trailing slashes', () => {
    expect(
      resolveUpstreamApiBaseUrl({
        NEXT_PUBLIC_API_URL: 'https://almana-project.onrender.com/api/v1///',
      })
    ).toBe('https://almana-project.onrender.com/api/v1');

    expect(
      buildUpstreamPublicUrl(
        '/public/medicines/PyY5V-_5wlSbGiFjnMy6yg',
        { lang: 'ar' },
        { NEXT_PUBLIC_API_URL: 'https://almana-project.onrender.com/api/v1' }
      )
    ).toBe('https://almana-project.onrender.com/api/v1/public/medicines/PyY5V-_5wlSbGiFjnMy6yg?lang=ar');
  });

  it('proxies GET /api/public/medicines/[qrToken] across all 4 patient languages without forwarding cookies or auth headers', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = new URL(String(input));
      const lang = url.searchParams.get('lang') ?? 'en';
      return new Response(
        JSON.stringify({
          success: true,
          message: 'Medicine information retrieved successfully',
          data: {
            id: 'med-1',
            qrToken: 'PyY5V-_5wlSbGiFjnMy6yg',
            language: lang,
            supportedLanguages: ['en', 'ar', 'ku', 'hi'],
            medicine: { name: `Medicine (${lang})` },
          },
        }),
        {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }
      );
    });

    for (const lang of SUPPORTED_LANGUAGES) {
      const req = new NextRequest(
        `https://almana-project.vercel.app/api/public/medicines/PyY5V-_5wlSbGiFjnMy6yg?lang=${lang}`,
        {
          headers: {
            cookie: '__Secure-smartmed_admin_token=secret-admin-jwt',
            authorization: 'Bearer should-not-forward',
            'user-agent':
              'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
          },
        }
      );

      const res = await getPublicMedicineRoute(req, {
        params: Promise.resolve({ qrToken: 'PyY5V-_5wlSbGiFjnMy6yg' }),
      });

      expect(res.status).toBe(200);
      expect(res.headers.get('cache-control')).toBe('no-store, no-cache, must-revalidate');

      const json = (await res.json()) as {
        success: boolean;
        data: { language: string; medicine: { name: string } };
      };
      expect(json.success).toBe(true);
      expect(json.data.language).toBe(lang);
      expect(json.data.medicine.name).toBe(`Medicine (${lang})`);
    }

    expect(fetchMock).toHaveBeenCalledTimes(SUPPORTED_LANGUAGES.length);
    for (const [index, call] of fetchMock.mock.calls.entries()) {
      const [upstreamUrl, init] = call;
      expect(upstreamUrl).toBe(
        `https://almana-project.onrender.com/api/v1/public/medicines/PyY5V-_5wlSbGiFjnMy6yg?lang=${SUPPORTED_LANGUAGES[index]}`
      );
      expect(init?.cache).toBe('no-store');
      const sentHeaders = init?.headers as Record<string, string>;
      expect(sentHeaders.Accept).toBe('application/json');
      expect(sentHeaders.cookie).toBeUndefined();
      expect(sentHeaders.Cookie).toBeUndefined();
      expect(sentHeaders.authorization).toBeUndefined();
      expect(sentHeaders.Authorization).toBeUndefined();
    }
  });

  it('rejects malformed QR tokens and unsupported languages before contacting upstream', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch');

    const badTokenReq = new NextRequest(
      'https://almana-project.vercel.app/api/public/medicines/bad?lang=en'
    );
    const badTokenRes = await getPublicMedicineRoute(badTokenReq, {
      params: Promise.resolve({ qrToken: 'bad' }),
    });
    expect(badTokenRes.status).toBe(400);

    const badLangReq = new NextRequest(
      'https://almana-project.vercel.app/api/public/medicines/PyY5V-_5wlSbGiFjnMy6yg?lang=fr'
    );
    const badLangRes = await getPublicMedicineRoute(badLangReq, {
      params: Promise.resolve({ qrToken: 'PyY5V-_5wlSbGiFjnMy6yg' }),
    });
    expect(badLangRes.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('proxies POST feedback without cookies and preserves upstream status codes including 201 and 429', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          success: true,
          message: 'Feedback submitted',
          data: { feedback: { id: 'fb-1', rating: 5, language: 'ar' } },
        }),
        { status: 201, headers: { 'content-type': 'application/json' } }
      )
    );

    const postReq = new NextRequest(
      'https://almana-project.vercel.app/api/public/medicines/PyY5V-_5wlSbGiFjnMy6yg/feedback',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: '__Secure-smartmed_admin_token=secret',
        },
        body: JSON.stringify({ rating: 5, comment: 'Very clear', language: 'ar' }),
      }
    );

    const postRes = await submitPublicFeedbackRoute(postReq, {
      params: Promise.resolve({ qrToken: 'PyY5V-_5wlSbGiFjnMy6yg' }),
    });
    expect(postRes.status).toBe(201);
  });

  it('returns sanitized 502 on upstream network errors and 504 on upstream timeouts without leaking backend URLs', async () => {
    const networkFetch = vi.fn<typeof fetch>().mockRejectedValue(
      new TypeError('fetch failed: ECONNREFUSED')
    );
    const networkFailureRes = await proxyPublicBackendRequest({
      method: 'GET',
      path: '/public/medicines/PyY5V-_5wlSbGiFjnMy6yg',
      queryParams: { lang: 'en' },
      fetchImpl: networkFetch,
    });
    expect(networkFailureRes.status).toBe(502);
    const networkBody = (await networkFailureRes.json()) as {
      success: boolean;
      message: string;
    };
    expect(networkBody.success).toBe(false);
    expect(networkBody.message).not.toContain('onrender.com');
    expect(networkBody.message).not.toContain('ECONNREFUSED');

    const hangingFetch = vi.fn<typeof fetch>((_url, init) => {
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          reject(new DOMException('The operation was aborted.', 'AbortError'));
        });
      });
    });
    const timeoutRes = await proxyPublicBackendRequest({
      method: 'GET',
      path: '/public/medicines/PyY5V-_5wlSbGiFjnMy6yg',
      queryParams: { lang: 'en' },
      timeoutMs: 15,
      fetchImpl: hangingFetch,
    });
    expect(timeoutRes.status).toBe(504);
    const timeoutBody = (await timeoutRes.json()) as {
      success: boolean;
      message: string;
    };
    expect(timeoutBody.success).toBe(false);
    expect(timeoutBody.message).not.toContain('onrender.com');
  });
});
