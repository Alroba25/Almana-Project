const { Router } = require('express');
const { createFeedbackController } = require('../controllers/feedback.controller');
const { validateRequest } = require('../middlewares/validate.middleware');
const {
  feedbackIdParamSchema,
  listAdminFeedbackQuerySchema,
  updateFeedbackStatusSchema,
} = require('../validators/feedback.validator');

function createAdminFeedbackRouter({ requireAdminAuth, deps = {} }) {
  const router = Router();
  const controller = createFeedbackController(deps);

  router.use(requireAdminAuth);

  router.get(
    '/',
    validateRequest({ query: listAdminFeedbackQuerySchema }),
    controller.listAdminFeedback,
  );

  router.patch(
    '/:id/status',
    validateRequest({
      params: feedbackIdParamSchema,
      body: updateFeedbackStatusSchema,
    }),
    controller.updateFeedbackStatus,
  );

  return router;
}

module.exports = { createAdminFeedbackRouter };
