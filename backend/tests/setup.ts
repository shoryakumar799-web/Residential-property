import 'dotenv/config';
import { vi } from 'vitest';

vi.mock('../src/lib/msg91', () => ({
  msg91OtpProvider: {
    assertConfigured: () => undefined,
    request: async () => undefined,
    verify: async (_phone: string, otp: string) => otp === '246810',
  },
}));

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL!;
process.env.JWT_ACCESS_SECRET = 'test-secret-test-secret-test-secret-123';
process.env.PAYMENT_PROVIDER = 'mock';
process.env.UPLOAD_DIR = './uploads-test';
process.env.SEED_ADMIN_EMAIL = 'admin@example.test';
process.env.SEED_ADMIN_PASSWORD = 'Test-Only-Admin-Password-123';
