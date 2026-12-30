const mongoose = require('mongoose');

const { Schema } = mongoose;

function stripSensitiveFields(_doc, ret) {
  delete ret.passwordHash;
  delete ret.tokenVersion;
  delete ret.__v;
  return ret;
}

const adminSchema = new Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 100,
    },
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      maxlength: 254,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    isActive: {
      type: Boolean,
      required: true,
      default: true,
    },
    tokenVersion: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
      select: false,
    },
    lastLoginAt: {
      type: Date,
      default: null,
    },
  },
  {
    collection: 'admins',
    timestamps: true,
    toJSON: { transform: stripSensitiveFields },
    toObject: { transform: stripSensitiveFields },
  },
);

adminSchema.index({ email: 1 }, { unique: true });

adminSchema.pre('save', function () {
  if (
    !this.isNew &&
    (this.isModified('passwordHash') ||
      (this.isModified('isActive') && !this.isActive))
  ) {
    this.tokenVersion = (this.tokenVersion ?? 0) + 1;
  }
});

const Admin = mongoose.models.Admin || mongoose.model('Admin', adminSchema);

function toSafeAdmin(doc) {
  return {
    id: doc._id ? doc._id.toString() : String(doc.id),
    name: doc.name,
    email: doc.email,
    isActive: Boolean(doc.isActive),
    lastLoginAt: doc.lastLoginAt
      ? new Date(doc.lastLoginAt).toISOString()
      : null,
    createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : null,
    updatedAt: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : null,
  };
}

module.exports = {
  Admin,
  adminSchema,
  toSafeAdmin,
};
