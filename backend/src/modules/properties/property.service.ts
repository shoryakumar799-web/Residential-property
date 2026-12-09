import { Prisma, type Property } from '@prisma/client';
import { audit, type AuditCtx } from '../../lib/audit';
import { E } from '../../lib/errors';
import { notify } from '../../lib/notify';
import { pageArgs, pageMeta, type Pagination } from '../../lib/pagination';
import { prisma } from '../../lib/prisma';
import { canManage, isAgencyManager, managedPropertyWhere } from '../../lib/scope';
import { imageUrl, removeFile, requireKind, saveFile } from '../../lib/storage';
import type { AuthUser } from '../../middleware/auth';
import type { CreatePropertyInput, SearchQuery, UpdatePropertyInput } from './property.schemas';
import { MATERIAL_KEYS, MAX_IMAGES, MIN_IMAGES_TO_SUBMIT, changed, ruleIssues } from './property.rules';

// ───────────── shapes ─────────────
const summarySelect = {
  id: true, title: true, category: true, price: true, bedrooms: true, bathrooms: true, carpetArea: true,
  builtUpArea: true, plotArea: true, furnishing: true, constructionAgeYears: true, coveredParking: true, openParking: true,
  locality: true, city: true, state: true, pinCode: true, latitude: true, longitude: true,
  reraApplicable: true, reraNumber: true, status: true, verificationStatus: true, featuredUntil: true, publishedAt: true, createdAt: true,
  images: { orderBy: [{ isPrimary: 'desc' }, { position: 'asc' }], take: 1, select: { id: true, url: true, caption: true } },
} satisfies Prisma.PropertySelect;

const detailInclude = {
  images: { orderBy: [{ isPrimary: 'desc' }, { position: 'asc' }] },
  amenities: { include: { amenity: true } },
  owner: { select: { id: true, name: true, identityVerified: true, createdAt: true } },
  agency: { select: { id: true, name: true, logoUrl: true, reraAgentNumber: true } },
} satisfies Prisma.PropertyInclude;

const withFeatured = <T extends { featuredUntil: Date | null }>(p: T) => ({ ...p, isFeatured: !!p.featuredUntil && p.featuredUntil > new Date() });

const PRIVATE_KEYS = ['rejectionReason', 'reviewedById', 'reviewedAt', 'submittedAt', 'ownershipNotes', 'assignedAgentId', 'archivedAt', 'soldAt'] as const;
function publicView<T extends Record<string, unknown>>(p: T) {
  const c: Record<string, unknown> = { ...p };
  for (const k of PRIVATE_KEYS) delete c[k];
  return c;
}

// ───────────── search ─────────────
const range = (min?: number, max?: number) => (min === undefined && max === undefined ? undefined : { gte: min, lte: max });

export function buildSearchWhere(q: SearchQuery): Prisma.PropertyWhereInput {
  const and: Prisma.PropertyWhereInput[] = [];
  // Only PUBLISHED listings from ACTIVE owners are ever publicly searchable.
  const where: Prisma.PropertyWhereInput = { status: 'PUBLISHED', owner: { status: 'ACTIVE' }, AND: and };
  const ci = (v: string) => ({ equals: v, mode: 'insensitive' as const });

  if (q.q) and.push({ OR: ['title', 'locality', 'city', 'addressLine1'].map((f) => ({ [f]: { contains: q.q, mode: 'insensitive' } })) as Prisma.PropertyWhereInput[] });
  if (q.city) where.city = ci(q.city);
  if (q.state) where.state = ci(q.state);
  if (q.locality) where.locality = ci(q.locality);
  if (q.pinCode) where.pinCode = q.pinCode;
  if (q.category) where.category = { in: q.category };
  if (q.furnishing) where.furnishing = { in: q.furnishing };
  if (q.ownershipType) where.ownershipType = { in: q.ownershipType };
  const price = range(q.minPrice, q.maxPrice);
  if (price) where.price = price;
  const beds = range(q.minBedrooms, q.maxBedrooms);
  if (beds) where.bedrooms = beds;
  if (q.minBathrooms !== undefined) where.bathrooms = { gte: q.minBathrooms };
  if (q.maxAge !== undefined) where.constructionAgeYears = { lte: q.maxAge };
  const area = range(q.minArea, q.maxArea);
  if (area) and.push({ OR: [{ carpetArea: area }, { plotArea: area }] });
  if (q.hasParking) and.push({ OR: [{ coveredParking: { gt: 0 } }, { openParking: { gt: 0 } }] });
  if (q.rera !== undefined) where.reraApplicable = q.rera;
  if (q.verifiedOnly) where.verificationStatus = 'VERIFIED';
  for (const slug of q.amenities ?? []) and.push({ amenities: { some: { amenity: { slug } } } });
  if (q.lat !== undefined && q.lng !== undefined && q.radiusKm !== undefined) {
    // Bounding-box approximation of a radius; exact enough for a listing page.
    const dLat = q.radiusKm / 111.32;
    const dLng = q.radiusKm / (111.32 * Math.max(Math.cos((q.lat * Math.PI) / 180), 0.01));
    where.latitude = { gte: q.lat - dLat, lte: q.lat + dLat };
    where.longitude = { gte: q.lng - dLng, lte: q.lng + dLng };
  }
  return where;
}

const orderFor = (sort: SearchQuery['sort']): Prisma.PropertyOrderByWithRelationInput[] => {
  const tie = { id: 'asc' } as const;
  switch (sort) {
    case 'newest': return [{ publishedAt: 'desc' }, tie];
    case 'price_asc': return [{ price: 'asc' }, tie];
    case 'price_desc': return [{ price: 'desc' }, tie];
    case 'area_desc': return [{ carpetArea: { sort: 'desc', nulls: 'last' } }, { plotArea: { sort: 'desc', nulls: 'last' } }, tie];
    default: return [{ featuredUntil: { sort: 'desc', nulls: 'last' } }, { publishedAt: 'desc' }, tie]; // paid promotions first
  }
};

async function favoriteIds(userId: string | undefined, ids: string[]) {
  if (!userId || !ids.length) return new Set<string>();
  const f = await prisma.favorite.findMany({ where: { userId, propertyId: { in: ids } }, select: { propertyId: true } });
  return new Set(f.map((x) => x.propertyId));
}

export async function search(q: SearchQuery, viewer?: AuthUser) {
  const where = buildSearchWhere(q);
  const [total, rows] = await Promise.all([
    prisma.property.count({ where }),
    prisma.property.findMany({ where, orderBy: orderFor(q.sort), select: summarySelect, ...pageArgs(q) }),
  ]);
  const favs = await favoriteIds(viewer?.id, rows.map((r) => r.id));
  return { items: rows.map((r) => ({ ...withFeatured(r), isFavorite: favs.has(r.id) })), meta: pageMeta(q, total) };
}

// ───────────── detail ─────────────
export async function getDetail(id: string, viewer?: AuthUser) {
  const p = await prisma.property.findUnique({ where: { id }, include: { ...detailInclude, owner: { select: { ...detailInclude.owner.select, status: true } } } });
  if (!p) throw E.notFound('Property not found');
  const manager = viewer ? canManage(viewer, p) : false;
  const admin = viewer?.role === 'ADMIN';
  const publiclyVisible = p.status === 'PUBLISHED' && p.owner.status === 'ACTIVE';
  if (!publiclyVisible && !manager && !admin) throw E.notFound('Property not found');
  if (publiclyVisible && !manager) {
    prisma.property.update({ where: { id }, data: { viewCount: { increment: 1 } } }).catch(() => undefined);
  }
  const { owner: { status: _s, ...owner }, ...rest } = p;
  const base = withFeatured({ ...rest, owner });
  const isFavorite = viewer ? (await favoriteIds(viewer.id, [id])).has(id) : false;
  return { ...(manager || admin ? base : publicView(base)), isFavorite, canEdit: manager };
}

// ───────────── helpers ─────────────
async function loadManaged(user: AuthUser, id: string): Promise<Property> {
  const p = await prisma.property.findUnique({ where: { id } });
  if (!p) throw E.notFound('Property not found');
  if (!canManage(user, p)) throw E.forbidden('You do not manage this property');
  return p;
}

async function resolveAssignee(user: AuthUser, assignedAgentId: string | null | undefined) {
  if (assignedAgentId === undefined) return undefined;
  if (assignedAgentId === null) return null;
  if (!isAgencyManager(user)) throw E.forbidden('Only agency owners and managers can assign listings');
  const m = await prisma.user.findFirst({ where: { id: assignedAgentId, agencyId: user.agencyId, status: 'ACTIVE' }, select: { id: true } });
  if (!m) throw E.unprocessable('assignedAgentId must be an active member of your agency');
  return m.id;
}

async function assertAmenities(ids: string[]) {
  if (new Set(ids).size !== ids.length) throw E.unprocessable('Duplicate amenityIds');
  if ((await prisma.amenity.count({ where: { id: { in: ids } } })) !== ids.length) throw E.unprocessable('Unknown amenityIds');
}

function assertRules(p: Record<string, unknown>, mode: 'draft' | 'submit') {
  const issues = ruleIssues(p, mode);
  if (issues.length) throw E.unprocessable('Property data is inconsistent or incomplete', issues);
}

// ───────────── create / update ─────────────
export async function createProperty(user: AuthUser, input: CreatePropertyInput, ctx: AuditCtx) {
  assertRules(input, 'draft');
  const { amenityIds, assignedAgentId, ...data } = input;
  if (amenityIds?.length) await assertAmenities(amenityIds);
  const assignee = await resolveAssignee(user, assignedAgentId);
  return prisma.$transaction(async (tx) => {
    const p = await tx.property.create({
      data: {
        ...data,
        ownerId: user.id,
        agencyId: user.agencyId, // derived from the account, never from the request
        assignedAgentId: assignee ?? null,
        status: 'DRAFT',
        verificationStatus: 'UNVERIFIED',
        amenities: amenityIds?.length ? { create: amenityIds.map((amenityId) => ({ amenityId })) } : undefined,
      },
    });
    await audit(tx, ctx, 'PROPERTY_CREATED', 'Property', p.id, { category: p.category, price: Number(p.price) });
    return p;
  });
}

export async function updateProperty(user: AuthUser, id: string, input: UpdatePropertyInput, ctx: AuditCtx) {
  const existing = await loadManaged(user, id);
  if (['ARCHIVED', 'SOLD'].includes(existing.status)) throw E.conflict(`A ${existing.status.toLowerCase()} listing cannot be edited`, 'INVALID_STATE');
  if (existing.status === 'PENDING_REVIEW') throw E.conflict('Listing is under review. Withdraw it before editing.', 'INVALID_STATE');
  const { amenityIds, assignedAgentId, ...data } = input;
  const merged = { ...existing, ...data };
  assertRules(merged, existing.status === 'PUBLISHED' ? 'submit' : 'draft');
  if (amenityIds?.length) await assertAmenities(amenityIds);
  const assignee = await resolveAssignee(user, assignedAgentId);

  const materialChange = MATERIAL_KEYS.some((k) => k in data && changed((data as Record<string, unknown>)[k], (existing as Record<string, unknown>)[k]));
  const backToReview = existing.status === 'PUBLISHED' && materialChange;

  return prisma.$transaction(async (tx) => {
    if (amenityIds) {
      await tx.propertyAmenity.deleteMany({ where: { propertyId: id } });
      if (amenityIds.length) await tx.propertyAmenity.createMany({ data: amenityIds.map((amenityId) => ({ propertyId: id, amenityId })) });
    }
    const p = await tx.property.update({
      where: { id },
      data: {
        ...data,
        ...(assignee !== undefined ? { assignedAgentId: assignee } : {}),
        // Rejected listings stay rejected until resubmitted; edited published listings re-enter review.
        ...(backToReview
          ? { status: 'PENDING_REVIEW', submittedAt: new Date(), verificationStatus: existing.verificationStatus === 'VERIFIED' ? 'UNVERIFIED' : existing.verificationStatus }
          : {}),
      },
    });
    await audit(tx, ctx, 'PROPERTY_UPDATED', 'Property', id, {
      fields: Object.keys(input),
      backToReview,
      ...('price' in data && changed(data.price, existing.price) ? { priceFrom: Number(existing.price), priceTo: Number(p.price) } : {}),
    });
    return p;
  });
}

export async function archiveProperty(user: AuthUser, id: string, ctx: AuditCtx) {
  const p = await loadManaged(user, id);
  if (p.status === 'ARCHIVED') throw E.conflict('Already archived', 'INVALID_STATE');
  await prisma.$transaction(async (tx) => {
    await tx.property.update({ where: { id }, data: { status: 'ARCHIVED', archivedAt: new Date(), featuredUntil: null } });
    await audit(tx, ctx, 'PROPERTY_ARCHIVED', 'Property', id, { from: p.status });
  });
}

async function transition(id: string, from: Property['status'][], data: Prisma.PropertyUpdateManyMutationInput, tx: Prisma.TransactionClient) {
  // Compare-and-set: the status check is part of the UPDATE so two concurrent callers cannot both win.
  const r = await tx.property.updateMany({ where: { id, status: { in: from } }, data });
  if (r.count !== 1) throw E.conflict(`Listing must be ${from.join(' or ')} for this action`, 'INVALID_STATE');
}

export async function submitProperty(user: AuthUser, id: string, ctx: AuditCtx) {
  const p = await loadManaged(user, id);
  if (!['DRAFT', 'REJECTED'].includes(p.status)) throw E.conflict('Only draft or rejected listings can be submitted', 'INVALID_STATE');
  assertRules(p, 'submit');
  const images = await prisma.propertyImage.count({ where: { propertyId: id } });
  if (images < MIN_IMAGES_TO_SUBMIT) throw E.unprocessable(`At least ${MIN_IMAGES_TO_SUBMIT} photos are required`, [{ field: 'images', message: `Upload at least ${MIN_IMAGES_TO_SUBMIT} photos` }]);
  await prisma.$transaction(async (tx) => {
    await transition(id, ['DRAFT', 'REJECTED'], { status: 'PENDING_REVIEW', submittedAt: new Date(), rejectionReason: null }, tx);
    await audit(tx, ctx, 'PROPERTY_SUBMITTED', 'Property', id);
  });
}

export async function withdrawProperty(user: AuthUser, id: string, ctx: AuditCtx) {
  await loadManaged(user, id);
  await prisma.$transaction(async (tx) => {
    await transition(id, ['PENDING_REVIEW'], { status: 'DRAFT' }, tx);
    await audit(tx, ctx, 'PROPERTY_WITHDRAWN', 'Property', id);
  });
}

export async function markSold(user: AuthUser, id: string, ctx: AuditCtx) {
  await loadManaged(user, id);
  await prisma.$transaction(async (tx) => {
    await transition(id, ['PUBLISHED'], { status: 'SOLD', soldAt: new Date(), featuredUntil: null }, tx);
    await audit(tx, ctx, 'PROPERTY_SOLD', 'Property', id);
  });
}

// ───────────── admin moderation ─────────────
export async function approveProperty(adminId: string, id: string, ctx: AuditCtx) {
  const p = await prisma.property.findUnique({ where: { id } });
  if (!p) throw E.notFound('Property not found');
  // Re-validate at approval time: never publish something that fails the completeness rules.
  assertRules(p, 'submit');
  await prisma.$transaction(async (tx) => {
    await transition(id, ['PENDING_REVIEW'], { status: 'PUBLISHED', publishedAt: p.publishedAt ?? new Date(), reviewedById: adminId, reviewedAt: new Date(), rejectionReason: null }, tx);
    await audit(tx, ctx, 'PROPERTY_APPROVED', 'Property', id);
    await notify(tx, p.ownerId, 'LISTING_APPROVED', 'Your listing is live', `"${p.title}" has been approved and is now visible to buyers.`, { propertyId: id });
  });
}

export async function rejectProperty(adminId: string, id: string, reason: string, ctx: AuditCtx) {
  const p = await prisma.property.findUnique({ where: { id } });
  if (!p) throw E.notFound('Property not found');
  await prisma.$transaction(async (tx) => {
    await transition(id, ['PENDING_REVIEW'], { status: 'REJECTED', rejectionReason: reason, reviewedById: adminId, reviewedAt: new Date() }, tx);
    await audit(tx, ctx, 'PROPERTY_REJECTED', 'Property', id, { reason });
    await notify(tx, p.ownerId, 'LISTING_REJECTED', 'Listing needs changes', `"${p.title}" was not approved: ${reason}`, { propertyId: id });
  });
}

export async function adminArchive(id: string, reason: string, ctx: AuditCtx) {
  const p = await prisma.property.findUnique({ where: { id } });
  if (!p) throw E.notFound('Property not found');
  if (p.status === 'ARCHIVED') throw E.conflict('Already archived', 'INVALID_STATE');
  await prisma.$transaction(async (tx) => {
    await tx.property.update({ where: { id }, data: { status: 'ARCHIVED', archivedAt: new Date(), featuredUntil: null } });
    await audit(tx, ctx, 'PROPERTY_ARCHIVED_BY_ADMIN', 'Property', id, { reason, from: p.status });
    await notify(tx, p.ownerId, 'SYSTEM', 'Listing removed', `"${p.title}" was removed by a moderator: ${reason}`, { propertyId: id });
  });
}

// ───────────── images ─────────────
export async function addImages(user: AuthUser, id: string, files: Express.Multer.File[], ctx: AuditCtx) {
  const p = await loadManaged(user, id);
  if (['ARCHIVED', 'SOLD'].includes(p.status)) throw E.conflict('Cannot modify photos of this listing', 'INVALID_STATE');
  if (!files.length) throw E.badRequest('No files received (use multipart field "images")');
  const existing = await prisma.propertyImage.findMany({ where: { propertyId: id }, select: { isPrimary: true, position: true } });
  if (existing.length + files.length > MAX_IMAGES) throw E.unprocessable(`A listing can have at most ${MAX_IMAGES} photos`);
  const kinds = files.map((f) => requireKind(f.buffer, ['image/jpeg', 'image/png', 'image/webp'])); // validate ALL before writing ANY
  const keys: string[] = [];
  try {
    for (let i = 0; i < files.length; i++) keys.push(await saveFile('image', files[i].buffer, kinds[i].ext));
    let pos = existing.reduce((m, x) => Math.max(m, x.position), -1) + 1;
    const hasPrimary = existing.some((x) => x.isPrimary);
    return await prisma.$transaction(async (tx) => {
      const rows = [];
      for (let i = 0; i < keys.length; i++) {
        rows.push(await tx.propertyImage.create({ data: { propertyId: id, storageKey: keys[i], url: imageUrl(keys[i]), position: pos++, isPrimary: !hasPrimary && i === 0 } }));
      }
      await audit(tx, ctx, 'PROPERTY_IMAGES_ADDED', 'Property', id, { count: rows.length });
      return rows;
    });
  } catch (e) {
    await Promise.all(keys.map((k) => removeFile('image', k)));
    throw e;
  }
}

export async function updateImage(user: AuthUser, id: string, imageId: string, patch: { caption?: string | null; position?: number; isPrimary?: true }) {
  await loadManaged(user, id);
  const img = await prisma.propertyImage.findFirst({ where: { id: imageId, propertyId: id } });
  if (!img) throw E.notFound('Image not found');
  return prisma.$transaction(async (tx) => {
    if (patch.isPrimary) await tx.propertyImage.updateMany({ where: { propertyId: id }, data: { isPrimary: false } });
    return tx.propertyImage.update({ where: { id: imageId }, data: patch });
  });
}

export async function deleteImage(user: AuthUser, id: string, imageId: string, ctx: AuditCtx) {
  const p = await loadManaged(user, id);
  const img = await prisma.propertyImage.findFirst({ where: { id: imageId, propertyId: id } });
  if (!img) throw E.notFound('Image not found');
  const count = await prisma.propertyImage.count({ where: { propertyId: id } });
  if (['PUBLISHED', 'PENDING_REVIEW'].includes(p.status) && count <= MIN_IMAGES_TO_SUBMIT)
    throw E.unprocessable(`A live listing needs at least ${MIN_IMAGES_TO_SUBMIT} photos`);
  await prisma.$transaction(async (tx) => {
    await tx.propertyImage.delete({ where: { id: imageId } });
    if (img.isPrimary) {
      const next = await tx.propertyImage.findFirst({ where: { propertyId: id }, orderBy: { position: 'asc' } });
      if (next) await tx.propertyImage.update({ where: { id: next.id }, data: { isPrimary: true } });
    }
    await audit(tx, ctx, 'PROPERTY_IMAGE_DELETED', 'Property', id, { imageId });
  });
  await removeFile('image', img.storageKey);
}

// ───────────── documents ─────────────
export async function addDocument(user: AuthUser, id: string, type: Prisma.PropertyDocumentCreateInput['type'], file: Express.Multer.File | undefined, ctx: AuditCtx) {
  const p = await loadManaged(user, id);
  if (p.status === 'ARCHIVED') throw E.conflict('Cannot modify an archived listing', 'INVALID_STATE');
  if (!file) throw E.badRequest('No file received (use multipart field "file")');
  const kind = requireKind(file.buffer, ['application/pdf', 'image/jpeg', 'image/png']);
  if ((await prisma.propertyDocument.count({ where: { propertyId: id } })) >= 30) throw E.unprocessable('Document limit reached');
  const key = await saveFile('private', file.buffer, kind.ext);
  try {
    return await prisma.$transaction(async (tx) => {
      const d = await tx.propertyDocument.create({
        data: { propertyId: id, uploadedById: user.id, type, fileName: file.originalname.replace(/[^\w.\- ]/g, '_').slice(0, 120), storageKey: key, mimeType: kind.mime, sizeBytes: file.size },
        select: { id: true, type: true, fileName: true, mimeType: true, sizeBytes: true, status: true, createdAt: true },
      });
      if (['UNVERIFIED', 'REJECTED'].includes(p.verificationStatus)) await tx.property.update({ where: { id }, data: { verificationStatus: 'IN_REVIEW' } });
      await audit(tx, ctx, 'PROPERTY_DOCUMENT_UPLOADED', 'Property', id, { documentId: d.id, type });
      return d;
    });
  } catch (e) {
    await removeFile('private', key);
    throw e;
  }
}

export async function getDocumentForDownload(user: AuthUser, id: string, docId: string, ctx: AuditCtx) {
  const p = await prisma.property.findUnique({ where: { id } });
  if (!p) throw E.notFound('Property not found');
  if (user.role !== 'ADMIN' && !canManage(user, p)) throw E.forbidden();
  const d = await prisma.propertyDocument.findFirst({ where: { id: docId, propertyId: id } });
  if (!d) throw E.notFound('Document not found');
  await audit(prisma, ctx, 'PROPERTY_DOCUMENT_DOWNLOADED', 'PropertyDocument', d.id);
  return d;
}

export async function listDocuments(user: AuthUser, id: string) {
  const p = await prisma.property.findUnique({ where: { id } });
  if (!p) throw E.notFound('Property not found');
  if (user.role !== 'ADMIN' && !canManage(user, p)) throw E.forbidden();
  return prisma.propertyDocument.findMany({
    where: { propertyId: id },
    orderBy: { createdAt: 'desc' },
    select: { id: true, type: true, fileName: true, mimeType: true, sizeBytes: true, status: true, reviewNote: true, createdAt: true, reviewedAt: true },
  });
}

export async function deleteDocument(user: AuthUser, id: string, docId: string, ctx: AuditCtx) {
  await loadManaged(user, id);
  const d = await prisma.propertyDocument.findFirst({ where: { id: docId, propertyId: id } });
  if (!d) throw E.notFound('Document not found');
  if (d.status === 'APPROVED') throw E.conflict('Approved documents cannot be deleted', 'INVALID_STATE');
  await prisma.$transaction(async (tx) => {
    await tx.propertyDocument.delete({ where: { id: docId } });
    await audit(tx, ctx, 'PROPERTY_DOCUMENT_DELETED', 'Property', id, { documentId: docId });
  });
  await removeFile('private', d.storageKey);
}

// ───────────── seller views ─────────────
export async function listMine(user: AuthUser, q: Pagination & { status?: Property['status']; q?: string }) {
  const and: Prisma.PropertyWhereInput[] = [managedPropertyWhere(user)];
  if (q.status) and.push({ status: q.status });
  else and.push({ status: { not: 'ARCHIVED' } });
  if (q.q) and.push({ OR: [{ title: { contains: q.q, mode: 'insensitive' } }, { city: { contains: q.q, mode: 'insensitive' } }] });
  const where = { AND: and };
  const [total, rows] = await Promise.all([
    prisma.property.count({ where }),
    prisma.property.findMany({
      where, orderBy: { updatedAt: 'desc' }, ...pageArgs(q),
      select: { ...summarySelect, rejectionReason: true, viewCount: true, _count: { select: { inquiries: true, favorites: true, visits: true } } },
    }),
  ]);
  return { items: rows.map(withFeatured), meta: pageMeta(q, total) };
}

export async function performance(user: AuthUser, id: string) {
  const p = await loadManaged(user, id);
  const since = new Date(Date.now() - 30 * 86400_000);
  const [inq, inq30, fav, fav30, visits, visitsDone, convs, subs] = await Promise.all([
    prisma.inquiry.count({ where: { propertyId: id } }),
    prisma.inquiry.count({ where: { propertyId: id, createdAt: { gte: since } } }),
    prisma.favorite.count({ where: { propertyId: id } }),
    prisma.favorite.count({ where: { propertyId: id, createdAt: { gte: since } } }),
    prisma.propertyVisit.count({ where: { propertyId: id } }),
    prisma.propertyVisit.count({ where: { propertyId: id, status: 'COMPLETED' } }),
    prisma.conversation.count({ where: { propertyId: id } }),
    prisma.listingSubscription.findMany({ where: { propertyId: id, status: 'ACTIVE' }, select: { endsAt: true, plan: { select: { name: true } } } }),
  ]);
  return {
    propertyId: id,
    views: p.viewCount,
    inquiries: { total: inq, last30Days: inq30 },
    favorites: { total: fav, last30Days: fav30 },
    visits: { total: visits, completed: visitsDone },
    conversations: convs,
    inquiryRatePer100Views: p.viewCount ? Number(((inq / p.viewCount) * 100).toFixed(2)) : 0,
    activePromotions: subs,
    featuredUntil: p.featuredUntil,
  };
}

