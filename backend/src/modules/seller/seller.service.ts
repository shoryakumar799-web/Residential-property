import { Prisma, type InquiryStatus, type VisitStatus } from '@prisma/client';
import { audit, type AuditCtx } from '../../lib/audit';
import { E } from '../../lib/errors';
import { notify } from '../../lib/notify';
import { pageArgs, pageMeta, type Pagination } from '../../lib/pagination';
import { prisma } from '../../lib/prisma';
import { canManage, isAgencyManager, managedPropertyWhere } from '../../lib/scope';
import type { AuthUser } from '../../middleware/auth';

/** Inquiries a user may see: on properties they manage; plain agency members only see their own/assigned leads. */
function inquiryScope(u: AuthUser): Prisma.InquiryWhereInput {
  return { property: managedPropertyWhere(u) };
}

export async function listInquiries(u: AuthUser, q: Pagination & { status?: InquiryStatus; propertyId?: string; assignedToId?: string }) {
  const where: Prisma.InquiryWhereInput = {
    AND: [inquiryScope(u), ...(q.status ? [{ status: q.status }] : []), ...(q.propertyId ? [{ propertyId: q.propertyId }] : []), ...(q.assignedToId ? [{ assignedToId: q.assignedToId }] : [])],
  };
  const [total, rows] = await Promise.all([
    prisma.inquiry.count({ where }),
    prisma.inquiry.findMany({
      where, orderBy: { createdAt: 'desc' }, ...pageArgs(q),
      include: {
        buyer: { select: { id: true, name: true, email: true, phone: true } }, // buyers opt in to sharing contact details by inquiring
        assignedTo: { select: { id: true, name: true } },
        property: { select: { id: true, title: true, city: true } },
      },
    }),
  ]);
  return { items: rows, meta: pageMeta(q, total) };
}

export async function updateInquiry(u: AuthUser, id: string, patch: { status?: InquiryStatus; sellerNotes?: string | null; assignedToId?: string | null }, ctx: AuditCtx) {
  const inq = await prisma.inquiry.findUnique({ where: { id }, include: { property: true } });
  if (!inq) throw E.notFound('Inquiry not found');
  if (!canManage(u, inq.property)) throw E.forbidden();
  if (patch.assignedToId !== undefined) {
    if (!isAgencyManager(u)) throw E.forbidden('Only agency owners and managers can assign leads');
    if (patch.assignedToId !== null && !(await prisma.user.findFirst({ where: { id: patch.assignedToId, agencyId: u.agencyId, status: 'ACTIVE' }, select: { id: true } })))
      throw E.unprocessable('assignedToId must be an active member of your agency');
  }
  return prisma.$transaction(async (tx) => {
    const updated = await tx.inquiry.update({ where: { id }, data: patch });
    await audit(tx, ctx, 'INQUIRY_UPDATED', 'Inquiry', id, { ...patch });
    if (patch.status && patch.status !== inq.status)
      await notify(tx, inq.buyerId, 'INQUIRY_UPDATED', 'Inquiry update', `Your inquiry about "${inq.property.title}" is now ${patch.status.replace(/_/g, ' ').toLowerCase()}.`, { inquiryId: id });
    return updated;
  });
}

export async function listVisits(u: AuthUser, q: Pagination & { status?: VisitStatus; propertyId?: string }) {
  const where: Prisma.PropertyVisitWhereInput = {
    property: managedPropertyWhere(u),
    ...(q.status ? { status: q.status } : {}),
    ...(q.propertyId ? { propertyId: q.propertyId } : {}),
  };
  const [total, rows] = await Promise.all([
    prisma.propertyVisit.count({ where }),
    prisma.propertyVisit.findMany({
      where, orderBy: { scheduledAt: 'asc' }, ...pageArgs(q),
      include: { buyer: { select: { id: true, name: true, phone: true } }, property: { select: { id: true, title: true, city: true } } },
    }),
  ]);
  return { items: rows, meta: pageMeta(q, total) };
}

const ALLOWED: Record<string, VisitStatus[]> = {
  REQUESTED: ['CONFIRMED', 'DECLINED', 'CANCELLED'],
  CONFIRMED: ['COMPLETED', 'NO_SHOW', 'CANCELLED'],
};

export async function updateVisit(u: AuthUser, id: string, patch: { status: VisitStatus; sellerNote?: string }, ctx: AuditCtx) {
  const v = await prisma.propertyVisit.findUnique({ where: { id }, include: { property: true } });
  if (!v) throw E.notFound('Visit not found');
  if (!canManage(u, v.property)) throw E.forbidden();
  if (!(ALLOWED[v.status] ?? []).includes(patch.status)) throw E.conflict(`Cannot move a ${v.status} visit to ${patch.status}`, 'INVALID_STATE');
  if (['COMPLETED', 'NO_SHOW'].includes(patch.status) && v.scheduledAt > new Date()) throw E.unprocessable('A visit cannot be completed before it takes place');

  const run = () =>
    prisma.$transaction(async (tx) => {
      if (patch.status === 'CONFIRMED') {
        // Serializable + overlap check: two concurrent confirmations cannot both claim the same slot.
        const clash = await tx.propertyVisit.findFirst({
          where: { propertyId: v.propertyId, status: 'CONFIRMED', id: { not: id }, scheduledAt: { gt: new Date(v.scheduledAt.getTime() - 3600_000), lt: new Date(v.scheduledAt.getTime() + 3600_000) } },
          select: { id: true },
        });
        if (clash) throw E.conflict('Another visit is already confirmed in that slot', 'SLOT_TAKEN');
        if (v.inquiryId) await tx.inquiry.updateMany({ where: { id: v.inquiryId, status: { in: ['NEW', 'CONTACTED'] } }, data: { status: 'VISIT_SCHEDULED' } });
      }
      const r = await tx.propertyVisit.updateMany({ where: { id, status: v.status }, data: { status: patch.status, sellerNote: patch.sellerNote } });
      if (r.count !== 1) throw E.conflict('Visit was modified concurrently', 'INVALID_STATE');
      await audit(tx, ctx, 'VISIT_STATUS_CHANGED', 'PropertyVisit', id, { from: v.status, to: patch.status });
      await notify(tx, v.buyerId, 'VISIT_UPDATED', 'Visit update', `Your visit to "${v.property.title}" is now ${patch.status.toLowerCase().replace('_', ' ')}.`, { visitId: id });
      return tx.propertyVisit.findUniqueOrThrow({ where: { id } });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  return run();
}

export async function dashboard(u: AuthUser) {
  const propWhere = managedPropertyWhere(u);
  const since = new Date(Date.now() - 30 * 86400_000);
  const [byStatus, views, inqByStatus, visitsByStatus, favs, inq30, top, activePromos] = await Promise.all([
    prisma.property.groupBy({ by: ['status'], where: propWhere, _count: { _all: true } }),
    prisma.property.aggregate({ where: propWhere, _sum: { viewCount: true } }),
    prisma.inquiry.groupBy({ by: ['status'], where: { property: propWhere }, _count: { _all: true } }),
    prisma.propertyVisit.groupBy({ by: ['status'], where: { property: propWhere }, _count: { _all: true } }),
    prisma.favorite.count({ where: { property: propWhere } }),
    prisma.inquiry.count({ where: { property: propWhere, createdAt: { gte: since } } }),
    prisma.property.findMany({
      where: { AND: [propWhere, { status: 'PUBLISHED' }] }, orderBy: { viewCount: 'desc' }, take: 5,
      select: { id: true, title: true, viewCount: true, _count: { select: { inquiries: true, favorites: true, visits: true } } },
    }),
    prisma.listingSubscription.count({ where: { property: propWhere, status: 'ACTIVE' } }),
  ]);
  const toMap = (rows: { _count: { _all: number } }[], key: string) =>
    Object.fromEntries(rows.map((r) => [String((r as unknown as Record<string, unknown>)[key]), r._count._all]));
  return {
    listings: toMap(byStatus, 'status'),
    totalViews: views._sum.viewCount ?? 0,
    inquiries: { byStatus: toMap(inqByStatus, 'status'), last30Days: inq30 },
    visits: toMap(visitsByStatus, 'status'),
    totalFavorites: favs,
    activePromotions: activePromos,
    topListings: top,
  };
}
