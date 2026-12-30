const { z } = require('zod');
const { FEEDBACK_STATUSES } = require('../models/Feedback');
const {
  DEFAULT_LANGUAGE,
  SUPPORTED_LANGUAGES,
} = require('../utils/languages');

const FEEDBACK_MAX_COMMENT_LENGTH = 1000;
const MONGO_OBJECT_ID_REGEX = /^[a-fA-F0-9]{24}$/;

// Reject obvious HTML/script injection attempts while permitting normal punctuation & medical characters
const UNSAFE_HTML_OR_SCRIPT_PATTERN =
  /<\s*\/?\s*(script|iframe|object|embed|style|svg|img|link|meta)\b|javascript\s*:|on[a-z]+\s*=/i;

function sanitizeFeedbackComment(rawValue) {
  if (typeof rawValue !== 'string') return '';
  return rawValue
    // Strip ASCII control characters except newline/tab
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    // Normalize excessive consecutive blank lines
    .replace(/\r\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

const createPublicFeedbackSchema = z
  .object({
    rating: z
      .number({ error: 'Rating must be an integer between 1 and 5' })
      .int('Rating must be a whole number from 1 to 5')
      .min(1, 'Rating must be at least 1')
      .max(5, 'Rating must be at most 5'),
    comment: z
      .string({ error: 'Comment must be text' })
      .max(
        FEEDBACK_MAX_COMMENT_LENGTH,
        `Comment must not exceed ${FEEDBACK_MAX_COMMENT_LENGTH} characters`,
      )
      .optional()
      .default('')
      .transform((value) => sanitizeFeedbackComment(value))
      .refine(
        (value) => !UNSAFE_HTML_OR_SCRIPT_PATTERN.test(value),
        'Comment contains unsupported markup or unsafe content',
      ),
    language: z
      .enum(SUPPORTED_LANGUAGES, { error: 'Unsupported feedback language' })
      .optional()
      .default(DEFAULT_LANGUAGE),
  })
  .strict();

const listAdminFeedbackQuerySchema = z.object({
  rating: z.coerce.number().int().min(1).max(5).optional(),
  medicineId: z
    .string()
    .trim()
    .regex(MONGO_OBJECT_ID_REGEX, 'Invalid medicine identifier')
    .optional(),
  status: z.enum(FEEDBACK_STATUSES).optional(),
  language: z.enum(SUPPORTED_LANGUAGES).optional(),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(50).optional().default(20),
});

const feedbackIdParamSchema = z.object({
  id: z
    .string({ error: 'Feedback identifier is required' })
    .trim()
    .regex(MONGO_OBJECT_ID_REGEX, 'Invalid feedback identifier'),
});

const updateFeedbackStatusSchema = z
  .object({
    status: z.enum(FEEDBACK_STATUSES, {
      error: 'Status must be pending, reviewed, or hidden',
    }),
  })
  .strict();

module.exports = {
  FEEDBACK_MAX_COMMENT_LENGTH,
  sanitizeFeedbackComment,
  createPublicFeedbackSchema,
  listAdminFeedbackQuerySchema,
  feedbackIdParamSchema,
  updateFeedbackStatusSchema,
};
