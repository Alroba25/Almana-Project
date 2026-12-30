const { Router } = require('express');
const { createAnalyticsController } = require('../controllers/analytics.controller');
const { validateRequest } = require('../middlewares/validate.middleware');
const { analyticsQuerySchema } = require('../validators/public-medicine.validator');

function createAnalyticsRouter({ requireAdminAuth, deps = {} }) {
  const router = Router();
  const controller = createAnalyticsController(deps);

  router.use(requireAdminAuth);

  router.get(
    '/',
    validateRequest({ query: analyticsQuerySchema }),
    controller.getAnalytics,
  );

  return router;
}

module.exports = { createAnalyticsRouter };
