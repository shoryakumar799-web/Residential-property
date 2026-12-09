import { z } from 'zod';

const email = z.string().trim().toLowerCase().email().max(254);
const phone = z
  .string()
  .trim()
  .transform((value) => value.replace(/[\s().-]/g, ''))
  .refine((value) => /^\+?[0-9]{10,14}$/.test(value), 'Phone must be 10–14 digits, optional leading +');
export const loginSchema = z.object({ email, password: z.string().min(1).max(128) }).strict();
const otpIdentitySchema = z.object({
  purpose: z.enum(['login', 'register']),
  name: z.string().trim().min(2).max(100),
  email,
  phone,
  role: z.enum(['BUYER', 'SELLER']).optional(),
});
const roleRequired = { path: ['role'], message: 'A buyer or seller account type is required.' };
export const otpRequestSchema = otpIdentitySchema
  .strict()
  .refine((value) => value.purpose !== 'register' || !!value.role, roleRequired);
export const otpVerifySchema = otpIdentitySchema
  .extend({ otp: z.string().regex(/^\d{6}$/) })
  .strict()
  .refine((value) => value.purpose !== 'register' || !!value.role, roleRequired);
export const refreshSchema = z.object({ refreshToken: z.string().min(20).max(200).optional() }).strict();
export const updateMeSchema = z
  .object({ name: z.string().trim().min(2).max(100).optional() })
  .strict()
  .refine((o) => Object.keys(o).length > 0, 'At least one field is required');
