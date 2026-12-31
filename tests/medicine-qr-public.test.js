const { PNG } = require('pngjs');
const jsQR = require('jsqr');
const request = require('supertest');
const { createApp } = require('../src/app');
const { ADMIN_AUTH_COOKIE_NAME } = require('../src/config/cookies');
const { getEnv, parseEnv } = require('../src/config/env');
const { hashPassword } = require('../src/utils/password');
const { createInMemoryDeps } = require('./helpers/in-memory-models');

const ADMIN_EMAIL = 'admin@smartmedqr.example';
const ADMIN_PASSWORD = 'StrongAdmin#Password2026!';

async function createAuthedSession() {
  const deps = createInMemoryDeps();
  const passwordHash = await hashPassword(ADMIN_PASSWORD);
  deps.AdminModel.seed({
    name: 'Hospital Admin',
    email: ADMIN_EMAIL,
    passwordHash,
    isActive: true,
  });

  const app = createApp({ deps, authRateLimits: { loginMax: 20 } });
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

describe('Medicine CRUD, 4-Language Content, Audio URLs & QR Public Resolution', () => {
  it('blocks unauthenticated access to Admin Medicine endpoints', async () => {
    const deps = createInMemoryDeps();
    const app = createApp({ deps });

    expect((await request(app).get('/api/v1/admin/medicines')).status).toBe(401);
    expect((await request(app).post('/api/v1/admin/medicines').send({})).status).toBe(401);
  });

  it('supports full Medicine CRUD, generates unique QR code, serves 4 languages + audio URLs publicly, and hides inactive medicines', async () => {
    const { app, cookieHeader } = await createAuthedSession();

    // 1. Create Medicine with all 4 supported languages (ar, en, ku, hi) and audio URLs
    const createRes = await request(app)
      .post('/api/v1/admin/medicines')
      .set('Cookie', cookieHeader)
      .send({
        name: 'Paracetamol 500mg',
        genericName: 'Acetaminophen',
        description: 'Pain reliever and fever reducer.',
        indications: 'Mild to moderate pain and fever.',
        warnings: 'Do not exceed recommended daily intake.',
        sideEffects: 'Rare allergic reactions.',
        usageInstructions: 'Take with a full glass of water.',
        translations: {
          en: {
            name: 'Paracetamol 500mg',
            description: 'Pain reliever and fever reducer.',
            usageInstructions: 'Take with water.',
          },
          ar: {
            name: 'باراسيتامول 500 ملغ',
            description: 'مسكن للألم وخافض للحرارة.',
            usageInstructions: 'يؤخذ مع كوب من الماء.',
          },
          ku: {
            name: 'پاراسیتامۆڵ 500mg',
            description: 'ئازارشکێن و دابەزێنەری تا.',
            usageInstructions: 'لەگەڵ پەرداخێک ئاو بیخۆ.',
          },
          hi: {
            name: 'पैरासिटामोल 500mg',
            description: 'दर्द निवारक और बुखार कम करने की दवा।',
            usageInstructions: 'एक गिलास पानी के साथ लें।',
          },
        },
        audioFiles: {
          en: 'https://cdn.smartmedqr.example/audio/paracetamol-en.mp3',
          ar: 'https://cdn.smartmedqr.example/audio/paracetamol-ar.mp3',
          ku: 'https://cdn.smartmedqr.example/audio/paracetamol-ku.mp3',
          hi: 'https://cdn.smartmedqr.example/audio/paracetamol-hi.mp3',
        },
      });

    expect(createRes.status).toBe(201);
    const created = createRes.body.data.medicine;
    expect(created.id).toBeTruthy();
    expect(created.qrCode.token).toBeTruthy();
    expect(created.qrCode.url).toBe(
      `http://localhost:3000/medicine/${created.qrCode.token}`,
    );
    expect(createRes.body.data.qrImageDataUrl).toMatch(/^data:image\/png;base64,/);

    // 2. Get All Medicines + search filter
    const listRes = await request(app)
      .get('/api/v1/admin/medicines?search=Acetaminophen')
      .set('Cookie', cookieHeader);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.count).toBe(1);

    // 3. Get Single Medicine by ID
    const getOneRes = await request(app)
      .get(`/api/v1/admin/medicines/${created.id}`)
      .set('Cookie', cookieHeader);
    expect(getOneRes.status).toBe(200);
    expect(getOneRes.body.data.medicine.name).toBe('Paracetamol 500mg');

    // 4. Get Medicine QR Code endpoint (PNG + SVG)
    const qrRes = await request(app)
      .get(`/api/v1/admin/medicines/${created.id}/qr`)
      .set('Cookie', cookieHeader);
    expect(qrRes.status).toBe(200);
    expect(qrRes.body.data.qrCode.token).toBe(created.qrCode.token);
    expect(qrRes.body.data.qrCode.imageDataUrl).toMatch(/^data:image\/png;base64,/);
    expect(qrRes.body.data.qrCode.svg).toContain('<svg');

    // 5. Public Medicine Resolution across all 4 languages (NO auth cookie!)
    for (const [lang, expectedName] of [
      ['en', 'Paracetamol 500mg'],
      ['ar', 'باراسيتامول 500 ملغ'],
      ['ku', 'پاراسیتامۆڵ 500mg'],
      ['hi', 'पैरासिटामोल 500mg'],
    ]) {
      const pubRes = await request(app).get(
        `/api/v1/public/medicines/${created.qrCode.token}?lang=${lang}`,
      );
      expect(pubRes.status).toBe(200);
      expect(pubRes.body.data.language).toBe(lang);
      expect(pubRes.body.data.supportedLanguages).toEqual(['ar', 'en', 'ku', 'hi']);
      expect(pubRes.body.data.medicine.name).toBe(expectedName);
      expect(pubRes.body.data.audioUrl).toBe(
        `https://cdn.smartmedqr.example/audio/paracetamol-${lang}.mp3`,
      );
      expect(pubRes.body.data.isActive).toBeUndefined();
      expect(JSON.stringify(pubRes.body)).not.toContain('passwordHash');
    }

    // Unsupported language rejected
    const badLangRes = await request(app).get(
      `/api/v1/public/medicines/${created.qrCode.token}?lang=fr`,
    );
    expect(badLangRes.status).toBe(400);

    // 6. Partial Update preserves QR code and untouched language translations
    const updateRes = await request(app)
      .put(`/api/v1/admin/medicines/${created.id}`)
      .set('Cookie', cookieHeader)
      .send({
        translations: {
          ar: { description: 'مسكن محدث للألم وخافض للحرارة.' },
        },
        audioFiles: { hi: null },
      });

    expect(updateRes.status).toBe(200);
    expect(updateRes.body.data.medicine.qrCode.token).toBe(created.qrCode.token);
    expect(updateRes.body.data.medicine.translations.ar.description).toBe(
      'مسكن محدث للألم وخافض للحرارة.',
    );
    expect(updateRes.body.data.medicine.translations.ku.name).toBe(
      'پاراسیتامۆڵ 500mg',
    );
    expect(updateRes.body.data.medicine.audioFiles.hi).toBeNull();
    expect(updateRes.body.data.medicine.audioFiles.en).toBe(
      'https://cdn.smartmedqr.example/audio/paracetamol-en.mp3',
    );

    // Deactivating medicine hides it from public QR endpoint
    await request(app)
      .patch(`/api/v1/admin/medicines/${created.id}`)
      .set('Cookie', cookieHeader)
      .send({ isActive: false });
    const hiddenRes = await request(app).get(
      `/api/v1/public/medicines/${created.qrCode.token}`,
    );
    expect(hiddenRes.status).toBe(404);

    // 7. Delete Medicine
    const delRes = await request(app)
      .delete(`/api/v1/admin/medicines/${created.id}`)
      .set('Cookie', cookieHeader);
    expect(delRes.status).toBe(200);
    expect(delRes.body.data.id).toBe(created.id);

    const afterDelete = await request(app)
      .get(`/api/v1/admin/medicines/${created.id}`)
      .set('Cookie', cookieHeader);
    expect(afterDelete.status).toBe(404);
  });

  it('rejects unsupported translation languages and unsafe audio URLs', async () => {
    const { app, cookieHeader } = await createAuthedSession();

    const unsupportedLang = await request(app)
      .post('/api/v1/admin/medicines')
      .set('Cookie', cookieHeader)
      .send({
        name: 'Test Med',
        genericName: 'Generic',
        translations: { fr: { name: 'French not allowed' } },
      });
    expect(unsupportedLang.status).toBe(400);

    const unsafeAudio = await request(app)
      .post('/api/v1/admin/medicines')
      .set('Cookie', cookieHeader)
      .send({
        name: 'Test Med',
        genericName: 'Generic',
        audioFiles: { en: 'javascript:alert(1)' },
      });
    expect(unsafeAudio.status).toBe(400);
  });

  it('serves public medicine reliably to mobile Safari cross-origin clients and server-to-server proxy requests without admin cookies', async () => {
    const deps = createInMemoryDeps();
    const passwordHash = await hashPassword(ADMIN_PASSWORD);
    deps.AdminModel.seed({
      name: 'Hospital Admin',
      email: ADMIN_EMAIL,
      passwordHash,
      isActive: true,
    });

    const base = getEnv();
    const prodLikeConfig = parseEnv({
      NODE_ENV: 'test',
      PORT: String(base.PORT),
      API_PREFIX: base.API_PREFIX,
      CLIENT_URL: 'https://almana-health.vercel.app',
      PUBLIC_APP_URL: 'https://almana-health.vercel.app',
      MONGODB_URI: base.MONGODB_URI,
      JWT_ACCESS_SECRET: base.JWT_ACCESS_SECRET,
      LOG_LEVEL: 'silent',
    });

    const app = createApp({
      config: prodLikeConfig,
      deps,
      authRateLimits: { loginMax: 20 },
    });

    const loginRes = await request(app)
      .post('/api/v1/admin/auth/login')
      .set('Origin', 'https://almana-health.vercel.app')
      .send({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD });
    const rawCookie = (loginRes.headers['set-cookie'] || []).find((c) =>
      c.startsWith(`${ADMIN_AUTH_COOKIE_NAME}=`),
    );
    const cookieHeader = rawCookie.split(';')[0];

    const createRes = await request(app)
      .post('/api/v1/admin/medicines')
      .set('Cookie', cookieHeader)
      .set('Origin', 'https://almana-health.vercel.app')
      .send({
        name: 'Augmentin 1g',
        genericName: 'Amoxicillin / Clavulanic Acid',
        description: 'Broad-spectrum antibiotic.',
        usageInstructions: 'Take 1 tablet every 12 hours with food.',
        translations: {
          en: {
            name: 'Augmentin 1g',
            description: 'Broad-spectrum antibiotic.',
            usageInstructions: 'Take 1 tablet every 12 hours with food.',
          },
          ar: {
            name: 'أوجمنتين 1 جم',
            description: 'مضاد حيوي واسع الطيف.',
            usageInstructions: 'تناول قرصاً واحداً كل 12 ساعة مع الطعام.',
          },
        },
      });
    expect(createRes.status).toBe(201);
    const token = createRes.body.data.medicine.qrCode.token;
    expect(createRes.body.data.medicine.qrCode.url).toBe(
      `https://almana-health.vercel.app/medicine/${token}`,
    );

    // Simulate an existing medicine record stored with the old domain in MongoDB
    const storedDoc = deps.MedicineModel._records.get(createRes.body.data.medicine.id);
    storedDoc.qrCode.url = `https://almana-project.vercel.app/medicine/${token}`;

    // Fetching QR code MUST preserve the same token and encode the new PUBLIC_APP_URL domain
    const qrRes = await request(app)
      .get(`/api/v1/admin/medicines/${createRes.body.data.medicine.id}/qr`)
      .set('Cookie', cookieHeader)
      .set('Origin', 'https://almana-health.vercel.app');
    expect(qrRes.status).toBe(200);
    expect(qrRes.body.data.qrCode.token).toBe(token);
    expect(qrRes.body.data.qrCode.url).toBe(
      `https://almana-health.vercel.app/medicine/${token}`,
    );

    // Decode the actual returned PNG QR image to prove scanning lands on the new domain
    const pngBase64 = qrRes.body.data.qrCode.imageDataUrl.replace(
      /^data:image\/png;base64,/,
      '',
    );
    const parsedPng = PNG.sync.read(Buffer.from(pngBase64, 'base64'));
    const decodedQr = jsQR(
      new Uint8ClampedArray(parsedPng.data),
      parsedPng.width,
      parsedPng.height,
    );
    expect(decodedQr?.data).toBe(`https://almana-health.vercel.app/medicine/${token}`);

    const mobileSafariUa =
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';

    // 1. Mobile Safari cross-origin GET without any auth cookies
    const mobileRes = await request(app)
      .get(`/api/v1/public/medicines/${token}?lang=ar`)
      .set('Origin', 'https://almana-health.vercel.app')
      .set('User-Agent', mobileSafariUa);

    expect(mobileRes.status).toBe(200);
    expect(mobileRes.headers['access-control-allow-origin']).toBe(
      'https://almana-health.vercel.app',
    );
    expect(mobileRes.headers['cross-origin-resource-policy']).toBe('cross-origin');
    expect(mobileRes.headers['cache-control']).toBe(
      'no-store, no-cache, must-revalidate',
    );
    expect(String(mobileRes.headers.vary || '')).toContain('Origin');
    expect(mobileRes.body.data.language).toBe('ar');
    expect(mobileRes.body.data.medicine.name).toBe('أوجمنتين 1 جم');

    // 2. Server-to-server Next.js proxy GET (no Origin header, no Cookie header)
    const proxyRes = await request(app)
      .get(`/api/v1/public/medicines/${token}?lang=en`)
      .set('Accept', 'application/json');

    expect(proxyRes.status).toBe(200);
    expect(proxyRes.headers['cross-origin-resource-policy']).toBe('cross-origin');
    expect(proxyRes.body.data.language).toBe('en');
    expect(proxyRes.body.data.medicine.name).toBe('Augmentin 1g');

    // 3. Invalid QR token returns 400 and unknown QR token returns 404 without requiring auth
    const invalidTokenRes = await request(app).get('/api/v1/public/medicines/bad');
    expect(invalidTokenRes.status).toBe(400);

    const missingTokenRes = await request(app).get(
      '/api/v1/public/medicines/NonExistentToken12345',
    );
    expect(missingTokenRes.status).toBe(404);
  });
});
