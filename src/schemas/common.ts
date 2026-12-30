import { z } from 'zod';

/**
 * Reusable Zod primitives for consistent clinical form validation messages.
 */
export const requiredTrimmedString = (fieldLabel: string) =>
  z.string().trim().min(1, `${fieldLabel} is required.`);

export const workEmailSchema = requiredTrimmedString('Work email').pipe(
  z.email('Enter a valid work email address.')
);

export const nonEmptyPasswordSchema = z
  .string()
  .min(1, 'Password is required.');
