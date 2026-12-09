import { Router } from 'express';
import { ListingStatus, PaymentStatus, ReportStatus, ReviewState, Role, UserStatus, UserVerificationType, VerificationStatus } from '@prisma/client';
import { z } from 'zod';
import { ctxOf } from '../../lib/audit';
import { ah, created, ok, param } from '../../lib/http';
import { idParam, paginationQuery } from '../../lib/pagination';
import { authenticate, me, requireRole } from '../../middleware/auth';
import { bodyOf, queryOf, validate } from '../../middleware/validate';
import { rejectSchema } from '../properties/property.schemas';
import * as property from '../properties/property.service';
import * as svc from './admin.service';

export const adminRouter = Router();
adminRouter.use(authenticate, requireRole('ADMIN'));

const date = z.coerce.date();
const period = z.object({ from: date.optional(), to: date.optional() });
const defaults = (q: { from?: Date; to?: Date }) => ({ from: q.from ?? new Date(Date.now() - 30 * 86400_000), to: q.to ?? new Date() });
const note = z.string().trim().max(1000).optional();
const sendList = (res: Parameters<typeof ok>[0], r: { items: unknown; meta: unknown }) => ok(res, r.items, r.meta);

// users
adminRouter.get('/users', validate({ query: paginationQuery.extend({ q: z.string().trim().max(100).optional(), role: z.nativeEnum(Role).optional(), status: z.nativeEnum(UserStatus).optional() }) }), ah(async (req, res) => sendList(res, await svc.listUsers(queryOf(req)))));
adminRouter.patch('/users/:id',
  validate({
    params: idParam,
    body: z.object({ status: z.nativeEnum(UserStatus).optional(), role: z.enum(['BUYER', 'SELLER', 'AGENT']).optional(), reason: z.string().trim().min(5).max(500) }).strict()
      .refine((b) => b.status || b.role, 'status or role is required'),
  }),
  ah(async (req, res) => ok(res, await svc.moderateUser(me(req).id, param(req, 'id'), bodyOf(req), ctxOf(req)))));

// listings
adminRouter.get('/properties', validate({ query: paginationQuery.extend({ status: z.nativeEnum(ListingStatus).optional(), verificationStatus: z.nativeEnum(VerificationStatus).optional(), q: z.string().trim().max(100).optional() }) }), ah(async (req, res) => sendList(res, await svc.listProperties(queryOf(req)))));
adminRouter.post('/properties/:id/approve', validate({ params: idParam }), ah(async (req, res) => {
  await property.approveProperty(me(req).id, param(req, 'id'), ctxOf(req));
  ok(res, { status: 'PUBLISHED' });
}));
adminRouter.post('/properties/:id/reject', validate({ params: idParam, body: rejectSchema }), ah(async (req, res) => {
  await property.rejectProperty(me(req).id, param(req, 'id'), bodyOf<{ reason: string }>(req).reason, ctxOf(req));
  ok(res, { status: 'REJECTED' });
}));
adminRouter.post('/properties/:id/archive', validate({ params: idParam, body: rejectSchema }), ah(async (req, res) => {
  await property.adminArchive(param(req, 'id'), bodyOf<{ reason: string }>(req).reason, ctxOf(req));
  ok(res, { status: 'ARCHIVED' });
}));
adminRouter.post('/properties/:id/verification', validate({ params: idParam, body: z.object({ status: z.enum(['VERIFIED', 'REJECTED', 'UNVERIFIED']), note }).strict() }), ah(async (req, res) => {
  const b = bodyOf<{ status: 'VERIFIED' | 'REJECTED' | 'UNVERIFIED'; note?: string }>(req);
  await svc.setPropertyVerification(param(req, 'id'), b.status, b.note, ctxOf(req));
  ok(res, { verificationStatus: b.status });
}));

// documents & identity verification (download files via GET /properties/:id/documents/:docId/download)
adminRouter.get('/documents', validate({ query: paginationQuery.extend({ status: z.nativeEnum(ReviewState).optional() }) }), ah(async (req, res) => sendList(res, await svc.listDocuments(queryOf(req)))));
const review = z.object({ status: z.enum(['APPROVED', 'REJECTED']), note }).strict();
adminRouter.patch('/documents/:id', validate({ params: idParam, body: review }), ah(async (req, res) => {
  const b = bodyOf<{ status: 'APPROVED' | 'REJECTED'; note?: string }>(req);
  await svc.reviewDocument(me(req).id, param(req, 'id'), b.status, b.note, ctxOf(req));
  ok(res, { status: b.status });
}));
adminRouter.get('/verifications', validate({ query: paginationQuery.extend({ status: z.nativeEnum(ReviewState).optional(), type: z.nativeEnum(UserVerificationType).optional() }) }), ah(async (req, res) => sendList(res, await svc.listVerifications(queryOf(req)))));
adminRouter.patch('/verifications/:id', validate({ params: idParam, body: review }), ah(async (req, res) => {
  const b = bodyOf<{ status: 'APPROVED' | 'REJECTED'; note?: string }>(req);
  await svc.reviewVerification(me(req).id, param(req, 'id'), b.status, b.note, ctxOf(req));
  ok(res, { status: b.status });
}));

// reports & reviews
adminRouter.get('/reports', validate({ query: paginationQuery.extend({ status: z.nativeEnum(ReportStatus).optional() }) }), ah(async (req, res) => sendList(res, await svc.listReports(queryOf(req)))));
adminRouter.patch('/reports/:id', validate({
  params: idParam,
  body: z.object({ status: z.enum(['UNDER_REVIEW', 'RESOLVED', 'DISMISSED']), resolution: z.string().trim().min(5).max(1000).optional(), action: z.enum(['NONE', 'ARCHIVE_PROPERTY', 'SUSPEND_USER']).optional() }).strict(),
}), ah(async (req, res) => {
  await svc.resolveReport(me(req).id, param(req, 'id'), bodyOf(req), ctxOf(req));
  ok(res, { updated: true });
}));
adminRouter.patch('/reviews/:id', validate({ params: idParam, body: z.object({ status: z.enum(['PUBLISHED', 'HIDDEN']) }).strict() }), ah(async (req, res) => {
  await svc.setReviewVisibility(param(req, 'id'), bodyOf<{ status: 'PUBLISHED' | 'HIDDEN' }>(req).status, ctxOf(req));
  ok(res, { updated: true });
}));

// payments & analytics
adminRouter.get('/payments', validate({ query: paginationQuery.extend({ status: z.nativeEnum(PaymentStatus).optional(), userId: z.string().uuid().optional() }).merge(period) }), ah(async (req, res) => sendList(res, await svc.listPayments(queryOf(req)))));
adminRouter.get('/payments/summary', validate({ query: period }), ah(async (req, res) => {
  const { from, to } = defaults(queryOf(req));
  ok(res, await svc.paymentSummary(from, to));
}));
adminRouter.get('/analytics', validate({ query: period }), ah(async (req, res) => {
  const { from, to } = defaults(queryOf(req));
  ok(res, await svc.analytics(from, to));
}));
adminRouter.get('/audit-logs', validate({ query: paginationQuery.extend({ actorId: z.string().uuid().optional(), entityType: z.string().max(50).optional(), entityId: z.string().max(60).optional(), action: z.string().max(80).optional() }).merge(period) }), ah(async (req, res) => sendList(res, await svc.listAuditLogs(queryOf(req)))));

// catalogue
const planBody = { name: z.string().trim().min(2).max(80), description: z.string().trim().max(500).nullish(), pricePaise: z.number().int().min(100).max(100_000_000), durationDays: z.number().int().min(1).max(365) };
adminRouter.post('/plans', validate({ body: z.object({ code: z.string().regex(/^[a-z0-9_-]{3,40}$/), ...planBody, description: z.string().trim().max(500).optional() }).strict() }), ah(async (req, res) => created(res, await svc.createPlan(bodyOf(req), ctxOf(req)))));
adminRouter.patch('/plans/:id', validate({ params: idParam, body: z.object({ ...planBody, isActive: z.boolean() }).partial().strict().refine((o) => Object.keys(o).length > 0, 'At least one field is required') }), ah(async (req, res) => ok(res, await svc.updatePlan(param(req, 'id'), bodyOf(req), ctxOf(req)))));
adminRouter.post('/amenities', validate({ body: z.object({ name: z.string().trim().min(2).max(60), slug: z.string().regex(/^[a-z0-9-]{2,60}$/), category: z.string().trim().max(40).optional() }).strict() }), ah(async (req, res) => created(res, await svc.createAmenity(bodyOf(req), ctxOf(req)))));
