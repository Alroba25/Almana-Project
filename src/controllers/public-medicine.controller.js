const {
  Medicine,
  normalizeSourceLanguage,
  normalizeSupportedLanguages,
  toPublicMedicine,
} = require('../models/Medicine');
const { ScanEvent } = require('../models/ScanEvent');
const { ApiError } = require('../utils/ApiError');
const { asyncHandler } = require('../utils/asyncHandler');
const { DEFAULT_LANGUAGE } = require('../utils/languages');
const { sendSuccess } = require('../utils/response');

function createPublicMedicineController(deps = {}) {
  const MedicineModel = deps.MedicineModel || Medicine;
  const ScanEventModel = deps.ScanEventModel || ScanEvent;

  return {
    getPublicMedicineByQr: asyncHandler(async (req, res) => {
      const { qrToken } = req.validated?.params ?? req.params;
      const requestedLanguage = req.validated?.query?.lang ?? DEFAULT_LANGUAGE;

      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');

      const findQuery = MedicineModel.findOne({
        'qrCode.token': qrToken,
        isActive: true,
      });
      const medicine = await (typeof findQuery?.lean === 'function'
        ? findQuery.lean()
        : findQuery
      ).exec();

      if (!medicine) {
        throw ApiError.notFound('Medicine not found');
      }

      const publicPayload = toPublicMedicine(medicine, requestedLanguage);
      const supportedLanguages = normalizeSupportedLanguages(
        medicine.supportedLanguages,
        normalizeSourceLanguage(medicine.sourceLanguage),
      );
      const trackedLanguage = supportedLanguages.includes(requestedLanguage)
        ? requestedLanguage
        : publicPayload.language;

      await ScanEventModel.create({
        medicineId: medicine._id,
        language: trackedLanguage,
        scannedAt: new Date(),
      });

      sendSuccess(res, {
        message: 'Medicine information retrieved successfully',
        data: publicPayload,
      });
    }),
  };
}

module.exports = { createPublicMedicineController };
