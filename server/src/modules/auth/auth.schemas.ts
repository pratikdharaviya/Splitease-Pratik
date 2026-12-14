import { CURRENCY_CODES } from '@spliteasy/shared';
import { z } from 'zod';

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters.').max(80),
  email: z.string().trim().toLowerCase().email('Enter a valid email address.').max(160),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters.')
    .max(128, 'Password is too long.'),
  defaultCurrency: z.enum(CURRENCY_CODES).optional(),
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email address.'),
  password: z.string().min(1, 'Password is required.'),
});

const upiIdSchema = z
  .string()
  .trim()
  .max(100)
  .refine(
    (value) => value === '' || /^[a-zA-Z0-9._-]{2,64}@[a-zA-Z0-9]{2,32}$/.test(value),
    'Enter a valid UPI ID (for example: name@okicici) or leave blank.',
  );

export const updateProfileSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters.').max(80).optional(),
  defaultCurrency: z.enum(CURRENCY_CODES).optional(),
  upiId: upiIdSchema.optional(),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required.'),
  newPassword: z
    .string()
    .min(8, 'New password must be at least 8 characters.')
    .max(128, 'Password is too long.'),
});
