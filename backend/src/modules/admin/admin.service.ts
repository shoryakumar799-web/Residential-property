import { Prisma, type PaymentStatus, type ReportStatus, type ReviewState, type Role, type UserStatus, type UserVerificationType } from '@prisma/client';
import { audit, type AuditCtx } from '../../lib/audit';
import { E } from '../../lib/errors';
import { notify } from '../../lib/notify';
import { pageArgs, pageMeta, type Pagination } from '../../lib/pagination';
import { prisma } from '../../lib/prisma';

// ───────── users ─────────
export async function listUsers(q: Pagination & { q?: string; role?: Role; status?: UserStatus }) {
  const where: Prisma.UserWhereInput = {
    ...(q.role ? { role: q.role } : {}),
    ...(q.status ? { status: q.status } : {}),
    ...(q.q ? { OR: [{ email: { contains: q.q.toLowerCase() } }, { name: { contains: q.q, mode: 'insensitive' } }] } : {}),
  };
  const [total, rows] = await Promise.all([
    prisma.user.count({ where }),
    prisma.user.findMany({
      where, orderBy: { createdAt: 'desc' }, ...pageArgs(q),
      select: { id: true, email: true, name: true, phone: true, role: true, status: true, emailVerifiedAt: true, identityVerified: true, agencyId: true, lastLoginAt: true, createdAt: true },
    }),
  ]);
  return { items: rows, meta: pageMeta(q, total) };
}

export async function moderateUser(adminId: string, id: string, patch: { status?: UserStatus; role?: Exclude<Role, 'ADMIN'>; reason: string }, ctx: AuditCtx) {
  if (id === adminId) throw E.unprocessable('You cannot moderate your own account');
  const u = await prisma.user.findUnique({ where: { id } });
  if (!u) throw E.notFound('User not found');
  if (u.role === 'ADMIN') throw E.forbidden('Admin accounts cannot be moderated through the API');
  return prisma.$transaction(async (tx) => {
    const updated = await tx.user.update({
      where: { id },
      // bumping tokenVersion kills every access token immediately; refresh tokens are revoked below
      data: { ...(patch.status ? { status: patch.status } : {}), ...(patch.role ? { role: patch.role } : {}), tokenVersion: { increment: 1 } },
      select: { id: true, email: true, role: true, status: true },
    });
    await tx.refreshToken.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: new Date() } });
    await audit(tx, ctx, 'ADMIN_USER_MODERATED', 'User', id, { from: { status: u.status, role: u.role }, to: patch, reason: patch.reason });
    return updated;
  });
}

// ───────── listings ─────────
export async function listProperties(q: Pagination & { status?: Prisma.PropertyWhereInput['status']; verificationStatus?: Prisma.PropertyWhereInput['verificationStatus']; q?: string }) {
  const where: Prisma.PropertyWhereInput = {
    status: q.status ?? 'PENDING_REVIEW',
    ...(q.verificationStatus ? { verificationStatus: q.verificationStatus } : {}),
    ...(q.q ? { OR: [{ title: { contains: q.q, mode: 'insensitive' } }, { city: { contains: q.q, mode: 'insensitive' } }] } : {}),
  };
  const [total, rows] = await Promise.all([
    prisma.property.count({ where }),
    prisma.property.findMany({
      where, orderBy: { submittedAt: 'asc' }, ...pageArgs(q), // oldest first: fair review queue
      include: { owner: { select: { id: true, name: true, email: true, identityVerified: true } }, _count: { select: { images: true, documents: true } } },
    }),
  ]);
  return { items: rows, meta: pageMeta(q, total) };
}

export async function setPropertyVerification(id: string, status: 'VERIFIED' | 'REJECTED' | 'UNVERIFIED', note: string | undefined, ctx: AuditCtx) {
  const p = await prisma.property.findUnique({ where: { id }, include: { documents: { where: { status: 'APPROVED' }, select: { type: true } } } });
  if (!p) throw E.notFound('Property not found');
  if (status === 'VERIFIED') {
    const types = new Set(p.documents.map((d) => d.type));
    if (!types.has('SALE_DEED') && !types.has('TITLE_DEED')) throw E.unprocessable('Approve a sale deed or title deed document first');
    if (p.reraApplicable && !types.has('RERA_CERTIFICATE')) throw E.unprocessable('RERA applies to this property: approve a RERA certificate first');
  }
  await prisma.$transaction(async (tx) => {
    await tx.property.update({ where: { id }, data: { verificationStatus: status } });
    await audit(tx, ctx, 'PROPERTY_VERIFICATION_SET', 'Property', id, { from: p.verificationStatus, to: status, note });
    await notify(tx, p.ownerId, 'DOCUMENT_REVIEWED', 'Verification update', `Verification for "${p.title}" is now ${status.toLowerCase()}.`, { propertyId: id });
  });
}

// ───────── documents & user verification ─────────
export async function listDocuments(q: Pagination & { status?: ReviewState }) {
  const where = { status: q.status ?? 'PENDING' } as const;
  const [total, rows] = await Promise.all([
    prisma.propertyDocument.count({ where }),
    prisma.propertyDocument.findMany({ where, orderBy: { createdAt: 'asc' }, ...pageArgs(q), select: { id: true, propertyId: true, type: true, fileName: true, mimeType: true, sizeBytes: true, status: true, createdAt: true, property: { select: { title: true, city: true, ownerId: true } } } }),
  ]);
  return { items: rows, meta: pageMeta(q, total) };
}

export async function reviewDocument(adminId: string, id: string, status: 'APPROVED' | 'REJECTED', note: string | undefined, ctx: AuditCtx) {
  if (status === 'REJECTED' && !note) throw E.unprocessable('A note is required when rejecting a document');
  const d = await prisma.propertyDocument.findUnique({ where: { id }, include: { property: { select: { title: true, ownerId: true } } } });
  if (!d) throw E.notFound('Document not found');
  await prisma.$transaction(async (tx) => {
    const r = await tx.propertyDocument.updateMany({ where: { id, status: 'PENDING' }, data: { status, reviewedById: adminId, reviewedAt: new Date(), reviewNote: note } });
    if (r.count !== 1) throw E.conflict('Document was already reviewed', 'INVALID_STATE');
    await audit(tx, ctx, 'DOCUMENT_REVIEWED', 'PropertyDocument', id, { status, note });
    await notify(tx, d.property.ownerId, 'DOCUMENT_REVIEWED', 'Document reviewed', `Your ${d.type.replace(/_/g, ' ').toLowerCase()} for "${d.property.title}" was ${status.toLowerCase()}.`, { propertyId: d.propertyId, documentId: id });
  });
}

export async function listVerifications(q: Pagination & { status?: ReviewState; type?: UserVerificationType }) {
  const where = { status: q.status ?? 'PENDING', ...(q.type ? { type: q.type } : {}) };
  const [total, rows] = await Promise.all([
    prisma.userVerification.count({ where }),
    prisma.userVerification.findMany({ where, orderBy: { createdAt: 'asc' }, ...pageArgs(q), select: { id: true, type: true, status: true, documentLast4: true, fileName: true, createdAt: true, user: { select: { id: true, name: true, email: true, role: true } } } }),
  ]);
  return { items: rows, meta: pageMeta(q, total) };
}

export async function reviewVerification(adminId: string, id: string, status: 'APPROVED' | 'REJECTED', note: string | undefined, ctx: AuditCtx) {
  if (status === 'REJECTED' && !note) throw E.unprocessable('A note is required when rejecting');
  const v = await prisma.userVerification.findUnique({ where: { id } });
  if (!v) throw E.notFound('Verification not found');
  await prisma.$transaction(async (tx) => {
    const r = await tx.userVerification.updateMany({ where: { id, status: 'PENDING' }, data: { status, reviewedById: adminId, reviewedAt: new Date(), reviewNote: note } });
    if (r.count !== 1) throw E.conflict('Already reviewed', 'INVALID_STATE');
    if (status === 'APPROVED' && v.type === 'IDENTITY') await tx.user.update({ where: { id: v.userId }, data: { identityVerified: true } });
    await audit(tx, ctx, 'USER_VERIFICATION_REVIEWED', 'UserVerification', id, { status, note });
    await notify(tx, v.userId, 'VERIFICATION_REVIEWED', 'Verification reviewed', `Your ${v.type.replace(/_/g, ' ').toLowerCase()} verification was ${status.toLowerCase()}.`, { verificationId: id });
  });
}

// ───────── reports & reviews ─────────
export async function listReports(q: Pagination & { status?: ReportStatus }) {
  const where = { status: q.status ?? 'OPEN' } as const;
  const [total, rows] = await Promise.all([
    prisma.report.count({ where }),
    prisma.report.findMany({
      where, orderBy: { createdAt: 'asc' }, ...pageArgs(q),
      include: { reporter: { select: { id: true, name: true } }, property: { select: { id: true, title: true, status: true } }, reportedUser: { select: { id: true, name: true, status: true } } },
    }),
  ]);
  return { items: rows, meta: pageMeta(q, total) };
}

export async function resolveReport(adminId: string, id: string, input: { status: 'UNDER_REVIEW' | 'RESOLVED' | 'DISMISSED'; resolution?: string; action?: 'NONE' | 'ARCHIVE_PROPERTY' | 'SUSPEND_USER' }, ctx: AuditCtx) {
  const rep = await prisma.report.findUnique({ where: { id }, include: { property: true } });
  if (!rep) throw E.notFound('Report not found');
  if (['RESOLVED', 'DISMISSED'].includes(rep.status)) throw E.conflict('Report is already closed', 'INVALID_STATE');
  if (input.status !== 'UNDER_REVIEW' && !input.resolution) throw E.unprocessable('A resolution note is required to close a report');
  if (input.action === 'ARCHIVE_PROPERTY' && !rep.propertyId) throw E.unprocessable('Report has no property');
  if (input.action === 'SUSPEND_USER' && !(rep.reportedUserId ?? rep.property?.ownerId)) throw E.unprocessable('Report has no user to suspend');
  await prisma.$transaction(async (tx) => {
    if (input.action === 'ARCHIVE_PROPERTY' && input.status === 'RESOLVED')
      await tx.property.update({ where: { id: rep.propertyId! }, data: { status: 'ARCHIVED', archivedAt: new Date(), featuredUntil: null } });
    if (input.action === 'SUSPEND_USER' && input.status === 'RESOLVED') {
      const target = (rep.reportedUserId ?? rep.property?.ownerId)!;
      const t = await tx.user.findUniqueOrThrow({ where: { id: target } });
      if (t.role === 'ADMIN') throw E.forbidden('Admin accounts cannot be suspended through the API');
      await tx.user.update({ where: { id: target }, data: { status: 'SUSPENDED', tokenVersion: { increment: 1 } } });
      await tx.refreshToken.updateMany({ where: { userId: target, revokedAt: null }, data: { revokedAt: new Date() } });
    }
    await tx.report.update({
      where: { id },
      data: { status: input.status, resolution: input.resolution, resolvedById: input.status === 'UNDER_REVIEW' ? null : adminId, resolvedAt: input.status === 'UNDER_REVIEW' ? null : new Date() },
    });
    await audit(tx, ctx, 'REPORT_HANDLED', 'Report', id, { ...input });
    if (input.status !== 'UNDER_REVIEW') await notify(tx, rep.reporterId, 'REPORT_RESOLVED', 'Your report was reviewed', 'Thanks for helping keep StayNest safe. Our team has reviewed your report.', { reportId: id });
  });
}

export async function setReviewVisibility(id: string, status: 'PUBLISHED' | 'HIDDEN', ctx: AuditCtx) {
  await prisma.$transaction(async (tx) => {
    await tx.review.update({ where: { id }, data: { status } });
    await audit(tx, ctx, 'REVIEW_VISIBILITY_SET', 'Review', id, { status });
  });
}

// ───────── payments & analytics ─────────
export async function listPayments(q: Pagination & { status?: PaymentStatus; userId?: string; from?: Date; to?: Date }) {
  const where: Prisma.PaymentWhereInput = {
    ...(q.status ? { status: q.status } : {}),
    ...(q.userId ? { userId: q.userId } : {}),
    ...(q.from || q.to ? { createdAt: { gte: q.from, lte: q.to } } : {}),
  };
  const [total, rows] = await Promise.all([
    prisma.payment.count({ where }),
    prisma.payment.findMany({ where, orderBy: { createdAt: 'desc' }, ...pageArgs(q), include: { user: { select: { id: true, name: true, email: true } }, plan: { select: { code: true, name: true } }, property: { select: { id: true, title: true } } } }),
  ]);
  return { items: rows, meta: pageMeta(q, total) };
}

export async function paymentSummary(from: Date, to: Date) {
  const where = { createdAt: { gte: from, lte: to } };
  const [byStatus, byPlan] = await Promise.all([
    prisma.payment.groupBy({ by: ['status'], where, _count: { _all: true }, _sum: { amount: true } }),
    prisma.payment.groupBy({ by: ['planId'], where: { ...where, status: 'PAID' }, _count: { _all: true }, _sum: { amount: true } }),
  ]);
  const plans = await prisma.listingPlan.findMany({ where: { id: { in: byPlan.map((b) => b.planId) } }, select: { id: true, code: true, name: true } });
  return {
    from, to,
    byStatus: byStatus.map((b) => ({ status: b.status, count: b._count._all, amountPaise: b._sum.amount ?? 0 })),
    revenueByPlan: byPlan.map((b) => ({ plan: plans.find((p) => p.id === b.planId) ?? null, count: b._count._all, amountPaise: b._sum.amount ?? 0 })),
    totalRevenuePaise: byStatus.find((b) => b.status === 'PAID')?._sum.amount ?? 0,
  };
}

export async function analytics(from: Date, to: Date) {
  const range = { gte: from, lte: to };
  const [usersByRole, newUsers, propsByStatus, newListings, topCities, inquiries, visits, favorites, activeFeatured, pendingQueue, openReports, pendingDocs] = await Promise.all([
    prisma.user.groupBy({ by: ['role'], _count: { _all: true } }),
    prisma.user.count({ where: { createdAt: range } }),
    prisma.property.groupBy({ by: ['status'], _count: { _all: true } }),
    prisma.property.count({ where: { createdAt: range } }),
    prisma.property.groupBy({ by: ['city'], where: { status: 'PUBLISHED' }, _count: { _all: true }, orderBy: { _count: { city: 'desc' } }, take: 10 }),
    prisma.inquiry.count({ where: { createdAt: range } }),
    prisma.propertyVisit.groupBy({ by: ['status'], where: { createdAt: range }, _count: { _all: true } }),
    prisma.favorite.count({ where: { createdAt: range } }),
    prisma.property.count({ where: { status: 'PUBLISHED', featuredUntil: { gt: new Date() } } }),
    prisma.property.count({ where: { status: 'PENDING_REVIEW' } }),
    prisma.report.count({ where: { status: { in: ['OPEN', 'UNDER_REVIEW'] } } }),
    prisma.propertyDocument.count({ where: { status: 'PENDING' } }),
  ]);
  const revenue = await prisma.payment.aggregate({ where: { status: 'PAID', paidAt: range }, _sum: { amount: true }, _count: { _all: true } });
  const m = (rows: { _count: { _all: number } }[], key: string) =>
    Object.fromEntries(rows.map((r) => [String((r as unknown as Record<string, unknown>)[key]), r._count._all]));
  return {
    period: { from, to },
    users: { byRole: m(usersByRole, 'role'), newInPeriod: newUsers },
    listings: { byStatus: m(propsByStatus, 'status'), newInPeriod: newListings, activelyPromoted: activeFeatured, topCities: topCities.map((c) => ({ city: c.city, published: c._count._all })) },
    engagement: { inquiries, favorites, visitsByStatus: m(visits, 'status') },
    revenue: { paidCount: revenue._count._all, totalPaise: revenue._sum.amount ?? 0 },
    moderationQueue: { listingsPendingReview: pendingQueue, documentsPending: pendingDocs, openReports },
  };
}

export async function listAuditLogs(q: Pagination & { actorId?: string; entityType?: string; entityId?: string; action?: string; from?: Date; to?: Date }) {
  const where: Prisma.AuditLogWhereInput = {
    ...(q.actorId ? { actorId: q.actorId } : {}),
    ...(q.entityType ? { entityType: q.entityType } : {}),
    ...(q.entityId ? { entityId: q.entityId } : {}),
    ...(q.action ? { action: q.action } : {}),
    ...(q.from || q.to ? { createdAt: { gte: q.from, lte: q.to } } : {}),
  };
  const [total, rows] = await Promise.all([prisma.auditLog.count({ where }), prisma.auditLog.findMany({ where, orderBy: { createdAt: 'desc' }, ...pageArgs(q) })]);
  return { items: rows, meta: pageMeta(q, total) };
}

// ───────── catalogue ─────────
export async function createPlan(input: { code: string; name: string; description?: string; pricePaise: number; durationDays: number }, ctx: AuditCtx) {
  return prisma.$transaction(async (tx) => {
    const p = await tx.listingPlan.create({ data: input });
    await audit(tx, ctx, 'PLAN_CREATED', 'ListingPlan', p.id, { ...input });
    return p;
  });
}
export async function updatePlan(id: string, patch: { name?: string; description?: string | null; pricePaise?: number; durationDays?: number; isActive?: boolean }, ctx: AuditCtx) {
  // Price changes only affect FUTURE checkouts: Payment.amount is copied at checkout time.
  return prisma.$transaction(async (tx) => {
    const p = await tx.listingPlan.update({ where: { id }, data: patch });
    await audit(tx, ctx, 'PLAN_UPDATED', 'ListingPlan', id, { ...patch });
    return p;
  });
}
export async function createAmenity(input: { name: string; slug: string; category?: string }, ctx: AuditCtx) {
  return prisma.$transaction(async (tx) => {
    const a = await tx.amenity.create({ data: input });
    await audit(tx, ctx, 'AMENITY_CREATED', 'Amenity', a.id);
    return a;
  });
}
