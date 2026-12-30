const mongoose = require('mongoose');
const {
  DEFAULT_LANGUAGE,
  SUPPORTED_LANGUAGES,
} = require('../utils/languages');

const { Schema } = mongoose;

const FEEDBACK_STATUSES = Object.freeze(['pending', 'reviewed', 'hidden']);

const feedbackSchema = new Schema(
  {
    medicineId: {
      type: Schema.Types.ObjectId,
      ref: 'Medicine',
      required: true,
    },
    rating: {
      type: Number,
      required: true,
      min: 1,
      max: 5,
      validate: {
        validator: Number.isInteger,
        message: 'Rating must be an integer between 1 and 5',
      },
    },
    comment: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: '',
    },
    language: {
      type: String,
      enum: SUPPORTED_LANGUAGES,
      required: true,
      default: DEFAULT_LANGUAGE,
    },
    status: {
      type: String,
      enum: FEEDBACK_STATUSES,
      required: true,
      default: 'pending',
    },
  },
  {
    collection: 'feedback',
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.__v;
        return ret;
      },
    },
  },
);

feedbackSchema.index({ medicineId: 1, createdAt: -1 });
feedbackSchema.index({ status: 1, createdAt: -1 });
feedbackSchema.index({ rating: 1, createdAt: -1 });
feedbackSchema.index({ createdAt: -1 });

function toPublicFeedbackReceipt(doc) {
  return {
    id: doc._id.toString(),
    rating: doc.rating,
    language: doc.language,
    createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : null,
  };
}

function toAdminFeedback(doc) {
  const med =
    doc.medicineId && typeof doc.medicineId === 'object' && doc.medicineId._id
      ? doc.medicineId
      : null;

  return {
    id: doc._id.toString(),
    medicineId: med
      ? med._id.toString()
      : doc.medicineId
        ? String(doc.medicineId)
        : null,
    medicineName: med?.name ?? 'Deleted Medicine',
    medicineGenericName: med?.genericName ?? null,
    rating: doc.rating,
    comment: doc.comment ?? '',
    language: doc.language,
    status: doc.status ?? 'pending',
    createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : null,
    updatedAt: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : null,
  };
}

const Feedback =
  mongoose.models.Feedback || mongoose.model('Feedback', feedbackSchema);

module.exports = {
  FEEDBACK_STATUSES,
  Feedback,
  feedbackSchema,
  toPublicFeedbackReceipt,
  toAdminFeedback,
};
