const { Router } = require('express');
const { createMedicineController } = require('../controllers/medicine.controller');
const { createRateLimiter } = require('../middlewares/rate-limit.middleware');
const { uploadSingleMedicineImage } = require('../middlewares/upload.middleware');
const { validateRequest } = require('../middlewares/validate.middleware');
const {
  createMedicineBodySchema,
  listMedicinesQuerySchema,
  medicineAudioLangParamSchema,
  medicineIdParamSchema,
  translateMedicineBodySchema,
  updateMedicineBodySchema,
} = require('../validators/medicine.validator');

const EXPENSIVE_ROUTE_WINDOW_MS = 15 * 60 * 1000;
const DEFAULT_TRANSLATE_MAX = 30;
const DEFAULT_AUDIO_RETRY_MAX = 25;
const DEFAULT_IMAGE_UPLOAD_MAX = 30;

function createMedicineRouter({
  config,
  logger,
  requireAdminAuth,
  deps = {},
  rateLimits = {},
}) {
  const router = Router();
  const controller = createMedicineController(config, { logger, ...deps });

  const translateLimiter = createRateLimiter({
    windowMs: rateLimits.windowMs ?? EXPENSIVE_ROUTE_WINDOW_MS,
    max: rateLimits.translateMax ?? DEFAULT_TRANSLATE_MAX,
    message: 'Too many translation requests. Please wait before trying again.',
  });

  const audioRetryLimiter = createRateLimiter({
    windowMs: rateLimits.windowMs ?? EXPENSIVE_ROUTE_WINDOW_MS,
    max: rateLimits.audioRetryMax ?? DEFAULT_AUDIO_RETRY_MAX,
    message: 'Too many audio generation requests. Please wait before trying again.',
  });

  const imageUploadLimiter = createRateLimiter({
    windowMs: rateLimits.windowMs ?? EXPENSIVE_ROUTE_WINDOW_MS,
    max: rateLimits.imageUploadMax ?? DEFAULT_IMAGE_UPLOAD_MAX,
    message: 'Too many image upload requests. Please wait before trying again.',
  });

  router.use(requireAdminAuth);

  router.post(
    '/translate',
    translateLimiter,
    validateRequest({ body: translateMedicineBodySchema }),
    controller.translateMedicine,
  );

  router.post(
    '/image',
    imageUploadLimiter,
    uploadSingleMedicineImage,
    controller.uploadStandaloneMedicineImage,
  );

  router.post(
    '/',
    validateRequest({ body: createMedicineBodySchema }),
    controller.createMedicine,
  );

  router.get(
    '/',
    validateRequest({ query: listMedicinesQuerySchema }),
    controller.getAllMedicines,
  );

  router.get(
    '/:id/qr',
    validateRequest({ params: medicineIdParamSchema }),
    controller.getMedicineQrCode,
  );

  router.post(
    '/:id/image',
    imageUploadLimiter,
    validateRequest({ params: medicineIdParamSchema }),
    uploadSingleMedicineImage,
    controller.uploadOrReplaceMedicineImage,
  );

  router.put(
    '/:id/image',
    imageUploadLimiter,
    validateRequest({ params: medicineIdParamSchema }),
    uploadSingleMedicineImage,
    controller.uploadOrReplaceMedicineImage,
  );

  router.delete(
    '/:id/image',
    validateRequest({ params: medicineIdParamSchema }),
    controller.deleteMedicineImage,
  );

  router.post(
    '/:id/audio/:lang/retry',
    audioRetryLimiter,
    validateRequest({ params: medicineAudioLangParamSchema }),
    controller.retryMedicineAudio,
  );

  router.get(
    '/:id',
    validateRequest({ params: medicineIdParamSchema }),
    controller.getMedicineById,
  );

  router.put(
    '/:id',
    validateRequest({
      params: medicineIdParamSchema,
      body: updateMedicineBodySchema,
    }),
    controller.updateMedicine,
  );

  router.patch(
    '/:id',
    validateRequest({
      params: medicineIdParamSchema,
      body: updateMedicineBodySchema,
    }),
    controller.updateMedicine,
  );

  router.delete(
    '/:id',
    validateRequest({ params: medicineIdParamSchema }),
    controller.deleteMedicine,
  );

  return router;
}

module.exports = { createMedicineRouter };
