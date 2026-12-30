const request = require('supertest');
const { createApp } = require('../src/app');
const { ADMIN_AUTH_COOKIE_NAME } = require('../src/config/cookies');
const { hashPassword } = require('../src/utils/password');
const { createInMemoryDeps } = require('./helpers/in-memory-models');

const ADMIN_EMAIL = 'admin@almana.example';
const ADMIN_PASSWORD = 'StrongAdmin#Password2026!';

async function createAuthedApp(options = {}) {
  const deps = createInMemoryDeps();
  const passwordHash = await hashPassword(ADMIN_PASSWORD);
  deps.AdminModel.seed({
    name: 'Almana Pharmacist',
    email: ADMIN_EMAIL,
    passwordHash,
    isActive: true,
  });

  const app = createApp({
    deps,
    authRateLimits: { loginMax: 20 },
    feedbackRateLimits: options.feedbackRateLimits ?? { max: 50, windowMs: 60000 },
  });

  const loginRes = await request(app)
    .post('/api/v1/admin/auth/login')
    .send({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD });

  const rawCookie = (loginRes.headers['set-cookie'] || []).find((c) =>
    c.startsWith(`${ADMIN_AUTH_COOKIE_NAME}=`),
  );
  const cookieHeader = rawCookie.split(';')[0];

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

  return { app, deps, cookieHeader, med1, med2 };
}

describe('Patient Feedback Persistence, Validation, Rate Limiting, Analytics & Moderation', () => {
  it('creates feedback for an active medicine without exposing moderation status and computes accurate public summary', async () => {
    const { app, med1 } = await createAuthedApp();

    const submitRes = await request(app)
      .post(`/api/v1/public/medicines/${med1.qrCode.token}/feedback`)
      .send({
        rating: 5,
        comment: '  المعلومات واضحة جداً ومفيدة.  ',
        language: 'ar',
      });

    expect(submitRes.status).toBe(201);
    expect(submitRes.body.success).toBe(true);
    expect(submitRes.body.data.feedback).toMatchObject({
      rating: 5,
      language: 'ar',
    });
    // Internal moderation status must never leak to public receipt
    expect(submitRes.body.data.feedback.status).toBeUndefined();

    // Submit a second feedback without comment (optional)
    const secondRes = await request(app)
      .post(`/api/v1/public/medicines/${med1.qrCode.token}/feedback`)
      .send({ rating: 3, language: 'en' });
    expect(secondRes.status).toBe(201);

    // Public summary aggregates rating distribution & average cleanly
    const summaryRes = await request(app).get(
      `/api/v1/public/medicines/${med1.qrCode.token}/feedback/summary`,
    );
    expect(summaryRes.status).toBe(200);
    expect(summaryRes.body.data).toEqual({
      totalFeedback: 2,
      averageRating: 4,
      ratingDistribution: { 1: 0, 2: 0, 3: 1, 4: 0, 5: 1 },
    });
  });

  it('rejects invalid ratings, malformed/oversized/scripted comments, unknown fields, and inactive or nonexistent medicines', async () => {
    const { app, cookieHeader, med1 } = await createAuthedApp();

    // Invalid ratings
    for (const badRating of [0, 6, 3.5, '5', null]) {
      const res = await request(app)
        .post(`/api/v1/public/medicines/${med1.qrCode.token}/feedback`)
        .send({ rating: badRating, language: 'en' });
      expect(res.status).toBe(400);
    }

    // Oversized comment (> 1000 chars)
    const tooLongRes = await request(app)
      .post(`/api/v1/public/medicines/${med1.qrCode.token}/feedback`)
      .send({ rating: 4, comment: 'a'.repeat(1001), language: 'en' });
    expect(tooLongRes.status).toBe(400);

    // Script / HTML injection attempt rejected
    const xssRes = await request(app)
      .post(`/api/v1/public/medicines/${med1.qrCode.token}/feedback`)
      .send({
        rating: 4,
        comment: 'Great <script>alert(1)</script>',
        language: 'en',
      });
    expect(xssRes.status).toBe(400);

    // Attempt to manipulate moderation status or inject personal PII fields rejected (.strict())
    const tamperRes = await request(app)
      .post(`/api/v1/public/medicines/${med1.qrCode.token}/feedback`)
      .send({
        rating: 5,
        language: 'en',
        status: 'reviewed',
      });
    expect(tamperRes.status).toBe(400);

    const piiRes = await request(app)
      .post(`/api/v1/public/medicines/${med1.qrCode.token}/feedback`)
      .send({
        rating: 5,
        language: 'en',
        email: 'patient@example.com',
      });
    expect(piiRes.status).toBe(400);

    // Unsupported language rejected
    const badLangRes = await request(app)
      .post(`/api/v1/public/medicines/${med1.qrCode.token}/feedback`)
      .send({ rating: 4, language: 'fr' });
    expect(badLangRes.status).toBe(400);

    // Non-existent medicine QR token -> 404
    const missingMedRes = await request(app)
      .post('/api/v1/public/medicines/nonexistent_token_12345/feedback')
      .send({ rating: 5, language: 'en' });
    expect(missingMedRes.status).toBe(404);

    // Deactivated medicine -> 404
    await request(app)
      .patch(`/api/v1/admin/medicines/${med1.id}`)
      .set('Cookie', cookieHeader)
      .send({ isActive: false });
    const inactiveRes = await request(app)
      .post(`/api/v1/public/medicines/${med1.qrCode.token}/feedback`)
      .send({ rating: 5, language: 'en' });
    expect(inactiveRes.status).toBe(404);
  });

  it('enforces rate limiting on public feedback submissions', async () => {
    const { app, med1 } = await createAuthedApp({
      feedbackRateLimits: { max: 2, windowMs: 60000 },
    });

    const first = await request(app)
      .post(`/api/v1/public/medicines/${med1.qrCode.token}/feedback`)
      .send({ rating: 5, language: 'en' });
    const second = await request(app)
      .post(`/api/v1/public/medicines/${med1.qrCode.token}/feedback`)
      .send({ rating: 4, language: 'ar' });
    const third = await request(app)
      .post(`/api/v1/public/medicines/${med1.qrCode.token}/feedback`)
      .send({ rating: 3, language: 'ku' });

    expect(first.status).toBe(201);
    expect(second.status).toBe(201);
    expect(third.status).toBe(429);
    expect(third.body.success).toBe(false);
  });

  it('protects admin feedback routes, supports filtering and moderation, and updates dashboard feedback analytics accurately', async () => {
    const { app, cookieHeader, med1, med2 } = await createAuthedApp();

    // Unauthenticated admin access blocked
    expect((await request(app).get('/api/v1/admin/feedback')).status).toBe(401);

    // Submit 3 feedback entries across two medicines
    const fb1 = (
      await request(app)
        .post(`/api/v1/public/medicines/${med1.qrCode.token}/feedback`)
        .send({ rating: 5, comment: 'Clear dosage guidance', language: 'en' })
    ).body.data.feedback;

    const fb2 = (
      await request(app)
        .post(`/api/v1/public/medicines/${med1.qrCode.token}/feedback`)
        .send({ rating: 4, comment: 'شرح ممتاز', language: 'ar' })
    ).body.data.feedback;

    const fb3 = (
      await request(app)
        .post(`/api/v1/public/medicines/${med2.qrCode.token}/feedback`)
        .send({ rating: 1, comment: 'Spam test', language: 'hi' })
    ).body.data.feedback;

    // Filter by medicineId
    const byMedRes = await request(app)
      .get(`/api/v1/admin/feedback?medicineId=${med1.id}`)
      .set('Cookie', cookieHeader);
    expect(byMedRes.status).toBe(200);
    expect(byMedRes.body.data.items).toHaveLength(2);
    expect(byMedRes.body.data.items[0].medicineName).toBe('Amoxicillin 500mg');

    // Filter by rating
    const byRatingRes = await request(app)
      .get('/api/v1/admin/feedback?rating=5')
      .set('Cookie', cookieHeader);
    expect(byRatingRes.status).toBe(200);
    expect(byRatingRes.body.data.items).toHaveLength(1);
    expect(byRatingRes.body.data.items[0].id).toBe(fb1.id);

    // Moderate fb2 -> reviewed, fb3 -> hidden
    const reviewRes = await request(app)
      .patch(`/api/v1/admin/feedback/${fb2.id}/status`)
      .set('Cookie', cookieHeader)
      .send({ status: 'reviewed' });
    expect(reviewRes.status).toBe(200);
    expect(reviewRes.body.data.feedback.status).toBe('reviewed');

    const hideRes = await request(app)
      .patch(`/api/v1/admin/feedback/${fb3.id}/status`)
      .set('Cookie', cookieHeader)
      .send({ status: 'hidden' });
    expect(hideRes.status).toBe(200);
    expect(hideRes.body.data.feedback.status).toBe('hidden');

    // Invalid moderation status rejected
    const badStatusRes = await request(app)
      .patch(`/api/v1/admin/feedback/${fb1.id}/status`)
      .set('Cookie', cookieHeader)
      .send({ status: 'approved' });
    expect(badStatusRes.status).toBe(400);

    // Dashboard analytics reflects exact non-hidden averages ((5+4)/2 = 4.5) and status counts
    const analyticsRes = await request(app)
      .get('/api/v1/admin/analytics')
      .set('Cookie', cookieHeader);
    expect(analyticsRes.status).toBe(200);
    expect(analyticsRes.body.data.feedback).toMatchObject({
      totalFeedback: 2,
      totalSubmissions: 3,
      pendingCount: 1,
      reviewedCount: 1,
      hiddenCount: 1,
      averageRating: 4.5,
      ratingDistribution: { 1: 0, 2: 0, 3: 0, 4: 1, 5: 1 },
    });
    expect(analyticsRes.body.data.feedback.recentFeedback).toHaveLength(3);

    // Hidden feedback is excluded from public summary for med2
    const med2Summary = await request(app).get(
      `/api/v1/public/medicines/${med2.qrCode.token}/feedback/summary`,
    );
    expect(med2Summary.status).toBe(200);
    expect(med2Summary.body.data).toEqual({
      totalFeedback: 0,
      averageRating: null,
      ratingDistribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
    });
  });
});
