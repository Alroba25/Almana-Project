const {
  Feedback,
  toAdminFeedback,
  toPublicFeedbackReceipt,
} = require('../models/Feedback');
const { Medicine } = require('../models/Medicine');
const { ApiError } = require('../utils/ApiError');
const { asyncHandler } = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');

function buildEmptyRatingDistribution() {
  return { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
}

function summarizeFeedbackRows(ratingRows) {
  const ratingDistribution = buildEmptyRatingDistribution();
  let totalFeedback = 0;
  let weightedSum = 0;

  for (const row of ratingRows) {
    const star = Number(row._id);
    const count = Number(row.count || 0);
    if (Number.isInteger(star) && star >= 1 && star <= 5 && count > 0) {
      ratingDistribution[star] = count;
      totalFeedback += count;
      weightedSum += star * count;
    }
  }

  const averageRating =
    totalFeedback > 0
      ? Math.round((weightedSum / totalFeedback) * 100) / 100
      : null;

  return {
    totalFeedback,
    averageRating,
    ratingDistribution,
  };
}

function withLean(query) {
  return typeof query?.lean === 'function' ? query.lean() : query;
}

function createFeedbackController(deps = {}) {
  const MedicineModel = deps.MedicineModel || Medicine;
  const FeedbackModel = deps.FeedbackModel || Feedback;

  return {
    /**
     * Public: Submit patient feedback for an active medicine identified by QR token.
     */
    submitPublicFeedback: asyncHandler(async (req, res) => {
      const { qrToken } = req.validated?.params ?? req.params;
      const { rating, comment, language } = req.validated?.body ?? req.body;

      const medQuery = MedicineModel.findOne({
        'qrCode.token': qrToken,
        isActive: true,
      });
      const medicine = await withLean(
        typeof medQuery?.select === 'function' ? medQuery.select('_id') : medQuery,
      ).exec();

      if (!medicine) {
        throw ApiError.notFound('Medicine not found');
      }

      const created = await FeedbackModel.create({
        medicineId: medicine._id,
        rating,
        comment,
        language,
        status: 'pending',
      });

      sendSuccess(res, {
        statusCode: 201,
        message: 'Thank you for your feedback',
        data: {
          feedback: toPublicFeedbackReceipt(created),
        },
      });
    }),

    /**
     * Public: Aggregated feedback statistics for a medicine (non-hidden only; never exposes moderation details).
     */
    getPublicFeedbackSummary: asyncHandler(async (req, res) => {
      const { qrToken } = req.validated?.params ?? req.params;

      const medQuery = MedicineModel.findOne({
        'qrCode.token': qrToken,
        isActive: true,
      });
      const medicine = await withLean(
        typeof medQuery?.select === 'function' ? medQuery.select('_id') : medQuery,
      ).exec();

      if (!medicine) {
        throw ApiError.notFound('Medicine not found');
      }

      const ratingRows = await FeedbackModel.aggregate([
        {
          $match: {
            medicineId: medicine._id,
            status: { $ne: 'hidden' },
          },
        },
        {
          $group: {
            _id: '$rating',
            count: { $sum: 1 },
          },
        },
      ]);

      const summary = summarizeFeedbackRows(ratingRows);

      sendSuccess(res, {
        message: 'Feedback summary retrieved successfully',
        data: summary,
      });
    }),

    /**
     * Admin: List and filter submitted feedback along with genuine aggregated stats.
     */
    listAdminFeedback: asyncHandler(async (req, res) => {
      const query = req.validated?.query ?? req.query ?? {};
      const page = Number(query.page) || 1;
      const limit = Number(query.limit) || 20;
      const skip = (page - 1) * limit;

      const filter = {};
      if (query.rating !== undefined) {
        filter.rating = Number(query.rating);
      }
      if (query.medicineId) {
        filter.medicineId = query.medicineId;
      }
      if (query.status) {
        filter.status = query.status;
      }
      if (query.language) {
        filter.language = query.language;
      }

      const [
        filteredTotal,
        docs,
        visibleRatingRows,
        statusRows,
      ] = await Promise.all([
        FeedbackModel.countDocuments(filter).exec(),
        withLean(
          FeedbackModel.find(filter)
            .sort({ createdAt: -1 })
            .skip(skip)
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
      ]);

      const ratingSummary = summarizeFeedbackRows(visibleRatingRows);
      const statusCounts = { pending: 0, reviewed: 0, hidden: 0 };
      for (const row of statusRows) {
        if (typeof row._id === 'string' && row._id in statusCounts) {
          statusCounts[row._id] = Number(row.count || 0);
        }
      }
      const totalSubmissions =
        statusCounts.pending + statusCounts.reviewed + statusCounts.hidden;

      sendSuccess(res, {
        message: 'Feedback retrieved successfully',
        data: {
          items: docs.map(toAdminFeedback),
          pagination: {
            page,
            limit,
            total: filteredTotal,
            totalPages: Math.max(1, Math.ceil(filteredTotal / limit)),
          },
          summary: {
            totalFeedback: ratingSummary.totalFeedback,
            totalSubmissions,
            averageRating: ratingSummary.averageRating,
            ratingDistribution: ratingSummary.ratingDistribution,
            pendingCount: statusCounts.pending,
            reviewedCount: statusCounts.reviewed,
            hiddenCount: statusCounts.hidden,
          },
        },
      });
    }),

    /**
     * Admin: Update feedback moderation status (pending | reviewed | hidden).
     */
    updateFeedbackStatus: asyncHandler(async (req, res) => {
      const { id } = req.validated?.params ?? req.params;
      const { status } = req.validated?.body ?? req.body;

      const doc = await FeedbackModel.findById(id)
        .populate('medicineId', 'name genericName')
        .exec();

      if (!doc) {
        throw ApiError.notFound('Feedback entry not found');
      }

      doc.status = status;
      await doc.save();

      sendSuccess(res, {
        message: 'Feedback status updated successfully',
        data: {
          feedback: toAdminFeedback(doc),
        },
      });
    }),
  };
}

module.exports = {
  buildEmptyRatingDistribution,
  summarizeFeedbackRows,
  createFeedbackController,
};
