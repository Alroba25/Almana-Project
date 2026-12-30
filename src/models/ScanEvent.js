const mongoose = require('mongoose');
const {
  DEFAULT_LANGUAGE,
  SUPPORTED_LANGUAGES,
} = require('../utils/languages');

const { Schema } = mongoose;

const scanEventSchema = new Schema(
  {
    medicineId: {
      type: Schema.Types.ObjectId,
      ref: 'Medicine',
      required: true,
    },
    language: {
      type: String,
      enum: SUPPORTED_LANGUAGES,
      required: true,
      default: DEFAULT_LANGUAGE,
    },
    scannedAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
  },
  {
    collection: 'scanEvents',
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.__v;
        return ret;
      },
    },
  },
);

scanEventSchema.index({ medicineId: 1, scannedAt: -1 });
scanEventSchema.index({ scannedAt: -1 });

const ScanEvent =
  mongoose.models.ScanEvent || mongoose.model('ScanEvent', scanEventSchema);

module.exports = {
  ScanEvent,
  scanEventSchema,
};
