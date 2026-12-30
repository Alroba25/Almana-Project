const request = require('supertest');
const { createApp } = require('../src/app');
const database = require('../src/config/database');
const { getEnv, parseEnv } = require('../src/config/env');

describe('Core API Foundation & Error Handling', () => {
  it('returns root API info and Helmet security headers on GET /api/v1', async () => {
    const app = createApp();
    const res = await request(app).get('/api/v1');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      success: true,
      message: 'SmartMed QR API is running',
      data: {
        name: 'SmartMed QR Demo API',
        version: '1.0.0',
      },
    });
    expect(res.headers['x-powered-by']).toBeUndefined();
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-request-id']).toBeTruthy();
  });

  it('returns 200 healthy and 503 degraded on GET /api/v1/health without leaking secrets', async () => {
    vi.spyOn(database, 'getDatabaseStatus').mockReturnValueOnce('connected');
    vi.spyOn(database, 'isDatabaseConnected').mockReturnValueOnce(true);

    const app = createApp();
    const healthy = await request(app).get('/api/v1/health');
    expect(healthy.status).toBe(200);
    expect(healthy.body.success).toBe(true);
    expect(healthy.body.data).toMatchObject({
      status: 'ok',
      environment: 'test',
      database: 'connected',
      version: '1.0.0',
    });

    vi.spyOn(database, 'getDatabaseStatus').mockReturnValueOnce('disconnected');
    vi.spyOn(database, 'isDatabaseConnected').mockReturnValueOnce(false);
    const degraded = await request(app).get('/api/v1/health');
    expect(degraded.status).toBe(503);
    expect(degraded.body.success).toBe(false);
    expect(degraded.body.data.database).toBe('disconnected');
  });

  it('returns 404 without reflecting query strings', async () => {
    const app = createApp();
    const res = await request(app).get('/api/v1/does-not-exist?secret=abc');

    expect(res.status).toBe(404);
    expect(res.body).toEqual({
      success: false,
      message: 'Route GET /api/v1/does-not-exist not found',
      errors: [],
    });
    expect(JSON.stringify(res.body)).not.toContain('abc');
  });

  it('enforces explicit CORS allowlist and masks internal errors in production', async () => {
    const base = getEnv();
    const prodConfig = parseEnv({
      NODE_ENV: 'production',
      PORT: String(base.PORT),
      API_PREFIX: base.API_PREFIX,
      CLIENT_URL: 'https://hospital.smartmedqr.example',
      MONGODB_URI: base.MONGODB_URI,
      JWT_ACCESS_SECRET: base.JWT_ACCESS_SECRET,
      COOKIE_SECURE: 'true',
      LOG_LEVEL: 'silent',
    });

    const app = createApp({
      config: prodConfig,
      registerTestRoutes(expressApp) {
        expressApp.get('/test/boom', async () => {
          throw new Error('Sensitive internal failure');
        });
      },
    });

    const allowed = await request(app)
      .get('/api/v1')
      .set('Origin', 'https://hospital.smartmedqr.example');
    expect(allowed.status).toBe(200);
    expect(allowed.headers['access-control-allow-origin']).toBe(
      'https://hospital.smartmedqr.example',
    );

    const blocked = await request(app)
      .get('/api/v1')
      .set('Origin', 'https://evil.example.com');
    expect(blocked.status).toBe(403);

    const boom = await request(app).get('/test/boom');
    expect(boom.status).toBe(500);
    expect(boom.body).toEqual({
      success: false,
      message: 'Internal server error',
      errors: [],
    });
    expect(boom.body.stack).toBeUndefined();
  });
});
