import { Router, type RequestHandler } from 'express';
import { z } from 'zod';
import { ctxOf } from '../../lib/audit';
import { ah, created, ok } from '../../lib/http';
import { paginationQuery, type Pagination } from '../../lib/pagination';
import { prisma } from '../../lib/prisma';
import { authenticate, me, requireRole, requireVerifiedPhone } from '../../middleware/auth';
import { writeLimiter } from '../../middleware/rateLimit';
import { bodyOf, queryOf, validate } from '../../middleware/validate';
import * as svc from './payment.service';

export const paymentRouter = Router();

paymentRouter.get('/plans', ah(async (_req, res) => ok(res, await svc.listPlans())));

paymentRouter.post('/promotions/checkout', authenticate, requireRole('SELLER', 'AGENT'), requireVerifiedPhone, writeLimiter,
  validate({ body: z.object({ planId: z.string().uuid(), propertyId: z.string().uuid() }).strict() }), // no price field exists, by design
  ah(async (req, res) => {
    const b = bodyOf<{ planId: string; propertyId: string }>(req);
    created(res, await svc.checkout(me(req), b.planId, b.propertyId, ctxOf(req)));
  }));

paymentRouter.post('/payments/verify', authenticate,
  validate({ body: z.object({ orderId: z.string().min(5).max(100), paymentId: z.string().min(5).max(100), signature: z.string().length(64) }).strict() }),
  ah(async (req, res) => ok(res, await svc.verifyClientPayment(me(req), bodyOf(req), ctxOf(req)))));

paymentRouter.get('/payments', authenticate, validate({ query: paginationQuery }), ah(async (req, res) => {
  const { items, meta } = await svc.myPayments(me(req), queryOf<Pagination>(req));
  ok(res, items, meta);
}));

paymentRouter.get('/promotions', authenticate, requireRole('SELLER', 'AGENT'), validate({ query: paginationQuery }), ah(async (req, res) => {
  const p = queryOf<Pagination>(req);
  const u = me(req);
  const where = { userId: u.id };
  const [total, rows] = await Promise.all([
    prisma.listingSubscription.count({ where }),
    prisma.listingSubscription.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (p.page - 1) * p.limit, take: p.limit, select: { id: true, status: true, startsAt: true, endsAt: true, plan: { select: { name: true } }, property: { select: { id: true, title: true } } } }),
  ]);
  ok(res, rows, { page: p.page, limit: p.limit, total, totalPages: Math.max(1, Math.ceil(total / p.limit)) });
}));

/** Mounted in app.ts BEFORE express.json(): signature verification needs the exact raw bytes. */
export const webhookHandler: RequestHandler = ah(async (req, res) => {
  const sig = req.get('x-razorpay-signature');
  const result = await svc.handleWebhook(Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0), sig, ctxOf(req));
  ok(res, result);
});
