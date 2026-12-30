const request = require('supertest');
const { createApp } = require('../src/app');
const { ADMIN_AUTH_COOKIE_NAME } = require('../src/config/cookies');
const { hashPassword } = require('../src/utils/password');
const { createInMemoryDeps } = require('./helpers/in-memory-models');

describe('Basic Scan Tracking & Admin Analytics', () => {
  it('blocks unauthenticated analytics requests and accurately aggregates scans per medicine, language, and recent scans', async () => {
    const deps = createInMemoryDeps();
    const passwordHash = await hashPassword('StrongAdmin#Password2026!');
    deps.AdminModel.seed({
      name: 'Hospital Admin',
      email: 'admin@smartmedqr.example',
      passwordHash,
      isActive: true,
    });

    const app = createApp({ deps, authRateLimits: { loginMax: 20 } });

    // Unauthenticated rejected
    expect((await request(app).get('/api/v1/admin/analytics')).status).toBe(401);

    // Login
    const loginRes = await request(app)
      .post('/api/v1/admin/auth/login')
      .send({
        email: 'admin@smartmedqr.example',
        password: 'StrongAdmin#Password2026!',
      });
    const rawCookie = (loginRes.headers['set-cookie'] || []).find((c) =>
      c.startsWith(`${ADMIN_AUTH_COOKIE_NAME}=`),
    );
    const cookieHeader = rawCookie.split(';')[0];

    // Create 2 medicines
    const med1 = (
      await request(app)
        .post('/api/v1/admin/medicines')
        .set('Cookie', cookieHeader)
        .send({ name: 'Amoxicillin 500mg', genericName: 'Amoxicillin' })
    ).body.data.medicine;

    const med2 = (
      await request(app)
        .post('/api/v1/admin/medicines')
        .set('Cookie', cookieHeader)
        .send({ name: 'Ibuprofen 400mg', genericName: 'Ibuprofen' })
    ).body.data.medicine;

    // Simulate 3 public QR scans across different languages
    await request(app).get(`/api/v1/public/medicines/${med1.qrCode.token}?lang=ar`);
    await request(app).get(`/api/v1/public/medicines/${med1.qrCode.token}?lang=ku`);
    await request(app).get(`/api/v1/public/medicines/${med2.qrCode.token}?lang=hi`);

    // Query analytics with limit=2
    const analyticsRes = await request(app)
      .get('/api/v1/admin/analytics?limit=2')
      .set('Cookie', cookieHeader);

    expect(analyticsRes.status).toBe(200);
    expect(analyticsRes.body.data.summary).toEqual({
      totalMedicines: 2,
      activeMedicines: 2,
      totalScans: 3,
    });
    expect(analyticsRes.body.data.scansByLanguage).toEqual({
      ar: 1,
      en: 0,
      ku: 1,
      hi: 1,
    });
    expect(analyticsRes.body.data.scansPerMedicine[0]).toMatchObject({
      medicineId: med1.id,
      medicineName: 'Amoxicillin 500mg',
      scanCount: 2,
    });
    expect(analyticsRes.body.data.scansPerMedicine[1]).toMatchObject({
      medicineId: med2.id,
      medicineName: 'Ibuprofen 400mg',
      scanCount: 1,
    });
    expect(analyticsRes.body.data.recentScans).toHaveLength(2);
    expect(analyticsRes.body.data.recentScans[0].medicineId).toBe(med2.id);
    expect(analyticsRes.body.data.recentScans[0].language).toBe('hi');
  });
});
