const { z } = require('zod');
const {
  DEFAULT_LANGUAGE,
  SUPPORTED_LANGUAGES,
} = require('../utils/languages');

const qrTokenParamSchema = z.object({
  qrToken: z
    .string({ error: 'QR token is required' })
    .trim()
    .min(8, 'Invalid QR token')
    .max(128, 'Invalid QR token')
    .regex(/^[A-Za-z0-9_-]+$/, 'Invalid QR token format'),
});

const publicLanguageQuerySchema = z.object({
  lang: z.enum(SUPPORTED_LANGUAGES).optional().default(DEFAULT_LANGUAGE),
});

const analyticsQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(50).optional().default(10),
});

module.exports = {
  qrTokenParamSchema,
  publicLanguageQuerySchema,
  analyticsQuerySchema,
};
