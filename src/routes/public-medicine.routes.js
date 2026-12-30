const { Router } = require('express');
const { createFeedbackController } = require('../controllers/feedback.controller');
const {
  createPublicMedicineController,
} = require('../controllers/public-medicine.controller');
const { createRateLimiter } = require('../middlewares/rate-limit.middleware');
const { validateRequest } = require('../middlewares/validate.middleware');
const { createPublicFeedbackSchema } = require('../validators/feedback.validator');
const {
  publicLanguageQuerySchema,
  qrTokenParamSchema,
} = require('../validators/public-medicine.validator');

const DEFAULT_FEEDBACK_WINDOW_MS = 15 * 60 * 1000;
const DEFAULT_FEEDBACK_MAX_SUBMISSIONS = 10;

function createPublicMedicineRouter({ deps = {}, feedbackRateLimits = {} } = {}) {
  const router = Router();
  const medicineController = createPublicMedicineController(deps);
  const feedbackController = createFeedbackController(deps);

  const feedbackSubmitLimiter = createRateLimiter({
    windowMs: feedbackRateLimits.windowMs ?? DEFAULT_FEEDBACK_WINDOW_MS,
    max: feedbackRateLimits.max ?? DEFAULT_FEEDBACK_MAX_SUBMISSIONS,
    message: 'Too many feedback submissions. Please try again later.',
  });

  router.get(
    '/:qrToken',
    validateRequest({
      params: qrTokenParamSchema,
      query: publicLanguageQuerySchema,
    }),
    medicineController.getPublicMedicineByQr,
  );

  router.post(
    '/:qrToken/feedback',
    feedbackSubmitLimiter,
    validateRequest({
      params: qrTokenParamSchema,
      body: createPublicFeedbackSchema,
    }),
    feedbackController.submitPublicFeedback,
  );

  router.get(
    '/:qrToken/feedback/summary',
    validateRequest({
      params: qrTokenParamSchema,
    }),
    feedbackController.getPublicFeedbackSummary,
  );

  return router;
}

module.exports = { createPublicMedicineRouter };
