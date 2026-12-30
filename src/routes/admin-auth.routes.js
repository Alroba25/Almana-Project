const { Router } = require('express');
const { createAdminAuthController } = require('../controllers/admin-auth.controller');
const { createRateLimiter } = require('../middlewares/rate-limit.middleware');
const { validateRequest } = require('../middlewares/validate.middleware');
const { loginBodySchema } = require('../validators/admin-auth.validator');

const DEFAULT_LOGIN_WINDOW_MS = 15 * 60 * 1000;
const DEFAULT_LOGIN_MAX = 10;

function createAdminAuthRouter({
  config,
  logger,
  requireAdminAuth,
  deps = {},
  rateLimits = {},
}) {
  const router = Router();
  const controller = createAdminAuthController(config, logger, deps);

  const loginLimiter = createRateLimiter({
    windowMs: rateLimits.loginWindowMs ?? DEFAULT_LOGIN_WINDOW_MS,
    max: rateLimits.loginMax ?? DEFAULT_LOGIN_MAX,
    message: 'Too many login attempts, please try again later',
  });

  router.post(
    '/login',
    loginLimiter,
    validateRequest({ body: loginBodySchema }),
    controller.login,
  );

  router.post('/logout', controller.logout);

  router.get('/me', requireAdminAuth, controller.me);

  return router;
}

module.exports = { createAdminAuthRouter };
