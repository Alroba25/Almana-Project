const request = require('supertest');
const { createApp } = require('../src/app');
const {
  ADMIN_AUTH_COOKIE_NAME,
  getAdminCookieName,
} = require('../src/config/cookies');
const { getEnv, parseEnv } = require('../src/config/env');
const { Admin, adminSchema } = require('../src/models/Admin');
const { hashPassword } = require('../src/utils/password');
const { createInMemoryDeps } = require('./helpers/in-memory-models');

const VALID_EMAIL = 'admin@smartmedqr.example';
const VALID_PASSWORD = 'StrongAdmin#Password2026!';

function getSetCookies(res) {
  const header = res.headers['set-cookie'];
  if (!header) return [];
  return Array.isArray(header) ? header : [header];
}

function extractCookie(setCookies, name) {
  const prefix = `${name}=`;
  const match = setCookies.find((entry) => entry.startsWith(prefix));
  if (!match) return undefined;
  return match.slice(prefix.length).split(';')[0];
}

describe('Admin Authentication (Demo)', () => {
  it('enforces Admin email unique index and strips sensitive fields in toJSON', async () => {
    const emailIdx = adminSchema.indexes().find(([fields]) => fields.email === 1);
    expect(emailIdx?.[1]).toMatchObject({ unique: true });
    expect(adminSchema.path('passwordHash').options.select).toBe(false);
    expect(adminSchema.path('tokenVersion').options.select).toBe(false);

    const doc = new Admin({
      name: 'Demo Admin',
      email: '  ADMIN@SmartMedQR.Example ',
      passwordHash: '$argon2id$v=19$m=47104,t=2,p=1$fake$hash',
    });
    expect(doc.email).toBe('admin@smartmedqr.example');
    await expect(doc.validate()).resolves.toBeUndefined();

    const json = doc.toJSON();
    expect(json.passwordHash).toBeUndefined();
    expect(json.tokenVersion).toBeUndefined();
  });

  it('logs in via HTTP-only cookie, reads /me, and immediately revokes token on logout', async () => {
    const deps = createInMemoryDeps();
    const passwordHash = await hashPassword(VALID_PASSWORD);
    const seeded = deps.AdminModel.seed({
      name: 'Hospital Admin',
      email: VALID_EMAIL,
      passwordHash,
      isActive: true,
    });

    const app = createApp({ deps, authRateLimits: { loginMax: 20 } });

    // Unauthenticated /me rejected
    expect((await request(app).get('/api/v1/admin/auth/me')).status).toBe(401);

    // Login succeeds and issues HTTP-only cookie without returning raw token in JSON
    const loginRes = await request(app)
      .post('/api/v1/admin/auth/login')
      .send({ email: '  ADMIN@SmartMedQR.Example  ', password: VALID_PASSWORD });

    expect(loginRes.status).toBe(200);
    expect(loginRes.body.success).toBe(true);
    expect(loginRes.body.data.admin).toMatchObject({
      id: seeded._id.toString(),
      name: 'Hospital Admin',
      email: VALID_EMAIL,
      isActive: true,
    });
    expect(JSON.stringify(loginRes.body)).not.toContain('passwordHash');
    expect(JSON.stringify(loginRes.body)).not.toContain('token');

    const cookies = getSetCookies(loginRes);
    const cookieHeader = cookies.find((c) =>
      c.startsWith(`${ADMIN_AUTH_COOKIE_NAME}=`),
    );
    expect(cookieHeader).toContain('HttpOnly');
    expect(cookieHeader).toContain('Path=/api/v1/admin');
    const token = extractCookie(cookies, ADMIN_AUTH_COOKIE_NAME);

    // Protected /me succeeds
    const meRes = await request(app)
      .get('/api/v1/admin/auth/me')
      .set('Cookie', `${ADMIN_AUTH_COOKIE_NAME}=${token}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.admin.email).toBe(VALID_EMAIL);
    expect(meRes.headers['cache-control']).toBe('no-store');

    // Logout clears cookie and increments tokenVersion
    const logoutRes = await request(app)
      .post('/api/v1/admin/auth/logout')
      .set('Cookie', `${ADMIN_AUTH_COOKIE_NAME}=${token}`);
    expect(logoutRes.status).toBe(200);
    expect(getSetCookies(logoutRes)[0]).toContain(
      'Expires=Thu, 01 Jan 1970 00:00:00 GMT',
    );

    // Replaying the old cookie after logout fails immediately
    const meAfterLogout = await request(app)
      .get('/api/v1/admin/auth/me')
      .set('Cookie', `${ADMIN_AUTH_COOKIE_NAME}=${token}`);
    expect(meAfterLogout.status).toBe(401);
  });

  it('prevents account enumeration, enforces login rate limiting, and has no public register route', async () => {
    const deps = createInMemoryDeps();
    const passwordHash = await hashPassword(VALID_PASSWORD);
    deps.AdminModel.seed({
      name: 'Inactive Admin',
      email: 'inactive@smartmedqr.example',
      passwordHash,
      isActive: false,
    });

    const app = createApp({
      deps,
      authRateLimits: { loginMax: 2, loginWindowMs: 60_000 },
    });

    const r1 = await request(app)
      .post('/api/v1/admin/auth/login')
      .send({ email: 'missing@smartmedqr.example', password: VALID_PASSWORD });
    const r2 = await request(app)
      .post('/api/v1/admin/auth/login')
      .send({ email: 'inactive@smartmedqr.example', password: VALID_PASSWORD });
    const r3 = await request(app)
      .post('/api/v1/admin/auth/login')
      .send({ email: 'missing@smartmedqr.example', password: VALID_PASSWORD });

    expect(r1.status).toBe(401);
    expect(r2.status).toBe(401);
    expect(r1.body).toEqual(r2.body);
    expect(r3.status).toBe(429);

    const registerRes = await request(app)
      .post('/api/v1/admin/auth/register')
      .send({ name: 'Hacker', email: 'a@b.com', password: VALID_PASSWORD });
    expect(registerRes.status).toBe(404);
  });

  it('supports production __Secure- cookie lifecycle when proxied with validated Frontend Origin', async () => {
    const deps = createInMemoryDeps();
    const passwordHash = await hashPassword(VALID_PASSWORD);
    deps.AdminModel.seed({
      name: 'Hospital Admin',
      email: VALID_EMAIL,
      passwordHash,
      isActive: true,
    });

    const base = getEnv();
    const prodConfig = parseEnv({
      NODE_ENV: 'production',
      PORT: String(base.PORT),
      API_PREFIX: base.API_PREFIX,
      CLIENT_URL: 'https://almana-project.vercel.app',
      MONGODB_URI: base.MONGODB_URI,
      JWT_ACCESS_SECRET: base.JWT_ACCESS_SECRET,
      COOKIE_SECURE: 'true',
      COOKIE_SAME_SITE: 'lax',
      LOG_LEVEL: 'silent',
    });

    const secureCookieName = getAdminCookieName(prodConfig);
    expect(secureCookieName).toBe(`__Secure-${ADMIN_AUTH_COOKIE_NAME}`);

    const app = createApp({
      config: prodConfig,
      deps,
      authRateLimits: { loginMax: 20 },
    });

    const loginRes = await request(app)
      .post('/api/v1/admin/auth/login')
      .set('Origin', 'https://almana-project.vercel.app')
      .send({ email: VALID_EMAIL, password: VALID_PASSWORD });

    expect(loginRes.status).toBe(200);
    const loginCookie = getSetCookies(loginRes).find((c) =>
      c.startsWith(`${secureCookieName}=`),
    );
    expect(loginCookie).toContain('HttpOnly');
    expect(loginCookie).toContain('Secure');
    expect(loginCookie).toContain('SameSite=Lax');
    expect(loginCookie).toContain('Path=/api/v1/admin');

    const token = extractCookie(getSetCookies(loginRes), secureCookieName);
    const meRes = await request(app)
      .get('/api/v1/admin/auth/me')
      .set('Cookie', `${secureCookieName}=${token}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.admin.email).toBe(VALID_EMAIL);

    const logoutRes = await request(app)
      .post('/api/v1/admin/auth/logout')
      .set('Origin', 'https://almana-project.vercel.app')
      .set('Cookie', `${secureCookieName}=${token}`);
    expect(logoutRes.status).toBe(200);
    const clearCookie = getSetCookies(logoutRes)[0];
    expect(clearCookie).toContain(`${secureCookieName}=;`);
    expect(clearCookie).toContain('Expires=Thu, 01 Jan 1970 00:00:00 GMT');
    expect(clearCookie).toContain('Secure');
    expect(clearCookie).toContain('HttpOnly');

    const afterLogout = await request(app)
      .get('/api/v1/admin/auth/me')
      .set('Cookie', `${secureCookieName}=${token}`);
    expect(afterLogout.status).toBe(401);
  });
});
