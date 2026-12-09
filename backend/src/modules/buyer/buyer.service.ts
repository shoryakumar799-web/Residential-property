import { Prisma, type InquiryStatus, type VisitStatus } from '@prisma/client';
import { audit, type AuditCtx } from '../../lib/audit';
import { E } from '../../lib/errors';
import { notify } from '../../lib/notify';
import { pageArgs, pageMeta, type Pagination } from '../../lib/pagination';
import { prisma } from '../../lib/prisma';
import { canManage, contactUserId } from '../../lib/scope';
import type { AuthUser } from '../../middleware/auth';

const OPEN_INQUIRY: InquiryStatus[] = ['NEW', 'CONTACTED', 'VISIT_SCHEDULED', 'NEGOTIATING'];
const propBrief = { id: true, title: true, city: true, locality: true, price: true, status: true, images: { orderBy: [{ isPrimary: 'desc' as const }, { position: 'asc' as const }], take: 1, select: { url: true } } };

async function publishedProperty(id: string) {
  const p = await prisma.property.findFirst({ where: { id, status: 'PUBLISHED', owner: { status: 'ACTIVE' } } });
  if (!p) throw E.notFound('Property not found or no longer available');
  return p;
}

// ───────── favorites ─────────
export async function addFavorite(user: AuthUser, propertyId: string) {
  await publishedProperty(propertyId);
  await prisma.favorite.upsert({ where: { userId_propertyId: { userId: user.id, propertyId } }, create: { userId: user.id, propertyId }, update: {} });
}
export const removeFavorite = (user: AuthUser, propertyId: string) => prisma.favorite.deleteMany({ where: { userId: user.id, propertyId } });

export async function listFavorites(user: AuthUser, p: Pagination) {
  const where = { userId: user.id };
  const [total, rows] = await Promise.all([
    prisma.favorite.count({ where }),
    prisma.favorite.findMany({ where, orderBy: { createdAt: 'desc' }, ...pageArgs(p), include: { property: { select: { ...propBrief, category: true, bedrooms: true, bathrooms: true } } } }),
  ]);
  return { items: rows.map((f) => ({ savedAt: f.createdAt, available: f.property.status === 'PUBLISHED', property: f.property })), meta: pageMeta(p, total) };
}

// ───────── inquiries ─────────
export async function createInquiry(user: AuthUser, propertyId: string, input: { message: string; contactPhone?: string }, ctx: AuditCtx) {
  const p = await publishedProperty(propertyId);
  if (canManage(user, p)) throw E.unprocessable('You cannot inquire about your own listing');
  const dayAgo = new Date(Date.now() - 86400_000);
  if ((await prisma.inquiry.count({ where: { buyerId: user.id, createdAt: { gte: dayAgo } } })) >= 10) throw E.tooMany('Daily inquiry limit reached');
  if (await prisma.inquiry.findFirst({ where: { buyerId: user.id, propertyId, status: { in: OPEN_INQUIRY } }, select: { id: true } }))
    throw E.conflict('You already have an open inquiry for this property', 'DUPLICATE_INQUIRY');
  const target = contactUserId(p);
  return prisma.$transaction(async (tx) => {
    const inq = await tx.inquiry.create({
      data: { propertyId, buyerId: user.id, message: input.message, contactPhone: input.contactPhone, assignedToId: p.assignedAgentId },
    });
    await audit(tx, ctx, 'INQUIRY_CREATED', 'Inquiry', inq.id, { propertyId });
    await notify(tx, target, 'INQUIRY_RECEIVED', 'New inquiry', `${user.name} is interested in "${p.title}".`, { inquiryId: inq.id, propertyId });
    return inq;
  });
}

export async function listMyInquiries(user: AuthUser, p: Pagination & { status?: InquiryStatus }) {
  const where: Prisma.InquiryWhereInput = { buyerId: user.id, ...(p.status ? { status: p.status } : {}) };
  const [total, rows] = await Promise.all([
    prisma.inquiry.count({ where }),
    prisma.inquiry.findMany({
      where, orderBy: { createdAt: 'desc' }, ...pageArgs(p),
      select: { id: true, message: true, status: true, createdAt: true, updatedAt: true, property: { select: propBrief } }, // sellerNotes are private to sellers
    }),
  ]);
  return { items: rows, meta: pageMeta(p, total) };
}

// ───────── visits ─────────
const SLOT_MS = 60 * 60_000;

export async function scheduleVisit(user: AuthUser, propertyId: string, input: { scheduledAt: Date; note?: string; inquiryId?: string }, ctx: AuditCtx) {
  const p = await publishedProperty(propertyId);
  if (canManage(user, p)) throw E.unprocessable('You cannot schedule a visit to your own listing');
  const now = Date.now();
  const t = input.scheduledAt.getTime();
  if (t < now + 2 * 3600_000) throw E.unprocessable('Visits must be scheduled at least 2 hours in advance');
  if (t > now + 60 * 86400_000) throw E.unprocessable('Visits can be scheduled at most 60 days ahead');
  if (input.inquiryId && !(await prisma.inquiry.findFirst({ where: { id: input.inquiryId, buyerId: user.id, propertyId }, select: { id: true } })))
    throw E.unprocessable('inquiryId does not belong to you for this property');
  if (await prisma.propertyVisit.findFirst({ where: { buyerId: user.id, propertyId, status: { in: ['REQUESTED', 'CONFIRMED'] }, scheduledAt: { gte: new Date() } }, select: { id: true } }))
    throw E.conflict('You already have an upcoming visit for this property', 'DUPLICATE_VISIT');
  const clash = await prisma.propertyVisit.findFirst({
    where: { propertyId, status: 'CONFIRMED', scheduledAt: { gt: new Date(t - SLOT_MS), lt: new Date(t + SLOT_MS) } },
    select: { id: true },
  });
  if (clash) throw E.conflict('That time slot is already booked. Please choose another.', 'SLOT_TAKEN');
  return prisma.$transaction(async (tx) => {
    const v = await tx.propertyVisit.create({ data: { propertyId, buyerId: user.id, scheduledAt: input.scheduledAt, buyerNote: input.note, inquiryId: input.inquiryId } });
    await audit(tx, ctx, 'VISIT_REQUESTED', 'PropertyVisit', v.id, { propertyId });
    await notify(tx, contactUserId(p), 'VISIT_REQUESTED', 'Visit requested', `${user.name} requested a visit to "${p.title}".`, { visitId: v.id, propertyId });
    return v;
  });
}

export async function listMyVisits(user: AuthUser, p: Pagination & { status?: VisitStatus }) {
  const where: Prisma.PropertyVisitWhereInput = { buyerId: user.id, ...(p.status ? { status: p.status } : {}) };
  const [total, rows] = await Promise.all([
    prisma.propertyVisit.count({ where }),
    prisma.propertyVisit.findMany({
      where, orderBy: { scheduledAt: 'desc' }, ...pageArgs(p),
      select: { id: true, scheduledAt: true, status: true, buyerNote: true, sellerNote: true, createdAt: true, property: { select: propBrief } },
    }),
  ]);
  return { items: rows, meta: pageMeta(p, total) };
}

export async function cancelMyVisit(user: AuthUser, visitId: string, ctx: AuditCtx) {
  const v = await prisma.propertyVisit.findFirst({ where: { id: visitId, buyerId: user.id }, include: { property: true } });
  if (!v) throw E.notFound('Visit not found');
  await prisma.$transaction(async (tx) => {
    const r = await tx.propertyVisit.updateMany({ where: { id: visitId, status: { in: ['REQUESTED', 'CONFIRMED'] } }, data: { status: 'CANCELLED' } });
    if (r.count !== 1) throw E.conflict('This visit can no longer be cancelled', 'INVALID_STATE');
    await audit(tx, ctx, 'VISIT_CANCELLED_BY_BUYER', 'PropertyVisit', visitId);
    await notify(tx, contactUserId(v.property), 'VISIT_UPDATED', 'Visit cancelled', `${user.name} cancelled their visit to "${v.property.title}".`, { visitId });
  });
}

// ───────── reviews ─────────
export async function createReview(user: AuthUser, propertyId: string, input: { rating: number; comment?: string }, ctx: AuditCtx) {
  const p = await prisma.property.findUnique({ where: { id: propertyId } });
  if (!p) throw E.notFound('Property not found');
  if (canManage(user, p)) throw E.unprocessable('You cannot review your own listing');
  // Only buyers whose visit was marked COMPLETED by the seller side can review: stops fake reviews.
  const visited = await prisma.propertyVisit.findFirst({ where: { propertyId, buyerId: user.id, status: 'COMPLETED' }, select: { id: true } });
  if (!visited) throw E.forbidden('You can review a property only after a completed visit');
  return prisma.$transaction(async (tx) => {
    const r = await tx.review.create({ data: { propertyId, authorId: user.id, rating: input.rating, comment: input.comment } });
    await audit(tx, ctx, 'REVIEW_CREATED', 'Review', r.id, { propertyId, rating: r.rating });
    return r;
  });
}

export async function listReviews(propertyId: string, p: Pagination) {
  const where = { propertyId, status: 'PUBLISHED' as const };
  const [total, agg, rows] = await Promise.all([
    prisma.review.count({ where }),
    prisma.review.aggregate({ where, _avg: { rating: true } }),
    prisma.review.findMany({ where, orderBy: { createdAt: 'desc' }, ...pageArgs(p), select: { id: true, rating: true, comment: true, createdAt: true, author: { select: { name: true } } } }),
  ]);
  return { items: rows, meta: { ...pageMeta(p, total), averageRating: agg._avg.rating ? Number(agg._avg.rating.toFixed(2)) : null } };
}

// ───────── reports ─────────
export async function createReport(user: AuthUser, input: { propertyId?: string; reportedUserId?: string; reason: Prisma.ReportCreateInput['reason']; description: string }, ctx: AuditCtx) {
  if (input.propertyId && !(await prisma.property.findUnique({ where: { id: input.propertyId }, select: { id: true } }))) throw E.notFound('Property not found');
  if (input.reportedUserId) {
    if (input.reportedUserId === user.id) throw E.unprocessable('You cannot report yourself');
    if (!(await prisma.user.findUnique({ where: { id: input.reportedUserId }, select: { id: true } }))) throw E.notFound('User not found');
  }
  if ((await prisma.report.count({ where: { reporterId: user.id, createdAt: { gte: new Date(Date.now() - 86400_000) } } })) >= 10) throw E.tooMany('Daily report limit reached');
  const dup = await prisma.report.findFirst({ where: { reporterId: user.id, propertyId: input.propertyId ?? null, reportedUserId: input.reportedUserId ?? null, status: { in: ['OPEN', 'UNDER_REVIEW'] } }, select: { id: true } });
  if (dup) throw E.conflict('You already have an open report for this', 'DUPLICATE_REPORT');
  return prisma.$transaction(async (tx) => {
    const r = await tx.report.create({ data: { reporterId: user.id, ...input } });
    await audit(tx, ctx, 'REPORT_CREATED', 'Report', r.id, { reason: r.reason });
    return r;
  });
}
