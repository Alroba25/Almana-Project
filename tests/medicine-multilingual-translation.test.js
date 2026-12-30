const mongoose = require('mongoose');
const request = require('supertest');
const { createApp } = require('../src/app');
const { ADMIN_AUTH_COOKIE_NAME } = require('../src/config/cookies');
const { Medicine, toAdminMedicine, toPublicMedicine } = require('../src/models/Medicine');
const { hashPassword } = require('../src/utils/password');
const { createInMemoryDeps } = require('./helpers/in-memory-models');

const ADMIN_EMAIL = 'admin@smartmedqr.example';
const ADMIN_PASSWORD = 'StrongAdmin#Password2026!';

async function createAuthedSession(extraDeps = {}) {
  const deps = { ...createInMemoryDeps(), ...extraDeps };
  const passwordHash = await hashPassword(ADMIN_PASSWORD);
  deps.AdminModel.seed({
    name: 'Hospital Admin',
    email: ADMIN_EMAIL,
    passwordHash,
    isActive: true,
  });

  const app = createApp({ deps, authRateLimits: { loginMax: 30 } });
  const loginRes = await request(app)
    .post('/api/v1/admin/auth/login')
    .send({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD });

  const setCookies = loginRes.headers['set-cookie'] || [];
  const rawCookie = (Array.isArray(setCookies) ? setCookies : [setCookies]).find(
    (c) => c.startsWith(`${ADMIN_AUTH_COOKIE_NAME}=`),
  );
  const cookieHeader = rawCookie.split(';')[0];

  return { app, deps, cookieHeader };
}

describe('Multilingual Medicine Workflow, Medical Review Status & Translation Endpoint', () => {
  it('validates Medicine Mongoose schema constraints for sourceLanguage, supportedLanguages, and translationStatus', async () => {
    const validDoc = new Medicine({
      name: 'Amoxicillin 500mg',
      genericName: 'Amoxicillin',
      sourceLanguage: 'ar',
      supportedLanguages: ['ar', 'en', 'ku'],
      translationStatus: {
        ar: 'approved',
        en: 'needs_review',
        ku: 'not_translated',
        hi: 'not_translated',
      },
      qrCode: {
        token: 'abc123456789',
        url: 'http://localhost:3000/medicine/abc123456789',
      },
    });
    await expect(validDoc.validate()).resolves.toBeUndefined();

    const missingSource = new Medicine({
      name: 'Invalid Med',
      genericName: 'Generic',
      sourceLanguage: 'ar',
      supportedLanguages: ['en', 'ku'],
      qrCode: {
        token: 'abc123456780',
        url: 'http://localhost:3000/medicine/abc123456780',
      },
    });
    await expect(missingSource.validate()).rejects.toThrow(/supportedLanguages/);

    const duplicateLangs = new Medicine({
      name: 'Invalid Dupes',
      genericName: 'Generic',
      sourceLanguage: 'en',
      supportedLanguages: ['en', 'ar', 'ar'],
      qrCode: {
        token: 'abc123456781',
        url: 'http://localhost:3000/medicine/abc123456781',
      },
    });
    await expect(duplicateLangs.validate()).rejects.toThrow(/supportedLanguages/);
  });

  it('creates medicine with sourceLanguage, supportedLanguages, and persisted translationStatus without auto-approving target translations', async () => {
    const { app, cookieHeader } = await createAuthedSession();

    const createRes = await request(app)
      .post('/api/v1/admin/medicines')
      .set('Cookie', cookieHeader)
      .send({
        name: 'Amoxicillin 500mg',
        genericName: 'Amoxicillin Trihydrate',
        description: 'Broad-spectrum antibiotic.',
        usageInstructions: 'Take 1 capsule every 8 hours for 7 days.',
        sourceLanguage: 'en',
        supportedLanguages: ['en', 'ar', 'ku'],
        translations: {
          en: {
            name: 'Amoxicillin 500mg',
            usageInstructions: 'Take 1 capsule every 8 hours for 7 days.',
          },
          ar: {
            name: 'أموكسيسيلين 500 ملغ',
            usageInstructions: 'تناول كبسولة واحدة كل 8 ساعات لمدة 7 أيام.',
          },
        },
        audioFiles: {
          en: 'https://cdn.smartmedqr.example/audio/amox-en.mp3',
          ar: 'https://cdn.smartmedqr.example/audio/amox-ar.mp3',
        },
      });

    expect(createRes.status).toBe(201);
    const med = createRes.body.data.medicine;
    expect(med.sourceLanguage).toBe('en');
    expect(med.supportedLanguages).toEqual(['en', 'ar', 'ku']);
    // Source language is approved; non-source translation MUST default to needs_review, never approved
    expect(med.translationStatus).toEqual({
      en: 'approved',
      ar: 'needs_review',
      ku: 'not_translated',
      hi: 'not_translated',
    });

    // Public view must ONLY expose approved supported languages (currently only 'en')
    const unapprovedArRes = await request(app).get(
      `/api/v1/public/medicines/${med.qrCode.token}?lang=ar`,
    );
    expect(unapprovedArRes.status).toBe(200);
    expect(unapprovedArRes.body.data.supportedLanguages).toEqual(['en']);
    expect(unapprovedArRes.body.data.language).toBe('en');
    expect(unapprovedArRes.body.data.medicine.name).toBe('Amoxicillin 500mg');
    expect(unapprovedArRes.body.data.availableAudioLanguages).toEqual(['en']);

    // Approve Arabic translation via PUT update
    const approveRes = await request(app)
      .put(`/api/v1/admin/medicines/${med.id}`)
      .set('Cookie', cookieHeader)
      .send({
        translationStatus: { ar: 'approved' },
      });
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.data.medicine.translationStatus.ar).toBe('approved');

    // Now public view exposes both 'en' and 'ar', still hides unapproved 'ku' and unsupported 'hi'
    const approvedArRes = await request(app).get(
      `/api/v1/public/medicines/${med.qrCode.token}?lang=ar`,
    );
    expect(approvedArRes.status).toBe(200);
    expect(approvedArRes.body.data.supportedLanguages).toEqual(['en', 'ar']);
    expect(approvedArRes.body.data.language).toBe('ar');
    expect(approvedArRes.body.data.medicine.name).toBe('أموكسيسيلين 500 ملغ');
    expect(approvedArRes.body.data.audioUrl).toBe(
      'https://cdn.smartmedqr.example/audio/amox-ar.mp3',
    );
    expect(approvedArRes.body.data.availableAudioLanguages).toEqual(['en', 'ar']);

    // Unsupported language 'hi' falls back safely to source language
    const unsupportedHiRes = await request(app).get(
      `/api/v1/public/medicines/${med.qrCode.token}?lang=hi`,
    );
    expect(unsupportedHiRes.status).toBe(200);
    expect(unsupportedHiRes.body.data.language).toBe('en');
    expect(unsupportedHiRes.body.data.supportedLanguages).toEqual(['en', 'ar']);
  });

  it('rejects invalid language codes, duplicate languages, invalid statuses, and missing sourceLanguage in supportedLanguages', async () => {
    const { app, cookieHeader } = await createAuthedSession();

    // Unsupported source language
    const badSource = await request(app)
      .post('/api/v1/admin/medicines')
      .set('Cookie', cookieHeader)
      .send({
        name: 'DemoCare',
        genericName: 'Generic',
        sourceLanguage: 'ku',
      });
    expect(badSource.status).toBe(400);

    // Unsupported language in supportedLanguages
    const badSupported = await request(app)
      .post('/api/v1/admin/medicines')
      .set('Cookie', cookieHeader)
      .send({
        name: 'DemoCare',
        genericName: 'Generic',
        sourceLanguage: 'en',
        supportedLanguages: ['en', 'fr'],
      });
    expect(badSupported.status).toBe(400);

    // Duplicate languages in supportedLanguages
    const duplicateSupported = await request(app)
      .post('/api/v1/admin/medicines')
      .set('Cookie', cookieHeader)
      .send({
        name: 'DemoCare',
        genericName: 'Generic',
        sourceLanguage: 'en',
        supportedLanguages: ['en', 'ar', 'ar'],
      });
    expect(duplicateSupported.status).toBe(400);

    // Source language missing from supportedLanguages
    const missingSource = await request(app)
      .post('/api/v1/admin/medicines')
      .set('Cookie', cookieHeader)
      .send({
        name: 'DemoCare',
        genericName: 'Generic',
        sourceLanguage: 'ar',
        supportedLanguages: ['en', 'ku'],
      });
    expect(missingSource.status).toBe(400);

    // Invalid translationStatus enum
    const badStatus = await request(app)
      .post('/api/v1/admin/medicines')
      .set('Cookie', cookieHeader)
      .send({
        name: 'DemoCare',
        genericName: 'Generic',
        translationStatus: { ar: 'auto_approved' },
      });
    expect(badStatus.status).toBe(400);

    // Partial update removing existing sourceLanguage from supportedLanguages rejected
    const created = (
      await request(app)
        .post('/api/v1/admin/medicines')
        .set('Cookie', cookieHeader)
        .send({
          name: 'DemoCare 250',
          genericName: 'Generic',
          sourceLanguage: 'ar',
          supportedLanguages: ['ar', 'en'],
        })
    ).body.data.medicine;

    const removeSourceOnUpdate = await request(app)
      .patch(`/api/v1/admin/medicines/${created.id}`)
      .set('Cookie', cookieHeader)
      .send({
        supportedLanguages: ['en'],
      });
    expect(removeSourceOnUpdate.status).toBe(400);
  });

  it('protects POST /api/v1/admin/medicines/translate with Admin auth cookie and rejects unauthenticated requests', async () => {
    const { app, cookieHeader } = await createAuthedSession();

    const unauthed = await request(app)
      .post('/api/v1/admin/medicines/translate')
      .send({
        sourceLanguage: 'en',
        targetLanguages: ['ar'],
        sourceContent: { name: 'Paracetamol 500mg' },
      });
    expect(unauthed.status).toBe(401);

    // Logout immediately invalidates cookie for translate endpoint too
    await request(app)
      .post('/api/v1/admin/auth/logout')
      .set('Cookie', cookieHeader);

    const afterLogout = await request(app)
      .post('/api/v1/admin/medicines/translate')
      .set('Cookie', cookieHeader)
      .send({
        sourceLanguage: 'en',
        targetLanguages: ['ar'],
        sourceContent: { name: 'Paracetamol 500mg' },
      });
    expect(afterLogout.status).toBe(401);
  });

  it('translates medicine fields via mocked provider, always returns needs_review, and detects dosage number discrepancies', async () => {
    const mockProvider = {
      id: 'mock-openai',
      async translate({ targetLanguage }) {
        if (targetLanguage === 'ar') {
          return {
            name: 'باراسيتامول 500 ملغ',
            description: 'مسكن للألم وخافض للحرارة.',
            indications: 'ألم خفيف إلى متوسط.',
            warnings: 'لا تتجاوز 4000 ملغ يومياً.',
            sideEffects: 'حساسية نادرة.',
            usageInstructions: 'تناول 1 قرص كل 6 ساعات.',
          };
        }
        if (targetLanguage === 'ku') {
          // Intentionally alter 500 -> 250 to verify numeric safety discrepancy flag
          return {
            name: 'پاراسیتامۆڵ 250mg',
            description: 'ئازارشکێن.',
            indications: 'ئازار و تا.',
            warnings: 'لە 4000mg زیاتر مەخۆ.',
            sideEffects: 'هەستیاری دەگمەن.',
            usageInstructions: 'هەر 6 کاتژمێر جارێک.',
          };
        }
        throw new Error('Upstream provider timeout');
      },
    };

    const { app, cookieHeader } = await createAuthedSession({
      translationProvider: mockProvider,
    });

    const res = await request(app)
      .post('/api/v1/admin/medicines/translate')
      .set('Cookie', cookieHeader)
      .send({
        sourceLanguage: 'en',
        targetLanguages: ['ar', 'ku', 'hi'],
        sourceContent: {
          name: 'Paracetamol 500mg',
          genericName: 'Acetaminophen',
          description: 'Pain reliever and fever reducer.',
          indications: 'Mild to moderate pain.',
          warnings: 'Do not exceed 4000mg daily.',
          sideEffects: 'Rare allergic reaction.',
          usageInstructions: 'Take 1 tablet every 6 hours.',
        },
      });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.provider).toBe('mock-openai');
    expect(res.body.data.sourceLanguage).toBe('en');

    // Arabic succeeded with preserved numbers -> needs_review, numericDiscrepancy false
    expect(res.body.data.statuses.ar).toBe('needs_review');
    expect(res.body.data.translations.ar.name).toBe('باراسيتامول 500 ملغ');
    expect(res.body.data.warnings.ar.numericDiscrepancy).toBe(false);

    // Kurdish altered 500 -> 250 -> needs_review AND numericDiscrepancy flagged true
    expect(res.body.data.statuses.ku).toBe('needs_review');
    expect(res.body.data.warnings.ku.numericDiscrepancy).toBe(true);

    // Hindi failed cleanly without breaking ar/ku or leaking stack traces
    expect(res.body.data.statuses.hi).toBe('failed');
    expect(res.body.data.translations.hi).toBeUndefined();
    expect(res.body.data.errors.hi).toBeTruthy();
    expect(JSON.stringify(res.body)).not.toContain('Upstream provider timeout');
  });

  it('returns 503 when no translation provider credentials are configured and rejects invalid translation payloads', async () => {
    const { app, cookieHeader } = await createAuthedSession();

    const unconfigured = await request(app)
      .post('/api/v1/admin/medicines/translate')
      .set('Cookie', cookieHeader)
      .send({
        sourceLanguage: 'en',
        targetLanguages: ['ar'],
        sourceContent: { name: 'Ibuprofen 400mg' },
      });
    expect(unconfigured.status).toBe(503);
    expect(unconfigured.body.success).toBe(false);
    expect(unconfigured.body.errors[0]?.code).toBe('TRANSLATION_NOT_CONFIGURED');

    // Target cannot include sourceLanguage
    const sameSourceTarget = await request(app)
      .post('/api/v1/admin/medicines/translate')
      .set('Cookie', cookieHeader)
      .send({
        sourceLanguage: 'en',
        targetLanguages: ['en', 'ar'],
        sourceContent: { name: 'Ibuprofen 400mg' },
      });
    expect(sameSourceTarget.status).toBe(400);

    // Empty sourceContent rejected
    const emptyContent = await request(app)
      .post('/api/v1/admin/medicines/translate')
      .set('Cookie', cookieHeader)
      .send({
        sourceLanguage: 'en',
        targetLanguages: ['ar'],
        sourceContent: { name: '   ' },
      });
    expect(emptyContent.status).toBe(400);
  });

  it('remains backward compatible with existing legacy medicine documents lacking sourceLanguage, supportedLanguages, and translationStatus', async () => {
    const { app, deps, cookieHeader } = await createAuthedSession();

    // Seed a legacy MongoDB record directly without any of the new fields
    const legacyId = new mongoose.Types.ObjectId();
    const legacyDoc = {
      _id: legacyId,
      name: 'Legacy Aspirin 100mg',
      genericName: 'Acetylsalicylic acid',
      description: 'Legacy antiplatelet medicine.',
      indications: 'Cardiovascular protection.',
      warnings: 'Consult physician before use.',
      sideEffects: 'Mild stomach upset.',
      usageInstructions: 'Take once daily after food.',
      translations: {
        en: { name: 'Legacy Aspirin 100mg' },
        ar: { name: 'أسبرين 100 ملغ' },
        ku: {},
        hi: {},
      },
      audioFiles: {
        en: 'https://cdn.smartmedqr.example/audio/aspirin-en.mp3',
        ar: null,
        ku: null,
        hi: null,
      },
      qrCode: {
        token: 'legacyToken123456',
        url: 'http://localhost:3000/medicine/legacyToken123456',
        generatedAt: new Date(),
      },
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
      async save() {
        this.updatedAt = new Date();
        return this;
      },
    };
    deps.MedicineModel._records.set(legacyId.toString(), legacyDoc);

    // Direct serialization helpers apply safe defaults
    const serializedAdmin = toAdminMedicine(legacyDoc);
    expect(serializedAdmin.sourceLanguage).toBe('en');
    expect(serializedAdmin.supportedLanguages).toEqual(['ar', 'en', 'ku', 'hi']);
    expect(serializedAdmin.translationStatus).toEqual({
      ar: 'approved',
      en: 'approved',
      ku: 'not_translated',
      hi: 'not_translated',
    });

    const serializedPublic = toPublicMedicine(legacyDoc, 'ar');
    expect(serializedPublic.language).toBe('ar');
    expect(serializedPublic.medicine.name).toBe('أسبرين 100 ملغ');

    // Admin GET & Public GET endpoints both work seamlessly on the legacy record
    const adminGet = await request(app)
      .get(`/api/v1/admin/medicines/${legacyId.toString()}`)
      .set('Cookie', cookieHeader);
    expect(adminGet.status).toBe(200);
    expect(adminGet.body.data.medicine.sourceLanguage).toBe('en');

    const publicGet = await request(app).get(
      '/api/v1/public/medicines/legacyToken123456?lang=ar',
    );
    expect(publicGet.status).toBe(200);
    expect(publicGet.body.data.medicine.name).toBe('أسبرين 100 ملغ');
  });

  it('invokes OpenAI provider adapter with server-side API key and handles upstream HTTP failure without leaking secrets', async () => {
    const { getEnv, parseEnv } = require('../src/config/env');
    const base = getEnv();
    const configWithKey = parseEnv({
      NODE_ENV: 'test',
      PORT: String(base.PORT),
      API_PREFIX: base.API_PREFIX,
      CLIENT_URL: base.CLIENT_URL,
      MONGODB_URI: base.MONGODB_URI,
      JWT_ACCESS_SECRET: base.JWT_ACCESS_SECRET,
      LOG_LEVEL: 'silent',
      TRANSLATION_PROVIDER: 'openai',
      OPENAI_API_KEY: 'sk-test-secret-never-expose-12345',
      OPENAI_MODEL: 'gpt-4o-mini',
    });

    const mockFetch = vi.fn(async (url, init) => {
      expect(url).toBe('https://api.openai.com/v1/chat/completions');
      expect(init.headers.Authorization).toBe(
        'Bearer sk-test-secret-never-expose-12345',
      );
      const parsedBody = JSON.parse(init.body);
      expect(parsedBody.model).toBe('gpt-4o-mini');

      if (parsedBody.messages[1].content.includes('Arabic')) {
        return {
          ok: true,
          status: 200,
          async json() {
            return {
              choices: [
                {
                  message: {
                    content: JSON.stringify({
                      name: 'أموكسيسيلين 500 ملغ',
                      usageInstructions: 'تناول كبسولة 1 كل 8 ساعات',
                    }),
                  },
                },
              ],
            };
          },
        };
      }

      return {
        ok: false,
        status: 502,
        async json() {
          return { error: { message: 'Upstream gateway error' } };
        },
      };
    });

    const deps = { ...createInMemoryDeps(), fetchImpl: mockFetch };
    const passwordHash = await hashPassword(ADMIN_PASSWORD);
    deps.AdminModel.seed({
      name: 'Hospital Admin',
      email: ADMIN_EMAIL,
      passwordHash,
      isActive: true,
    });

    const app = createApp({
      config: configWithKey,
      deps,
      authRateLimits: { loginMax: 30 },
    });

    const loginRes = await request(app)
      .post('/api/v1/admin/auth/login')
      .send({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD });
    const rawCookie = (loginRes.headers['set-cookie'] || []).find((c) =>
      c.startsWith(`${ADMIN_AUTH_COOKIE_NAME}=`),
    );
    const cookieHeader = rawCookie.split(';')[0];

    const res = await request(app)
      .post('/api/v1/admin/medicines/translate')
      .set('Cookie', cookieHeader)
      .send({
        sourceLanguage: 'en',
        targetLanguages: ['ar', 'hi'],
        sourceContent: {
          name: 'Amoxicillin 500mg',
          usageInstructions: 'Take 1 capsule every 8 hours',
        },
      });

    expect(res.status).toBe(200);
    expect(mockFetch).toHaveBeenCalledTimes(2);
    expect(res.body.data.provider).toBe('openai');
    expect(res.body.data.statuses.ar).toBe('needs_review');
    expect(res.body.data.translations.ar.name).toBe('أموكسيسيلين 500 ملغ');
    expect(res.body.data.warnings.ar.numericDiscrepancy).toBe(false);
    expect(res.body.data.statuses.hi).toBe('failed');
    expect(JSON.stringify(res.body)).not.toContain('sk-test-secret-never-expose-12345');
  });
});
