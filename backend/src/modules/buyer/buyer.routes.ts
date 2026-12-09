import { Router } from 'express';
import { InquiryStatus, ReportReason, VisitStatus } from '@prisma/client';
import { z } from 'zod';
import { ctxOf } from '../../lib/audit';
import { ah, created, ok, param } from '../../lib/http';
import { idParam, paginationQuery, type Pagination } from '../../lib/pagination';
import { authenticate, me, requireVerifiedPhone } from '../../middleware/auth';
import { writeLimiter } from '../../middleware/rateLimit';
import { bodyOf, queryOf, validate } from '../../middleware/validate';
import * as svc from './buyer.service';

/** Mounted at the API root; every path is absolute. */
export const buyerRouter = Router();
const verified = [authenticate, requireVerifiedPhone];
const phone = z.string().trim().regex(/^\+?[0-9]{10,14}$/);

buyerRouter.post('/properties/:id/favorite', authenticate, validate({ params: idParam }), ah(async (req, res) => {
  await svc.addFavorite(me(req), param(req, 'id'));
  ok(res, { favorited: true });
}));
buyerRouter.delete('/properties/:id/favorite', authenticate, validate({ params: idParam }), ah(async (req, res) => {
  await svc.removeFavorite(me(req), param(req, 'id'));
  res.status(204).end();
}));
buyerRouter.get('/me/favorites', authenticate, validate({ query: paginationQuery }), ah(async (req, res) => {
  const { items, meta } = await svc.listFavorites(me(req), queryOf<Pagination>(req));
  ok(res, items, meta);
}));

buyerRouter.post('/properties/:id/inquiries', ...verified, writeLimiter,
  validate({ params: idParam, body: z.object({ message: z.string().trim().min(10).max(1000), contactPhone: phone.optional() }).strict() }),
  ah(async (req, res) => created(res, await svc.createInquiry(me(req), param(req, 'id'), bodyOf(req), ctxOf(req)))));
buyerRouter.get('/me/inquiries', authenticate, validate({ query: paginationQuery.extend({ status: z.nativeEnum(InquiryStatus).optional() }) }), ah(async (req, res) => {
  const { items, meta } = await svc.listMyInquiries(me(req), queryOf(req));
  ok(res, items, meta);
}));

buyerRouter.post('/properties/:id/visits', ...verified, writeLimiter,
  validate({ params: idParam, body: z.object({ scheduledAt: z.coerce.date(), note: z.string().trim().max(500).optional(), inquiryId: z.string().uuid().optional() }).strict() }),
  ah(async (req, res) => created(res, await svc.scheduleVisit(me(req), param(req, 'id'), bodyOf(req), ctxOf(req)))));
buyerRouter.get('/me/visits', authenticate, validate({ query: paginationQuery.extend({ status: z.nativeEnum(VisitStatus).optional() }) }), ah(async (req, res) => {
  const { items, meta } = await svc.listMyVisits(me(req), queryOf(req));
  ok(res, items, meta);
}));
buyerRouter.post('/me/visits/:id/cancel', authenticate, validate({ params: idParam }), ah(async (req, res) => {
  await svc.cancelMyVisit(me(req), param(req, 'id'), ctxOf(req));
  ok(res, { status: 'CANCELLED' });
}));

buyerRouter.get('/properties/:id/reviews', validate({ params: idParam, query: paginationQuery }), ah(async (req, res) => {
  const { items, meta } = await svc.listReviews(param(req, 'id'), queryOf<Pagination>(req));
  ok(res, items, meta);
}));
buyerRouter.post('/properties/:id/reviews', ...verified,
  validate({ params: idParam, body: z.object({ rating: z.number().int().min(1).max(5), comment: z.string().trim().max(1500).optional() }).strict() }),
  ah(async (req, res) => created(res, await svc.createReview(me(req), param(req, 'id'), bodyOf(req), ctxOf(req)))));

buyerRouter.post('/reports', ...verified, writeLimiter,
  validate({
    body: z.object({
      propertyId: z.string().uuid().optional(),
      reportedUserId: z.string().uuid().optional(),
      reason: z.nativeEnum(ReportReason),
      description: z.string().trim().min(10).max(2000),
    }).strict().refine((b) => b.propertyId || b.reportedUserId, 'propertyId or reportedUserId is required'),
  }),
  ah(async (req, res) => created(res, await svc.createReport(me(req), bodyOf(req), ctxOf(req)))));
