const { Router } = require('express');
const databaseConfig = require('../config/database');
const { createRequireAdminAuth } = require('../middlewares/auth.middleware');
const {
  createAdminCsrfProtectionMiddleware,
} = require('../middlewares/security.middleware');
const { sendSuccess } = require('../utils/response');
const { createAdminAuthRouter } = require('./admin-auth.routes');
const { createAdminFeedbackRouter } = require('./admin-feedback.routes');
const { createAnalyticsRouter } = require('./analytics.routes');
const { createMedicineRouter } = require('./medicine.routes');
const { createPublicMedicineRouter } = require('./public-medicine.routes');

const API_VERSION = '1.0.0';

function createApiRouter(config, options = {}) {
  const router = Router();
  const deps = options.deps || {};
  const requireAdminAuth = createRequireAdminAuth(config, deps);
  const adminCsrfGuard = createAdminCsrfProtectionMiddleware(config);
  const isShuttingDown =
    typeof options.isShuttingDown === 'function'
      ? options.isShuttingDown
      : () => false;

  router.get('/', (_req, res) => {
    sendSuccess(res, {
      message: 'SmartMed QR API is running',
      data: {
        name: 'SmartMed QR Demo API',
        version: API_VERSION,
      },
    });
  });

  // Liveness probe (process responsive, no external dependency check)
  router.get('/live', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    sendSuccess(res, {
      message: 'SmartMed QR API is alive',
      data: {
        status: 'alive',
        uptimeSeconds: Math.round(process.uptime()),
        version: API_VERSION,
      },
    });
  });

  // Readiness probe (returns 503 during shutdown or DB disconnect)
  router.get('/ready', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const database = databaseConfig.getDatabaseStatus();
    const shuttingDown = isShuttingDown();
    const ready = !shuttingDown && databaseConfig.isDatabaseConnected();

    res.status(ready ? 200 : 503).json({
      success: ready,
      message: ready
        ? 'SmartMed QR API is ready'
        : shuttingDown
          ? 'SmartMed QR API is shutting down'
          : 'SmartMed QR API is not ready',
      data: {
        status: ready ? 'ready' : 'not_ready',
        shuttingDown,
        database,
        timestamp: new Date().toISOString(),
        version: API_VERSION,
      },
    });
  });

  router.get('/health', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const database = databaseConfig.getDatabaseStatus();
    const shuttingDown = isShuttingDown();
    const healthy = !shuttingDown && databaseConfig.isDatabaseConnected();

    res.status(healthy ? 200 : 503).json({
      success: healthy,
      message: healthy
        ? 'SmartMed QR API is healthy'
        : 'SmartMed QR API is degraded',
      data: {
        status: healthy ? 'ok' : 'degraded',
        environment: config.NODE_ENV,
        timestamp: new Date().toISOString(),
        uptimeSeconds: Math.round(process.uptime()),
        database,
        version: API_VERSION,
      },
    });
  });

  // Protect all Admin routes with CSRF Origin/Referer/Fetch-Metadata verification + no-store
  router.use('/admin', adminCsrfGuard);

  // Admin routes (kept strictly separate from public routes)
  router.use(
    '/admin/auth',
    createAdminAuthRouter({
      config,
      logger: options.logger,
      requireAdminAuth,
      deps,
      rateLimits: options.authRateLimits,
    }),
  );

  router.use(
    '/admin/medicines',
    createMedicineRouter({
      config,
      logger: options.logger,
      requireAdminAuth,
      deps,
      rateLimits: options.medicineRateLimits,
    }),
  );

  router.use(
    '/admin/analytics',
    createAnalyticsRouter({
      requireAdminAuth,
      deps,
    }),
  );

  router.use(
    '/admin/feedback',
    createAdminFeedbackRouter({
      requireAdminAuth,
      deps,
    }),
  );

  // Public Patient Portal routes (no authentication required)
  router.use(
    '/public/medicines',
    createPublicMedicineRouter({
      deps,
      feedbackRateLimits: options.feedbackRateLimits,
    }),
  );

  return router;
}

module.exports = {
  API_VERSION,
  createApiRouter,
};
