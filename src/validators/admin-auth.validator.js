const { z } = require('zod');

const MAX_EMAIL_LENGTH = 254;
const MAX_PASSWORD_LENGTH = 128;
const MIN_PROVISION_PASSWORD_LENGTH = 12;

const normalizedEmailSchema = z
  .string({ error: 'Email is required' })
  .trim()
  .min(1, 'Email is required')
  .max(MAX_EMAIL_LENGTH, `Email must not exceed ${MAX_EMAIL_LENGTH} characters`)
  .transform((value) => value.toLowerCase())
  .pipe(z.email('Please provide a valid email address'));

const loginBodySchema = z.object({
  email: normalizedEmailSchema,
  password: z
    .string({ error: 'Password is required' })
    .min(1, 'Password is required')
    .max(
      MAX_PASSWORD_LENGTH,
      `Password must not exceed ${MAX_PASSWORD_LENGTH} characters`,
    ),
});

const strongPasswordSchema = z
  .string({ error: 'Password is required' })
  .min(
    MIN_PROVISION_PASSWORD_LENGTH,
    `Password must be at least ${MIN_PROVISION_PASSWORD_LENGTH} characters long`,
  )
  .max(
    MAX_PASSWORD_LENGTH,
    `Password must not exceed ${MAX_PASSWORD_LENGTH} characters`,
  )
  .refine((value) => /[A-Z]/.test(value), {
    message: 'Password must include at least one uppercase letter',
  })
  .refine((value) => /[a-z]/.test(value), {
    message: 'Password must include at least one lowercase letter',
  })
  .refine((value) => /[0-9]/.test(value), {
    message: 'Password must include at least one digit',
  })
  .refine((value) => /[^A-Za-z0-9\s]/.test(value), {
    message: 'Password must include at least one special character',
  });

const provisionAdminSchema = z.object({
  name: z
    .string({ error: 'Name is required' })
    .trim()
    .min(2, 'Name must be at least 2 characters long')
    .max(100, 'Name must not exceed 100 characters'),
  email: normalizedEmailSchema,
  password: strongPasswordSchema,
});

module.exports = {
  normalizedEmailSchema,
  loginBodySchema,
  strongPasswordSchema,
  provisionAdminSchema,
};
