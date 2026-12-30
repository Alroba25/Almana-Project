const { Feedback, toAdminFeedback } = require('../models/Feedback');
const { Medicine } = require('../models/Medicine');
const { ScanEvent } = require('../models/ScanEvent');
const { asyncHandler } = require('../utils/asyncHandler');
const { SUPPORTED_LANGUAGES } = require('../utils/languages');
const { sendSuccess } = require('../utils/response');
const { summarizeFeedbackRows } = require('./feedback.controller');

function withLean(query) {
  return typeof query?.lean === 'function' ? query.lean() : query;
}

function createAnalyticsController(deps = {}) {
  const MedicineModel = deps.MedicineModel || Medicine;
  const ScanEventModel = deps.ScanEventModel || ScanEvent;
  const FeedbackModel = deps.FeedbackModel || Feedback;

  return {
    getAnalytics: asyncHandler(async (req, res) => {
      const limit = req.validated?.query?.limit ?? 10;

      const [
        totalMedicines,
        activeMedicines,
        totalScans,
        medicinesList,
        perMedicineCounts,
        languageCounts,
        recentScanDocs,
        feedbackRatingRows,
        feedbackStatusRows,
        recentFeedbackDocs,
      ] = await Promise.all([
        MedicineModel.countDocuments().exec(),
        MedicineModel.countDocuments({ isActive: true }).exec(),
        ScanEventModel.countDocuments().exec(),
        withLean(MedicineModel.find({}, { name: 1, genericName: 1 })).exec(),
        ScanEventModel.aggregate([
          {
            $group: {
              _id: '$medicineId',
              scanCount: { $sum: 1 },
              lastScannedAt: { $max: '$scannedAt' },
            },
          },
        ]),
        ScanEventModel.aggregate([
          {
            $group: {
              _id: '$language',
              count: { $sum: 1 },
            },
          },
        ]),
        withLean(
          ScanEventModel.find()
            .sort({ scannedAt: -1 })
            .limit(limit)
            .populate('medicineId', 'name genericName'),
        ).exec(),
        FeedbackModel.aggregate([
          { $match: { status: { $ne: 'hidden' } } },
          { $group: { _id: '$rating', count: { $sum: 1 } } },
        ]),
        FeedbackModel.aggregate([
          { $group: { _id: '$status', count: { $sum: 1 } } },
        ]),
        withLean(
          FeedbackModel.find()
            .sort({ createdAt: -1 })
            .limit(limit)
            .populate('medicineId', 'name genericName'),
        ).exec(),
      ]);

      const scanStatsByMedicineId = new Map();
      for (const row of perMedicineCounts) {
        if (row._id) {
          scanStatsByMedicineId.set(row._id.toString(), {
            scanCount: row.scanCount,
            lastScannedAt: row.lastScannedAt
              ? new Date(row.lastScannedAt).toISOString()
              : null,
          });
        }
      }

      const scansPerMedicine = medicinesList
        .map((med) => {
          const id = med._id.toString();
          const stats = scanStatsByMedicineId.get(id);
          return {
            medicineId: id,
            medicineName: med.name,
            genericName: med.genericName,
            scanCount: stats?.scanCount ?? 0,
            lastScannedAt: stats?.lastScannedAt ?? null,
          };
        })
        .sort((a, b) => b.scanCount - a.scanCount);

      const scansByLanguage = {};
      for (const lang of SUPPORTED_LANGUAGES) {
        scansByLanguage[lang] = 0;
      }
      for (const row of languageCounts) {
        if (typeof row._id === 'string' && row._id in scansByLanguage) {
          scansByLanguage[row._id] = row.count;
        }
      }

      const recentScans = recentScanDocs.map((event) => {
        const med =
          event.medicineId && typeof event.medicineId === 'object'
            ? event.medicineId
            : null;
        return {
          id: event._id.toString(),
          medicineId: med?._id
            ? med._id.toString()
            : event.medicineId
              ? String(event.medicineId)
              : null,
          medicineName: med?.name ?? 'Deleted Medicine',
          language: event.language,
          scannedAt: event.scannedAt
            ? new Date(event.scannedAt).toISOString()
            : null,
        };
      });

      const feedbackRatingSummary = summarizeFeedbackRows(feedbackRatingRows);
      const feedbackStatusCounts = { pending: 0, reviewed: 0, hidden: 0 };
      for (const row of feedbackStatusRows) {
        if (typeof row._id === 'string' && row._id in feedbackStatusCounts) {
          feedbackStatusCounts[row._id] = Number(row.count || 0);
        }
      }
      const totalSubmissions =
        feedbackStatusCounts.pending +
        feedbackStatusCounts.reviewed +
        feedbackStatusCounts.hidden;

      sendSuccess(res, {
        message: 'Analytics retrieved successfully',
        data: {
          summary: {
            totalMedicines,
            activeMedicines,
            totalScans,
          },
          scansByLanguage,
          scansPerMedicine,
          recentScans,
          feedback: {
            totalFeedback: feedbackRatingSummary.totalFeedback,
            totalSubmissions,
            pendingCount: feedbackStatusCounts.pending,
            reviewedCount: feedbackStatusCounts.reviewed,
            hiddenCount: feedbackStatusCounts.hidden,
            averageRating: feedbackRatingSummary.averageRating,
            ratingDistribution: feedbackRatingSummary.ratingDistribution,
            recentFeedback: recentFeedbackDocs.map(toAdminFeedback),
          },
        },
      });
    }),
  };
}

module.exports = { createAnalyticsController };
