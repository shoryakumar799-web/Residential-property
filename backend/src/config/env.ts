import 'dotenv/config';
import { z } from 'zod';

const schema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().default(4000),
    DATABASE_URL: z.string().min(1),
    JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET must be at least 32 characters'),
    ACCESS_TOKEN_TTL_MIN: z.coerce.number().default(15),
    REFRESH_TOKEN_TTL_DAYS: z.coerce.number().default(30),
    APP_URL: z.string().url().default('http://localhost:3000'),
    CORS_ORIGINS: z.string().default('http://localhost:3000'),
    TRUST_PROXY: z.coerce.number().default(0),
    SMTP_HOST: z.string().optional(),
    SMTP_PORT: z.coerce.number().default(587),
    SMTP_USER: z.string().optional(),
    SMTP_PASS: z.string().optional(),
    MAIL_FROM: z.string().default('StayNest <no-reply@staynest.local>'),
    MSG91_AUTH_KEY: z.string().optional(),
    MSG91_TEMPLATE_ID: z.string().optional(),
    SEED_ADMIN_EMAIL: z.preprocess((v) => (v === '' ? undefined : v), z.string().email().optional()),
    SEED_ADMIN_PASSWORD: z.preprocess((v) => (v === '' ? undefined : v), z.string().min(16).optional()),
    PAYMENT_PROVIDER: z.enum(['razorpay', 'mock']).default('mock'),
    RAZORPAY_KEY_ID: z.string().default('rzp_test_mock'),
    RAZORPAY_KEY_SECRET: z.string().default('mock_key_secret'),
    RAZORPAY_WEBHOOK_SECRET: z.string().default('mock_webhook_secret'),
    UPLOAD_DIR: z.string().default('./uploads'),
  })
  .superRefine((e, ctx) => {
    if (e.NODE_ENV !== 'production') return;
    const bad = (path: string, message: string) => ctx.addIssue({ code: 'custom', path: [path], message });
    if (e.PAYMENT_PROVIDER === 'mock') bad('PAYMENT_PROVIDER', 'mock payments are not allowed in production');
    if (e.RAZORPAY_KEY_SECRET === 'mock_key_secret') bad('RAZORPAY_KEY_SECRET', 'must be set in production');
    if (e.RAZORPAY_WEBHOOK_SECRET === 'mock_webhook_secret') bad('RAZORPAY_WEBHOOK_SECRET', 'must be set in production');
    if (!e.SMTP_HOST) bad('SMTP_HOST', 'SMTP is required in production');
    if (!e.MSG91_AUTH_KEY) bad('MSG91_AUTH_KEY', 'MSG91 phone OTP is required in production');
    if (!e.MSG91_TEMPLATE_ID) bad('MSG91_TEMPLATE_ID', 'MSG91 phone OTP is required in production');
    if (!e.SEED_ADMIN_EMAIL) bad('SEED_ADMIN_EMAIL', 'a single administrator email is required in production');
    if (!e.SEED_ADMIN_PASSWORD) bad('SEED_ADMIN_PASSWORD', 'a strong administrator password is required in production');
  });

export const env = schema.parse(process.env);
export const isProd = env.NODE_ENV === 'production';
export const isTest = env.NODE_ENV === 'test';
