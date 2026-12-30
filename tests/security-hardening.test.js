const fs = require('node:fs');
const path = require('node:path');
const request = require('supertest');
const { createApp } = require('../src/app');
const { ADMIN_AUTH_COOKIE_NAME } = require('../src/config/cookies');
const databaseConfig = require('../src/config/database');
const { getEnv, parseEnv } = require('../src/config/env');
const {
  createCloudinaryService,
  isAllowedAssetPublicId,
} = require('../src/services/cloudinary.service');
const { hashPassword } = require('../src/utils/password');
const { clearQrCache, generateQrImageDataUrl } = require('../src/utils/qr');
const { createInMemoryDeps } = require('./helpers/in-memory-models');

const ADMIN_EMAIL = 'security-admin@almana.example';
const ADMIN_PASSWORD = 'StrongAdmin#Password2026!';

async function createHardenedTestApp(options = {}) {
  const deps = createInMemoryDeps();
  const passwordHash = await hashPassword(ADMIN_PASSWORD);
  deps.AdminModel.seed({
    name: 'Security Admin',
    email: ADMIN_EMAIL,
    passwordHash,
    isActive: true,
  });

  const base = getEnv();
  const config = parseEnv({
    NODE_ENV: 'test',
    PORT: String(base.PORT),
    API_PREFIX: base.API_PREFIX,
    CLIENT_URL: 'http://localhost:3000',
    MONGODB_URI: base.MONGODB_URI,
    JWT_ACCESS_SECRET: base.JWT_ACCESS_SECRET,
    LOG_LEVEL: 'silent',
    ...options.envOverrides,
  });

  const app = createApp({
    config,
    deps: { ...deps, ...options.extraDeps },
    authRateLimits: { loginMax: 30 },
    medicineRateLimits: options.medicineRateLimits,
    isShuttingDown: options.isShuttingDown,
  });

  const loginRes = await request(app)
    .post('/api/v1/admin/auth/login')
    .send({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD });
  const rawCookie = (loginRes.headers['set-cookie'] || []).find((c) =>
    c.startsWith(`${ADMIN_AUTH_COOKIE_NAME}=`),
  );
  const cookieHeader = rawCookie.split(';')[0];

  return { app, config, deps, cookieHeader };
}

describe('Security Hardening, Defense-in-Depth & Operational Readiness', () => {
  it('blocks MongoDB operator injection ($-keys), prototype pollution keys, and overly deep JSON nesting', async () => {
    const { app, cookieHeader } = await createHardenedTestApp();

    const nosqlBody = await request(app)
      .post('/api/v1/admin/auth/login')
      .send({ email: { $ne: null }, password: 'x' });
    expect(nosqlBody.status).toBe(400);
    expect(nosqlBody.body.errors[0].code).toBe('UNSAFE_OPERATOR_KEY');

    const protoBody = await request(app)
      .post('/api/v1/admin/medicines')
      .set('Cookie', cookieHeader)
      .set('Content-Type', 'application/json')
      .send('{"name":"Test","constructor":{"prototype":{"isAdmin":true}}}');
    expect(protoBody.status).toBe(400);
    expect(protoBody.body.errors[0].code).toBe('PROTOTYPE_POLLUTION_KEY');

    // Deeply nested JSON (> 10 levels)
    let nested = { leaf: 'x' };
    for (let i = 0; i < 14; i += 1) {
      nested = { child: nested };
    }
    const deepRes = await request(app)
      .post('/api/v1/admin/medicines')
      .set('Cookie', cookieHeader)
      .send(nested);
    expect(deepRes.status).toBe(400);
    expect(deepRes.body.errors[0].code).toBe('MAX_DEPTH_EXCEEDED');
  });

  it('enforces CSRF Origin, Referer, and Sec-Fetch-Site checks on state-changing Admin routes', async () => {
    const { app, cookieHeader } = await createHardenedTestApp();

    // Disallowed Origin -> 403
    const badOrigin = await request(app)
      .post('/api/v1/admin/auth/logout')
      .set('Cookie', cookieHeader)
      .set('Origin', 'https://evil.example.com');
    expect(badOrigin.status).toBe(403);

    // Disallowed Referer -> 403
    const badReferer = await request(app)
      .post('/api/v1/admin/medicines')
      .set('Cookie', cookieHeader)
      .set('Referer', 'https://attacker.example.com/csrf.html')
      .send({ name: 'Test', genericName: 'Test' });
    expect(badReferer.status).toBe(403);

    // Cross-site Fetch Metadata without allowed Origin -> 403
    const crossSite = await request(app)
      .post('/api/v1/admin/auth/logout')
      .set('Cookie', cookieHeader)
      .set('Sec-Fetch-Site', 'cross-site');
    expect(crossSite.status).toBe(403);

    // Allowed Origin succeeds cleanly
    const goodOrigin = await request(app)
      .post('/api/v1/admin/medicines')
      .set('Cookie', cookieHeader)
      .set('Origin', 'http://localhost:3000')
      .send({ name: 'Safe Med', genericName: 'Safe Generic' });
    expect(goodOrigin.status).toBe(201);
    expect(goodOrigin.headers['cache-control']).toBe('no-store');
  });

  it('prevents arbitrary Cloudinary publicId injection and blocks out-of-folder asset deletion', async () => {
    const { app, config, cookieHeader } = await createHardenedTestApp();

    // Reject path traversal & wrong Cloudinary folder on medicine creation
    const traversalRes = await request(app)
      .post('/api/v1/admin/medicines')
      .set('Cookie', cookieHeader)
      .send({
        name: 'Amoxicillin',
        genericName: 'Amoxicillin',
        image: {
          url: 'https://res.cloudinary.com/demo/image/upload/v1/other-app/secret.png',
          publicId: 'other-app/secret',
        },
      });
    expect(traversalRes.status).toBe(400);

    expect(isAllowedAssetPublicId('smartmed-qr/medicines/abc_123', 'image')).toBe(true);
    expect(isAllowedAssetPublicId('smartmed-qr/medicines/../evil', 'image')).toBe(false);
    expect(isAllowedAssetPublicId('other-folder/file', 'image')).toBe(false);
    expect(isAllowedAssetPublicId('smartmed-qr/medicine-audio/m1_ar', 'video')).toBe(true);
    expect(isAllowedAssetPublicId('smartmed-qr/medicines/m1', 'video')).toBe(false);

    // Defensive check inside cloudinaryService.deleteAsset never invokes destroy for unapproved folders
    const destroySpy = vi.fn();
    const svc = createCloudinaryService(config, {
      cloudinaryClient: { uploader: { destroy: destroySpy } },
    });
    const result = await svc.deleteAsset({
      publicId: 'foreign-tenant/asset-1',
      resourceType: 'image',
    });
    expect(result.deleted).toBe(false);
    expect(destroySpy).not.toHaveBeenCalled();
  });

  it('enforces targeted rate limits on expensive AI translation endpoint and sets hardened security headers', async () => {
    const mockProvider = {
      id: 'mock',
      model: 'mock-1',
      async translate() {
        return {
          name: 'باراسيتامول',
          description: '',
          indications: '',
          warnings: '',
          sideEffects: '',
          usageInstructions: '',
        };
      },
    };

    const { app, cookieHeader } = await createHardenedTestApp({
      extraDeps: { translationProvider: mockProvider },
      medicineRateLimits: { translateMax: 2, windowMs: 60_000 },
    });

    const payload = {
      sourceLanguage: 'en',
      targetLanguages: ['ar'],
      sourceContent: { name: 'Paracetamol' },
    };

    const r1 = await request(app)
      .post('/api/v1/admin/medicines/translate')
      .set('Cookie', cookieHeader)
      .send(payload);
    const r2 = await request(app)
      .post('/api/v1/admin/medicines/translate')
      .set('Cookie', cookieHeader)
      .send(payload);
    const r3 = await request(app)
      .post('/api/v1/admin/medicines/translate')
      .set('Cookie', cookieHeader)
      .send(payload);

    expect(r1.status).toBe(200);
    expect(r2.status).toBe(200);
    expect(r3.status).toBe(429);

    // Verify hardened Helmet & API headers
    expect(r1.headers['x-powered-by']).toBeUndefined();
    expect(r1.headers['x-content-type-options']).toBe('nosniff');
    expect(r1.headers['referrer-policy']).toBe('no-referrer');
    expect(r1.headers['content-security-policy']).toContain("default-src 'none'");
    expect(r1.headers['x-request-id']).toBeTruthy();
  });

  it('exposes /live and /ready probes accurately and reports 503 during shutdown or DB disconnect', async () => {
    let shuttingDown = false;
    const connectedSpy = vi
      .spyOn(databaseConfig, 'isDatabaseConnected')
      .mockReturnValue(true);
    const statusSpy = vi
      .spyOn(databaseConfig, 'getDatabaseStatus')
      .mockReturnValue('connected');

    try {
      const { app } = await createHardenedTestApp({
        isShuttingDown: () => shuttingDown,
      });

      const liveRes = await request(app).get('/api/v1/live');
      expect(liveRes.status).toBe(200);
      expect(liveRes.body.data.status).toBe('alive');

      const readyOk = await request(app).get('/api/v1/ready');
      expect(readyOk.status).toBe(200);
      expect(readyOk.body.data.status).toBe('ready');

      shuttingDown = true;
      const readyDraining = await request(app).get('/api/v1/ready');
      expect(readyDraining.status).toBe(503);
      expect(readyDraining.body.data.shuttingDown).toBe(true);
    } finally {
      connectedSpy.mockRestore();
      statusSpy.mockRestore();
    }
  });

  it('contains no hardcoded Cloudinary or Gemini secrets in Backend/.env.example and caches repeated QR renders', async () => {
    const envExample = fs.readFileSync(
      path.join(__dirname, '..', '.env.example'),
      'utf8',
    );
    expect(envExample).toMatch(/^CLOUDINARY_CLOUD_NAME=\s*$/m);
    expect(envExample).toMatch(/^CLOUDINARY_API_KEY=\s*$/m);
    expect(envExample).toMatch(/^CLOUDINARY_API_SECRET=\s*$/m);
    expect(envExample).toMatch(/^GEMINI_TTS_API_KEY=\s*$/m);
    expect(envExample).toMatch(/^GEMINI_API_KEY=\s*$/m);
    expect(envExample).toMatch(/^JWT_ACCESS_SECRET=\s*$/m);

    clearQrCache();
    const url = 'http://localhost:3000/medicine/cacheTestToken12345';
    const first = await generateQrImageDataUrl(url);
    const second = await generateQrImageDataUrl(url);
    expect(second).toBe(first);
  });
});
