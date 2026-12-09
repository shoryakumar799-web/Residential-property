import { Prisma } from '@prisma/client';
import type { ErrorRequestHandler, RequestHandler } from 'express';
import multer from 'multer';
import { ZodError } from 'zod';
import { AppError } from '../lib/errors';
import { logger } from '../lib/logger';

export const notFoundHandler: RequestHandler = (req, res) => {
  res.status(404).json({ error: { code: 'NOT_FOUND', message: `Route not found: ${req.method} ${req.path}` } });
};

export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  const send = (status: number, code: string, message: string, details?: unknown) =>
    res.status(status).json({ error: { code, message, ...(details !== undefined ? { details } : {}) } });

  if (err instanceof AppError) return send(err.status, err.code, err.message, err.details);
  if (err instanceof ZodError)
    return send(400, 'VALIDATION_ERROR', 'Request validation failed', err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })));
  if (err instanceof multer.MulterError)
    return send(err.code === 'LIMIT_FILE_SIZE' ? 413 : 400, 'UPLOAD_ERROR', err.message);
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') return send(409, 'CONFLICT', 'A record with these values already exists');
    if (err.code === 'P2025') return send(404, 'NOT_FOUND', 'Resource not found');
    if (err.code === 'P2034') return send(409, 'CONFLICT', 'Concurrent update detected, please retry');
    if (err.code === 'P2003') return send(400, 'BAD_REQUEST', 'Referenced record does not exist');
  }
  if (err?.type === 'entity.parse.failed') return send(400, 'BAD_REQUEST', 'Malformed JSON body');
  if (err?.type === 'entity.too.large') return send(413, 'PAYLOAD_TOO_LARGE', 'Request body too large');

  logger.error({ err, path: req.path }, 'unhandled error');
  return send(500, 'INTERNAL', 'Something went wrong');
};
