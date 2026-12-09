import type { AgencyRole } from '@prisma/client';
import { audit, type AuditCtx } from '../../lib/audit';
import { E } from '../../lib/errors';
import { prisma } from '../../lib/prisma';
import type { AuthUser } from '../../middleware/auth';

type AgencyInput = { name: string; description?: string | null; reraAgentNumber?: string | null; email?: string | null; phone?: string | null; website?: string | null; city?: string | null; state?: string | null };

export async function createAgency(user: AuthUser, input: AgencyInput, ctx: AuditCtx) {
  if (user.role !== 'AGENT') throw E.forbidden('Only agent accounts can create an agency');
  if (user.agencyId) throw E.conflict('You already belong to an agency', 'ALREADY_IN_AGENCY');
  return prisma.$transaction(async (tx) => {
    const agency = await tx.agency.create({ data: { ...input, ownerId: user.id } });
    await tx.user.update({ where: { id: user.id }, data: { agencyId: agency.id, agencyRole: 'OWNER' } });
    // Existing personal listings become agency listings so the whole team can work the leads.
    await tx.property.updateMany({ where: { ownerId: user.id, agencyId: null }, data: { agencyId: agency.id } });
    await audit(tx, ctx, 'AGENCY_CREATED', 'Agency', agency.id);
    return agency;
  });
}

export async function getMyAgency(user: AuthUser) {
  if (!user.agencyId) throw E.notFound('You do not belong to an agency');
  const a = await prisma.agency.findUniqueOrThrow({ where: { id: user.agencyId }, include: { _count: { select: { members: true, properties: true } } } });
  return { ...a, myRole: user.agencyRole };
}

export async function updateAgency(user: AuthUser, patch: Partial<AgencyInput>, ctx: AuditCtx) {
  if (!user.agencyId || user.agencyRole !== 'OWNER') throw E.forbidden('Only the agency owner can edit the agency');
  return prisma.$transaction(async (tx) => {
    const a = await tx.agency.update({ where: { id: user.agencyId! }, data: patch });
    await audit(tx, ctx, 'AGENCY_UPDATED', 'Agency', a.id, { fields: Object.keys(patch) });
    return a;
  });
}

function requireManager(user: AuthUser) {
  if (!user.agencyId || !(user.agencyRole === 'OWNER' || user.agencyRole === 'MANAGER')) throw E.forbidden('Agency owners and managers only');
  return user.agencyId;
}

export async function listMembers(user: AuthUser) {
  const agencyId = requireManager(user);
  return prisma.user.findMany({
    where: { agencyId }, orderBy: { createdAt: 'asc' },
    select: { id: true, name: true, email: true, phone: true, agencyRole: true, status: true, createdAt: true, _count: { select: { ownedProperties: true, assignedInquiries: true } } },
  });
}

export async function addMember(user: AuthUser, email: string, role: AgencyRole, ctx: AuditCtx) {
  const agencyId = requireManager(user);
  if (role === 'OWNER') throw E.unprocessable('An agency has exactly one owner');
  if (role === 'MANAGER' && user.agencyRole !== 'OWNER') throw E.forbidden('Only the owner can add managers');
  // One generic answer for every "not eligible" reason so this cannot be used to probe accounts.
  const target = await prisma.user.findFirst({ where: { email, role: 'AGENT', status: 'ACTIVE', agencyId: null, emailVerifiedAt: { not: null } } });
  if (!target) throw E.notFound('No eligible agent account found for that email (must be a verified agent not already in an agency)');
  return prisma.$transaction(async (tx) => {
    const r = await tx.user.updateMany({ where: { id: target.id, agencyId: null }, data: { agencyId, agencyRole: role } });
    if (r.count !== 1) throw E.conflict('That agent just joined another agency');
    await audit(tx, ctx, 'AGENCY_MEMBER_ADDED', 'Agency', agencyId, { userId: target.id, role });
    return { id: target.id, name: target.name, email: target.email, agencyRole: role };
  });
}

export async function changeMemberRole(user: AuthUser, memberId: string, role: AgencyRole, ctx: AuditCtx) {
  const agencyId = requireManager(user);
  if (user.agencyRole !== 'OWNER') throw E.forbidden('Only the owner can change roles');
  if (role === 'OWNER') throw E.unprocessable('Ownership transfer is not supported');
  const m = await prisma.user.findFirst({ where: { id: memberId, agencyId } });
  if (!m) throw E.notFound('Member not found');
  if (m.agencyRole === 'OWNER') throw E.unprocessable('The owner role cannot be changed');
  await prisma.$transaction(async (tx) => {
    await tx.user.update({ where: { id: memberId }, data: { agencyRole: role } });
    await audit(tx, ctx, 'AGENCY_MEMBER_ROLE_CHANGED', 'Agency', agencyId, { userId: memberId, role });
  });
}

export async function removeMember(user: AuthUser, memberId: string, ctx: AuditCtx) {
  const agencyId = requireManager(user);
  const m = await prisma.user.findFirst({ where: { id: memberId, agencyId } });
  if (!m) throw E.notFound('Member not found');
  if (m.agencyRole === 'OWNER') throw E.unprocessable('The owner cannot be removed');
  if (m.agencyRole === 'MANAGER' && user.agencyRole !== 'OWNER') throw E.forbidden('Only the owner can remove managers');
  const agency = await prisma.agency.findUniqueOrThrow({ where: { id: agencyId } });
  await prisma.$transaction(async (tx) => {
    // Agency inventory and leads stay with the agency, not with the person who leaves.
    await tx.property.updateMany({ where: { agencyId, ownerId: memberId }, data: { ownerId: agency.ownerId } });
    await tx.property.updateMany({ where: { agencyId, assignedAgentId: memberId }, data: { assignedAgentId: null } });
    await tx.inquiry.updateMany({ where: { assignedToId: memberId, property: { agencyId } }, data: { assignedToId: null } });
    await tx.conversation.updateMany({ where: { sellerId: memberId, property: { agencyId } }, data: { sellerId: agency.ownerId } });
    await tx.user.update({ where: { id: memberId }, data: { agencyId: null, agencyRole: null } });
    await audit(tx, ctx, 'AGENCY_MEMBER_REMOVED', 'Agency', agencyId, { userId: memberId });
  });
}
