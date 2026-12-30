const request = require('supertest');
const { createApp } = require('../src/app');
const { ADMIN_AUTH_COOKIE_NAME } = require('../src/config/cookies');
const { getEnv, parseEnv } = require('../src/config/env');
const { DEFAULT_GEMINI_MODEL } = require('../src/services/translation/gemini.provider');
const { hashPassword } = require('../src/utils/password');
const { createInMemoryDeps } = require('./helpers/in-memory-models');

const ADMIN_EMAIL = 'admin@smartmedqr.example';
const ADMIN_PASSWORD = 'StrongAdmin#Password2026!';
const TEST_GEMINI_KEY = 'AIzaSy-test-secret-key-never-expose-99999';

function createGeminiEnv(overrides = {}) {
  const base = getEnv();
  return parseEnv({
    NODE_ENV: 'test',
    PORT: String(base.PORT),
    API_PREFIX: base.API_PREFIX,
    CLIENT_URL: base.CLIENT_URL,
    MONGODB_URI: base.MONGODB_URI,
    JWT_ACCESS_SECRET: base.JWT_ACCESS_SECRET,
    LOG_LEVEL: 'silent',
    TRANSLATION_PROVIDER: 'gemini',
    GEMINI_API_KEY: TEST_GEMINI_KEY,
    ...overrides,
  });
}

function makeGeminiSuccessResponse(jsonPayload) {
  return {
    ok: true,
    status: 200,
    async json() {
      return {
        candidates: [
          {
            content: {
              role: 'model',
              parts: [
                {
                  text:
                    typeof jsonPayload === 'string'
                      ? jsonPayload
                      : JSON.stringify(jsonPayload),
                },
              ],
            },
          },
        ],
      };
    },
  };
}

async function createAuthedGeminiApp({
  configOverrides = {},
  fetchImpl,
  translationTimeoutMs,
  translationMaxRetries,
  translationRetryBaseDelayMs,
  translationFallbackModels,
} = {}) {
  const config = createGeminiEnv(configOverrides);
  const deps = {
    ...createInMemoryDeps(),
    fetchImpl,
    translationTimeoutMs,
    translationMaxRetries,
    translationRetryBaseDelayMs,
    translationFallbackModels,
  };
  const passwordHash = await hashPassword(ADMIN_PASSWORD);
  deps.AdminModel.seed({
    name: 'Hospital Admin',
    email: ADMIN_EMAIL,
    passwordHash,
    isActive: true,
  });

  const app = createApp({ config, deps, authRateLimits: { loginMax: 30 } });
  const loginRes = await request(app)
    .post('/api/v1/admin/auth/login')
    .send({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD });

  const setCookies = loginRes.headers['set-cookie'] || [];
  const rawCookie = (Array.isArray(setCookies) ? setCookies : [setCookies]).find(
    (c) => c.startsWith(`${ADMIN_AUTH_COOKIE_NAME}=`),
  );
  const cookieHeader = rawCookie.split(';')[0];

  return { app, config, cookieHeader };
}

describe('Google Gemini Translation Provider', () => {
  it('defaults TRANSLATION_PROVIDER to gemini and GEMINI_MODEL to gemini-3.5-flash-lite and returns 503 when GEMINI_API_KEY is missing', async () => {
    const config = createGeminiEnv({
      TRANSLATION_PROVIDER: '',
      GEMINI_API_KEY: '',
      GEMINI_MODEL: '',
    });

    expect(config.TRANSLATION_PROVIDER).toBe('gemini');
    expect(config.GEMINI_MODEL).toBe('gemini-3.5-flash-lite');
    expect(DEFAULT_GEMINI_MODEL).toBe('gemini-3.5-flash-lite');

    const { app, cookieHeader } = await createAuthedGeminiApp({
      configOverrides: { GEMINI_API_KEY: '' },
    });

    const res = await request(app)
      .post('/api/v1/admin/medicines/translate')
      .set('Cookie', cookieHeader)
      .send({
        sourceLanguage: 'en',
        targetLanguages: ['ar'],
        sourceContent: { name: 'Amoxicillin 500mg' },
      });

    expect(res.status).toBe(503);
    expect(res.body.success).toBe(false);
    expect(res.body.errors[0]?.code).toBe('TRANSLATION_NOT_CONFIGURED');
  });

  it('translates medicine content into Arabic, Kurdish, and Hindi via Gemini with needs_review status and preserves dosages', async () => {
    const mockFetch = vi.fn(async (url, init) => {
      expect(url).toBe(
        'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent',
      );
      expect(url).not.toContain(TEST_GEMINI_KEY);
      expect(init.headers['x-goog-api-key']).toBe(TEST_GEMINI_KEY);

      const reqBody = JSON.parse(init.body);
      expect(reqBody.systemInstruction.parts[0].text).toContain('STRICT CLINICAL SAFETY RULES');
      expect(reqBody.generationConfig.responseMimeType).toBe('application/json');

      const promptText = reqBody.contents[0].parts[0].text;

      if (promptText.includes('to Arabic.')) {
        return makeGeminiSuccessResponse({
          name: 'أموكسيسيلين ٥٠٠ ملغ',
          description: 'مضاد حيوي واسع الطيف.',
          indications: 'لعلاج الالتهابات البكتيرية.',
          warnings: 'لا يُستخدم عند وجود حساسية للبنسلين.',
          sideEffects: 'غثيان خفيف أو طفح جلدي.',
          usageInstructions: 'تناول كبسولة ١ كل ٨ ساعات لمدة ٧ أيام.',
        });
      }

      if (promptText.includes('to Central Kurdish')) {
        return makeGeminiSuccessResponse({
          name: 'ئەمۆکسیسیلین 500mg',
          description: 'دژەبەکتریای فراوان.',
          indications: 'بۆ چارەسەری هەوکردنی بەکتریایی.',
          warnings: 'بەکاری مەهێنە ئەگەر هەستیاریت بە پێنیسیلین هەیە.',
          sideEffects: 'دڵتێکەڵهاتن یان پەڵەی پێست.',
          usageInstructions: '1 کەپسول بخۆ هەر 8 کاتژمێر جارێک بۆ 7 ڕۆژ.',
        });
      }

      if (promptText.includes('Hindi')) {
        return makeGeminiSuccessResponse({
          name: 'एमोक्सिसिलिन ५०० मिलीग्राम',
          description: 'ब्रॉड-स्पेक्ट्रम एंटीबायोटिक।',
          indications: 'बैक्टीरियल संक्रमण के उपचार के लिए।',
          warnings: 'पेनिसिलिन से एलर्जी होने पर उपयोग न करें।',
          sideEffects: 'हल्की मतली या त्वचा पर चकत्ते।',
          usageInstructions: '७ दिनों तक हर ८ घंटे में १ कैप्सूल लें।',
        });
      }

      throw new Error('Unexpected target language');
    });

    const { app, cookieHeader } = await createAuthedGeminiApp({
      fetchImpl: mockFetch,
    });

    const res = await request(app)
      .post('/api/v1/admin/medicines/translate')
      .set('Cookie', cookieHeader)
      .send({
        sourceLanguage: 'en',
        targetLanguages: ['ar', 'ku', 'hi'],
        sourceContent: {
          name: 'Amoxicillin 500mg',
          genericName: 'Amoxicillin Trihydrate',
          description: 'Broad-spectrum antibiotic.',
          indications: 'Used to treat bacterial infections.',
          warnings: 'Do not use if allergic to penicillin.',
          sideEffects: 'Mild nausea or skin rash.',
          usageInstructions: 'Take 1 capsule every 8 hours for 7 days.',
        },
      });

    expect(res.status).toBe(200);
    expect(mockFetch).toHaveBeenCalledTimes(3);
    expect(res.body.data.provider).toBe('gemini');
    expect(res.body.data.sourceLanguage).toBe('en');

    // Arabic
    expect(res.body.data.statuses.ar).toBe('needs_review');
    expect(res.body.data.translations.ar.name).toBe('أموكسيسيلين ٥٠٠ ملغ');
    expect(res.body.data.warnings.ar.numericDiscrepancy).toBe(false);

    // Kurdish
    expect(res.body.data.statuses.ku).toBe('needs_review');
    expect(res.body.data.translations.ku.name).toBe('ئەمۆکسیسیلین 500mg');
    expect(res.body.data.warnings.ku.numericDiscrepancy).toBe(false);

    // Hindi
    expect(res.body.data.statuses.hi).toBe('needs_review');
    expect(res.body.data.translations.hi.name).toBe('एमोक्सिसिलिन ५०० मिलीग्राम');
    expect(res.body.data.warnings.hi.numericDiscrepancy).toBe(false);

    expect(res.body.data.errors).toEqual({});
    expect(JSON.stringify(res.body)).not.toContain(TEST_GEMINI_KEY);
  });

  it('handles invalid Gemini API key safely without exposing key material', async () => {
    const mockFetch = vi.fn(async () => ({
      ok: false,
      status: 400,
      async json() {
        return {
          error: {
            code: 400,
            message: `API key not valid. Received ${TEST_GEMINI_KEY}`,
            status: 'INVALID_ARGUMENT',
            details: [{ reason: 'API_KEY_INVALID' }],
          },
        };
      },
    }));

    const { app, cookieHeader } = await createAuthedGeminiApp({
      fetchImpl: mockFetch,
    });

    const res = await request(app)
      .post('/api/v1/admin/medicines/translate')
      .set('Cookie', cookieHeader)
      .send({
        sourceLanguage: 'en',
        targetLanguages: ['ar'],
        sourceContent: { name: 'Paracetamol 500mg' },
      });

    expect(res.status).toBe(503);
    expect(res.body.success).toBe(false);
    expect(res.body.errors[0]?.code).toBe('TRANSLATION_CREDENTIALS_INVALID');
    expect(res.body.data.statuses.ar).toBe('failed');
    expect(res.body.data.translations.ar).toBeUndefined();
    expect(res.body.data.errors.ar).toBe(
      'Translation provider credentials are invalid',
    );
    expect(JSON.stringify(res.body)).not.toContain(TEST_GEMINI_KEY);
  });

  it('handles rate limits (429) with partial success and per-language failure isolation', async () => {
    const mockFetch = vi.fn(async (_url, init) => {
      const promptText = JSON.parse(init.body).contents[0].parts[0].text;
      if (promptText.includes('Arabic')) {
        return makeGeminiSuccessResponse({
          name: 'إيبوبروفين 400 ملغ',
        });
      }
      return {
        ok: false,
        status: 429,
        async json() {
          return {
            error: { code: 429, message: 'Resource exhausted', status: 'RESOURCE_EXHAUSTED' },
          };
        },
      };
    });

    const { app, cookieHeader } = await createAuthedGeminiApp({
      fetchImpl: mockFetch,
    });

    const res = await request(app)
      .post('/api/v1/admin/medicines/translate')
      .set('Cookie', cookieHeader)
      .send({
        sourceLanguage: 'en',
        targetLanguages: ['ar', 'hi'],
        sourceContent: { name: 'Ibuprofen 400mg' },
      });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.partial).toBe(true);
    expect(res.body.data.statuses.ar).toBe('needs_review');
    expect(res.body.data.translations.ar.name).toBe('إيبوبروفين 400 ملغ');
    expect(res.body.data.statuses.hi).toBe('failed');
    expect(res.body.data.errors.hi).toBe(
      'Translation service is temporarily rate limited. Please try again shortly.',
    );
  });

  it('returns non-2xx failure response when all requested translations return malformed responses', async () => {
    const mockFetch = vi.fn(async (_url, init) => {
      const promptText = JSON.parse(init.body).contents[0].parts[0].text;
      if (promptText.includes('Arabic')) {
        return makeGeminiSuccessResponse('not valid json {');
      }
      return {
        ok: true,
        status: 200,
        async json() {
          return { candidates: [] };
        },
      };
    });

    const { app, cookieHeader } = await createAuthedGeminiApp({
      fetchImpl: mockFetch,
    });

    const res = await request(app)
      .post('/api/v1/admin/medicines/translate')
      .set('Cookie', cookieHeader)
      .send({
        sourceLanguage: 'en',
        targetLanguages: ['ar', 'ku'],
        sourceContent: { name: 'Metformin 500mg' },
      });

    expect(res.status).toBe(502);
    expect(res.body.success).toBe(false);
    expect(res.body.data.translations).toEqual({});
    expect(res.body.data.statuses.ar).toBe('failed');
    expect(res.body.data.errors.ar).toBe(
      'Translation provider returned a malformed response',
    );
    expect(res.body.data.statuses.ku).toBe('failed');
    expect(res.body.data.errors.ku).toBe(
      'Translation provider returned a malformed response',
    );
  });

  it('returns 504 failure response when all requested translations time out', async () => {
    const mockFetch = vi.fn(async () => {
      const timeoutErr = new Error('The operation was aborted due to timeout');
      timeoutErr.name = 'TimeoutError';
      throw timeoutErr;
    });

    const { app, cookieHeader } = await createAuthedGeminiApp({
      fetchImpl: mockFetch,
      translationTimeoutMs: 50,
    });

    const res = await request(app)
      .post('/api/v1/admin/medicines/translate')
      .set('Cookie', cookieHeader)
      .send({
        sourceLanguage: 'en',
        targetLanguages: ['ar'],
        sourceContent: { name: 'Omeprazole 20mg' },
      });

    expect(res.status).toBe(504);
    expect(res.body.success).toBe(false);
    expect(res.body.errors[0]?.code).toBe('TRANSLATION_TIMEOUT');
    expect(res.body.data.statuses.ar).toBe('failed');
    expect(res.body.data.errors.ar).toBe(
      'Translation request timed out. Please try again.',
    );
  });

  it('ignores Gemini thought parts, tolerates null optional fields, and retries transient 503 UNAVAILABLE spikes', async () => {
    let attempts = 0;
    const mockFetch = vi.fn(async () => {
      attempts += 1;
      if (attempts === 1) {
        return {
          ok: false,
          status: 503,
          async json() {
            return {
              error: {
                code: 503,
                message: 'This model is currently experiencing high demand.',
                status: 'UNAVAILABLE',
              },
            };
          },
        };
      }
      return {
        ok: true,
        status: 200,
        async json() {
          return {
            candidates: [
              {
                content: {
                  role: 'model',
                  parts: [
                    { thought: true, text: 'Internal reasoning about clinical translation...' },
                    {
                      text: JSON.stringify({
                        name: 'أموكسيسيلين 500 ملغ',
                        description: null,
                        usageInstructions: 'تناول كبسولة واحدة كل 8 ساعات.',
                      }),
                    },
                  ],
                },
              },
            ],
          };
        },
      };
    });

    const { app, cookieHeader } = await createAuthedGeminiApp({
      fetchImpl: mockFetch,
      translationMaxRetries: 1,
      translationRetryBaseDelayMs: 0,
    });

    const res = await request(app)
      .post('/api/v1/admin/medicines/translate')
      .set('Cookie', cookieHeader)
      .send({
        sourceLanguage: 'en',
        targetLanguages: ['ar'],
        sourceContent: {
          name: 'Amoxicillin 500mg',
          usageInstructions: 'Take 1 capsule every 8 hours.',
        },
      });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.partial).toBe(false);
    expect(attempts).toBe(2);
    expect(res.body.data.statuses.ar).toBe('needs_review');
    expect(res.body.data.translations.ar.name).toBe('أموكسيسيلين 500 ملغ');
    expect(res.body.data.translations.ar.usageInstructions).toBe(
      'تناول كبسولة واحدة كل 8 ساعات.',
    );
  });

  it('returns 503 TRANSLATION_UNAVAILABLE when all targets fail with upstream 503 UNAVAILABLE', async () => {
    const mockFetch = vi.fn(async () => ({
      ok: false,
      status: 503,
      async json() {
        return {
          error: {
            code: 503,
            message: 'This model is currently experiencing high demand.',
            status: 'UNAVAILABLE',
          },
        };
      },
    }));

    const { app, cookieHeader } = await createAuthedGeminiApp({
      fetchImpl: mockFetch,
      translationMaxRetries: 0,
    });

    const res = await request(app)
      .post('/api/v1/admin/medicines/translate')
      .set('Cookie', cookieHeader)
      .send({
        sourceLanguage: 'ar',
        targetLanguages: ['en', 'ku'],
        sourceContent: { name: 'باراسيتامول 500 ملغ' },
      });

    expect(res.status).toBe(503);
    expect(res.body.success).toBe(false);
    expect(res.body.errors[0]?.code).toBe('TRANSLATION_UNAVAILABLE');
    expect(res.body.data.translations).toEqual({});
    expect(res.body.data.statuses).toEqual({ en: 'failed', ku: 'failed' });
  });

  it('flags numeric dosage discrepancies returned by Gemini while keeping status as needs_review', async () => {
    const mockFetch = vi.fn(async () =>
      makeGeminiSuccessResponse({
        name: 'باراسيتامول 250 ملغ',
        usageInstructions: 'تناول قرصين كل 12 ساعة.',
      }),
    );

    const { app, cookieHeader } = await createAuthedGeminiApp({
      fetchImpl: mockFetch,
    });

    const res = await request(app)
      .post('/api/v1/admin/medicines/translate')
      .set('Cookie', cookieHeader)
      .send({
        sourceLanguage: 'en',
        targetLanguages: ['ar'],
        sourceContent: {
          name: 'Paracetamol 500mg',
          usageInstructions: 'Take 1 tablet every 6 hours.',
        },
      });

    expect(res.status).toBe(200);
    expect(res.body.data.statuses.ar).toBe('needs_review');
    expect(res.body.data.warnings.ar.numericDiscrepancy).toBe(true);
  });

  it('falls back to secondary Gemini translation model when primary returns 503 UNAVAILABLE', async () => {
    const calledUrls = [];
    const mockFetch = vi.fn(async (url) => {
      calledUrls.push(url);
      if (url.includes('gemini-3.5-flash-lite')) {
        return {
          ok: false,
          status: 503,
          async json() {
            return { error: { code: 503, status: 'UNAVAILABLE', message: 'High demand' } };
          },
        };
      }
      return makeGeminiSuccessResponse({
        name: 'Kerella Hair Lotion',
        usageInstructions: 'Apply twice daily.',
      });
    });

    const { app, cookieHeader } = await createAuthedGeminiApp({
      fetchImpl: mockFetch,
      translationMaxRetries: 0,
      translationFallbackModels: ['gemini-flash-lite-latest'],
    });

    const res = await request(app)
      .post('/api/v1/admin/medicines/translate')
      .set('Cookie', cookieHeader)
      .send({
        sourceLanguage: 'ar',
        targetLanguages: ['en'],
        sourceContent: {
          name: 'كيريللا للشعر',
          usageInstructions: 'يوضع مرتين يومياً.',
        },
      });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(calledUrls.some((u) => u.includes('gemini-3.5-flash-lite'))).toBe(true);
    expect(calledUrls.some((u) => u.includes('gemini-flash-lite-latest'))).toBe(true);
    expect(res.body.data.translations.en.name).toBe('Kerella Hair Lotion');
  });

  it('rejects untranslated Arabic echo when translating to Hindi and falls back to secondary model', async () => {
    const calledUrls = [];
    const mockFetch = vi.fn(async (url) => {
      calledUrls.push(url);
      if (url.includes('gemini-3.5-flash-lite')) {
        // Simulate gemini-3.5-flash-lite echoing Arabic instead of Hindi Devanagari
        return makeGeminiSuccessResponse({
          name: 'كيريللا للشعر Kerella',
          description: 'محلول موضعي في عبوة قطارة بحجم 30 مل يحتوي على 0.64 مجم.',
          usageInstructions: 'يوضع المحلول على فروة الرأس مرتين يومياً.',
        });
      }
      return makeGeminiSuccessResponse({
        name: 'किरीला हेयर लोशन Kerella',
        description: '30 मिली ड्रॉपर बोतल में एक सामयिक घोल जिसमें 0.64 मिलीग्राम होता है।',
        usageInstructions: 'दिन में दो बार सिर की त्वचा पर लगाएं।',
      });
    });

    const { app, cookieHeader } = await createAuthedGeminiApp({
      fetchImpl: mockFetch,
      translationMaxRetries: 0,
      translationFallbackModels: ['gemini-flash-lite-latest'],
    });

    const res = await request(app)
      .post('/api/v1/admin/medicines/translate')
      .set('Cookie', cookieHeader)
      .send({
        sourceLanguage: 'ar',
        targetLanguages: ['hi'],
        sourceContent: {
          name: 'كيريللا للشعر Kerella',
          description: 'محلول موضعي في عبوة قطارة بحجم 30 مل يحتوي على 0.64 مجم.',
          usageInstructions: 'يوضع المحلول على فروة الرأس مرتين يومياً.',
        },
      });

    expect(res.status).toBe(200);
    expect(calledUrls.some((u) => u.includes('gemini-3.5-flash-lite'))).toBe(true);
    expect(calledUrls.some((u) => u.includes('gemini-flash-lite-latest'))).toBe(true);
    expect(res.body.data.translations.hi.description).toMatch(/[\u0900-\u097F]/);
  });
});
