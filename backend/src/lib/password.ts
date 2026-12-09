import argon2 from 'argon2';
import { z } from 'zod';

export const passwordSchema = z
  .string()
  .min(10, 'Password must be at least 10 characters')
  .max(128)
  .refine((p) => /[A-Za-z]/.test(p) && /\d/.test(p), 'Password must contain letters and numbers');

const opts = { type: argon2.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 } as const;
export const hashPassword = (p: string) => argon2.hash(p, opts);
export const verifyPassword = (hash: string, p: string) => argon2.verify(hash, p).catch(() => false);

let dummy: Promise<string> | undefined;
/** Verifies against a throwaway hash so unknown-email logins take as long as real ones. */
export const burnPasswordCheck = async (p: string) => {
  const d = (dummy ??= hashPassword('dummy-password-1'));
  await verifyPassword(await d, p);
};
