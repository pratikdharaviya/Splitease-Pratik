import dotenv from 'dotenv';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const envPath = path.resolve(__dirname, '../../.env');

if (existsSync(envPath)) {
  dotenv.config({ path: envPath, quiet: true });
} else {
  dotenv.config({ quiet: true });
}

const booleanFromEnv = z
  .union([z.boolean(), z.string()])
  .optional()
  .transform((value) => {
    if (typeof value === 'boolean') return value;
    if (typeof value === 'string') {
      return value.trim().toLowerCase() === 'true' || value.trim() === '1';
    }
    return false;
  });

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(5000),
    MONGO_URI: z.preprocess(
      (value) => (typeof value === 'string' ? value.trim() : ''),
      z
        .string()
        .min(
          1,
          'MONGO_URI is required. Copy server/.env.example to server/.env and add your MongoDB URI.',
        ),
    ),
    // Supports a single origin or comma-separated list of allowed frontend origins
    CLIENT_URL: z.string().min(1).default('http://localhost:5173'),
    JWT_SECRET: z
      .string()
      .min(
        16,
        'JWT_SECRET must be at least 16 characters. Copy server/.env.example to server/.env.',
      )
      .default('dev-only-change-this-secret-key'),
    JWT_EXPIRES_IN: z.string().default('7d'),

    // Dynamic production demo/preview controls
    DEMO_MODE: booleanFromEnv,
    DEMO_ACCOUNT_EMAIL: z.string().trim().toLowerCase().default('alex@spliteasy.demo'),
    DEMO_MAX_GROUPS: z.coerce.number().int().min(1).max(50).default(2),
    DEMO_MAX_EXPENSES_PER_GROUP: z.coerce.number().int().min(1).max(200).default(10),

    // Sales / contact details shown in the preview upgrade modal
    CONTACT_EMAIL: z.string().trim().default(''),
    CONTACT_URL: z.string().trim().default(''),
  })
  .superRefine((data, ctx) => {
    if (
      data.NODE_ENV === 'production' &&
      (data.JWT_SECRET === 'dev-only-change-this-secret-key' ||
        data.JWT_SECRET === 'replace-this-with-a-random-32-char-secret')
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['JWT_SECRET'],
        message: 'Replace the placeholder JWT_SECRET with a strong secret in production.',
      });
    }
  });

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const details = parsed.error.issues
    .map((issue) => `  - ${issue.path.join('.') || 'env'}: ${issue.message}`)
    .join('\n');

  console.error(
    `\nInvalid or missing environment configuration:\n${details}\n\nFix: copy server/.env.example to server/.env and update the values.\n`,
  );
  process.exit(1);
}

export const env = parsed.data;

export const allowedCorsOrigins = env.CLIENT_URL.split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);
