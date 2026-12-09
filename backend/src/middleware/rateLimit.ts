import rateLimit from 'express-rate-limit';
import { isTest } from '../config/env';

const make = (windowMs: number, limit: number) =>
  rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skip: () => isTest,
    handler: (_req, res) =>
      res.status(429).json({ error: { code: 'RATE_LIMITED', message: 'Too many requests, please slow down' } }),
  });

export const globalLimiter = make(60_000, 300);
export const authLimiter = make(15 * 60_000, 30);
export const writeLimiter = make(60_000, 60);
