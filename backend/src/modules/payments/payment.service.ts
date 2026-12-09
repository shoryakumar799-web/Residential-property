import { randomUUID } from 'node:crypto';
import { audit, type AuditCtx } from '../../lib/audit';
import { AppError, E } from '../../lib/errors';
import { notify } from '../../lib/notify';
import { pageArgs, pageMeta, type Pagination } from '../../lib/pagination';
import { prisma } from '../../lib/prisma';
import { canManage } from '../../lib/scope';
import type { AuthUser } from '../../middleware/auth';
import { env } from '../../config/env';
import * as gw from './gateway';

export const listPlans = () =>
  prisma.listingPlan.findMany({ where: { isActive: true }, orderBy: { pricePaise: 'asc' }, select: { id: true, code: true, name: true, description: true, pricePaise: true, durationDays: true } });

/** Step 1 — the price is read from ListingPlan; the request carries only ids. */
export async function checkout(user: AuthUser, planId: string, propertyId: string, ctx: AuditCtx) {
  const [plan, property] = await Promise.all([
    prisma.listingPlan.findFirst({ where: { id: planId, isActive: true } }),
    prisma.property.findUnique({ where: { id: propertyId } }),
  ]);
  if (!plan) throw E.notFound('Plan not found');
  if (!property) throw E.notFound('Property not found');
  if (!canManage(user, property)) throw E.forbidden('You do not manage this property');
  if (property.status !== 'PUBLISHED') throw E.unprocessable('Only published listings can be promoted');
  if ((await prisma.payment.count({ where: { userId: user.id, status: 'CREATED', createdAt: { gte: new Date(Date.now() - 3600_000) } } })) >= 5)
    throw E.tooMany('Too many unpaid checkouts; complete or wait before starting another');

  const paymentId = randomUUID();
  const { orderId } = await gw.createOrder({ amountPaise: plan.pricePaise, receipt: paymentId });
  const payment = await prisma.$transaction(async (tx) => {
    const p = await tx.payment.create({
      data: { id: paymentId, userId: user.id, planId: plan.id, propertyId, amount: plan.pricePaise, provider: env.PAYMENT_PROVIDER, providerOrderId: orderId },
    });
    await tx.listingSubscription.create({ data: { userId: user.id, planId: plan.id, propertyId, paymentId: p.id, status: 'PENDING' } });
    await audit(tx, ctx, 'PAYMENT_CREATED', 'Payment', p.id, { planCode: plan.code, amount: plan.pricePaise, propertyId });
    return p;
  });
  return { paymentId: payment.id, orderId, amount: payment.amount, currency: payment.currency, provider: payment.provider, keyId: gw.publicKeyId(), plan: { id: plan.id, name: plan.name, durationDays: plan.durationDays } };
}

/**
 * The single place where money becomes a promotion. Called by the signed webhook AND the signed client callback.
 * Idempotent: the CREATED/FAILED → PAID transition is a compare-and-set, so replays and races are harmless.
 */
export async function settlePayment(args: { orderId: string; providerPaymentId: string; amountPaise?: number; currency?: string; source: 'webhook' | 'client' }, ctx: AuditCtx) {
  const payment = await prisma.payment.findUnique({ where: { providerOrderId: args.orderId }, include: { plan: true, property: true } });
  if (!payment) throw E.notFound('Unknown payment order');
  if (payment.status === 'PAID') return { status: 'PAID' as const, alreadyProcessed: true };
  if (payment.status === 'REFUNDED') throw E.conflict('Payment was refunded', 'INVALID_STATE');

  if (args.amountPaise !== undefined && (args.amountPaise !== payment.amount || (args.currency ?? 'INR') !== payment.currency)) {
    await audit(prisma, ctx, 'PAYMENT_AMOUNT_MISMATCH', 'Payment', payment.id, { expected: payment.amount, received: args.amountPaise, source: args.source });
    throw new AppError(400, 'AMOUNT_MISMATCH', 'Paid amount does not match the order');
  }

  return prisma.$transaction(async (tx) => {
    const won = await tx.payment.updateMany({
      where: { id: payment.id, status: { in: ['CREATED', 'FAILED'] } },
      data: { status: 'PAID', providerPaymentId: args.providerPaymentId, paidAt: new Date(), failureReason: null },
    });
    if (won.count !== 1) return { status: 'PAID' as const, alreadyProcessed: true };

    const prop = await tx.property.findUniqueOrThrow({ where: { id: payment.propertyId }, select: { featuredUntil: true } });
    const startsAt = prop.featuredUntil && prop.featuredUntil > new Date() ? prop.featuredUntil : new Date(); // stacking extends, never overlaps
    const endsAt = new Date(startsAt.getTime() + payment.plan.durationDays * 86400_000);
    await tx.listingSubscription.update({ where: { paymentId: payment.id }, data: { status: 'ACTIVE', startsAt, endsAt } });
    await tx.property.update({ where: { id: payment.propertyId }, data: { featuredUntil: endsAt } });
    await audit(tx, { ...ctx, actorId: ctx.actorId ?? payment.userId }, 'PAYMENT_CONFIRMED', 'Payment', payment.id, { source: args.source, providerPaymentId: args.providerPaymentId, endsAt: endsAt.toISOString() });
    await notify(tx, payment.userId, 'PAYMENT_SUCCEEDED', 'Promotion active', `"${payment.property.title}" is promoted until ${endsAt.toDateString()}.`, { paymentId: payment.id, propertyId: payment.propertyId });
    return { status: 'PAID' as const, alreadyProcessed: false, featuredUntil: endsAt };
  });
}

export async function markFailed(orderId: string, reason: string, ctx: AuditCtx) {
  const r = await prisma.payment.updateMany({ where: { providerOrderId: orderId, status: 'CREATED' }, data: { status: 'FAILED', failureReason: reason.slice(0, 300) } });
  if (r.count) await audit(prisma, ctx, 'PAYMENT_FAILED', 'Payment', null, { orderId, reason });
}

export async function markRefunded(providerPaymentId: string, ctx: AuditCtx) {
  const payment = await prisma.payment.findUnique({ where: { providerPaymentId }, include: { subscription: true } });
  if (!payment || payment.status !== 'PAID') return;
  await prisma.$transaction(async (tx) => {
    await tx.payment.update({ where: { id: payment.id }, data: { status: 'REFUNDED' } });
    if (payment.subscription) {
      await tx.listingSubscription.update({ where: { id: payment.subscription.id }, data: { status: 'CANCELLED' } });
      const latest = await tx.listingSubscription.aggregate({ where: { propertyId: payment.propertyId, status: 'ACTIVE' }, _max: { endsAt: true } });
      await tx.property.update({ where: { id: payment.propertyId }, data: { featuredUntil: latest._max.endsAt } });
    }
    await audit(tx, ctx, 'PAYMENT_REFUNDED', 'Payment', payment.id);
  });
}

/** Called from the browser after the gateway checkout; trusted ONLY because the HMAC signature verifies. */
export async function verifyClientPayment(user: AuthUser, b: { orderId: string; paymentId: string; signature: string }, ctx: AuditCtx) {
  const payment = await prisma.payment.findUnique({ where: { providerOrderId: b.orderId }, select: { userId: true } });
  if (!payment || payment.userId !== user.id) throw E.notFound('Unknown payment order');
  if (!gw.verifyCheckoutSignature(b.orderId, b.paymentId, b.signature)) {
    await audit(prisma, ctx, 'PAYMENT_BAD_SIGNATURE', 'Payment', null, { orderId: b.orderId, source: 'client' });
    throw new AppError(400, 'INVALID_SIGNATURE', 'Payment signature verification failed');
  }
  return settlePayment({ orderId: b.orderId, providerPaymentId: b.paymentId, source: 'client' }, ctx);
}

export async function handleWebhook(raw: Buffer, signature: string | undefined, ctx: AuditCtx) {
  if (!signature || !gw.verifyWebhookSignature(raw, signature)) {
    await audit(prisma, ctx, 'PAYMENT_WEBHOOK_BAD_SIGNATURE', 'Payment', null);
    throw new AppError(401, 'INVALID_SIGNATURE', 'Invalid webhook signature');
  }
  let evt: { event?: string; payload?: { payment?: { entity?: Record<string, unknown> }; refund?: { entity?: Record<string, unknown> } } };
  try { evt = JSON.parse(raw.toString('utf8')); } catch { throw E.badRequest('Malformed webhook body'); }
  const pay = evt.payload?.payment?.entity;
  switch (evt.event) {
    case 'payment.captured':
    case 'order.paid': {
      if (!pay || typeof pay.order_id !== 'string' || typeof pay.id !== 'string' || typeof pay.amount !== 'number') throw E.badRequest('Malformed payment payload');
      return settlePayment({ orderId: pay.order_id, providerPaymentId: pay.id, amountPaise: pay.amount, currency: String(pay.currency ?? 'INR'), source: 'webhook' }, ctx);
    }
    case 'payment.failed':
      if (pay && typeof pay.order_id === 'string') await markFailed(pay.order_id, String(pay.error_description ?? 'failed'), ctx);
      return { ignored: false };
    case 'refund.processed': {
      const id = evt.payload?.refund?.entity?.payment_id;
      if (typeof id === 'string') await markRefunded(id, ctx);
      return { ignored: false };
    }
    default:
      return { ignored: true };
  }
}

export async function myPayments(user: AuthUser, p: Pagination) {
  const where = { userId: user.id };
  const [total, rows] = await Promise.all([
    prisma.payment.count({ where }),
    prisma.payment.findMany({
      where, orderBy: { createdAt: 'desc' }, ...pageArgs(p),
      select: { id: true, amount: true, currency: true, status: true, paidAt: true, createdAt: true, plan: { select: { name: true, durationDays: true } }, property: { select: { id: true, title: true } }, subscription: { select: { status: true, startsAt: true, endsAt: true } } },
    }),
  ]);
  return { items: rows, meta: pageMeta(p, total) };
}

/** Run periodically: ends lapsed promotions and clears featuredUntil so ranking stays honest. */
export async function expirePromotions() {
  const now = new Date();
  const lapsed = await prisma.listingSubscription.findMany({ where: { status: 'ACTIVE', endsAt: { lt: now } }, select: { id: true, userId: true, propertyId: true, property: { select: { title: true } } } });
  if (!lapsed.length) return 0;
  await prisma.$transaction(async (tx) => {
    await tx.listingSubscription.updateMany({ where: { id: { in: lapsed.map((l) => l.id) } }, data: { status: 'EXPIRED' } });
    for (const pid of new Set(lapsed.map((l) => l.propertyId))) {
      const latest = await tx.listingSubscription.aggregate({ where: { propertyId: pid, status: 'ACTIVE' }, _max: { endsAt: true } });
      await tx.property.update({ where: { id: pid }, data: { featuredUntil: latest._max.endsAt } });
    }
    for (const l of lapsed) await notify(tx, l.userId, 'PROMOTION_EXPIRED', 'Promotion ended', `The promotion for "${l.property.title}" has ended.`, { propertyId: l.propertyId });
  });
  return lapsed.length;
}
