import { z } from 'zod';
import { nonEmptyPasswordSchema, workEmailSchema } from './common';

export const loginFormSchema = z.object({
  email: workEmailSchema,
  password: nonEmptyPasswordSchema,
});

export type LoginFormValues = z.infer<typeof loginFormSchema>;
