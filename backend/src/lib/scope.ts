import type { Prisma } from '@prisma/client';
import type { AuthUser } from '../middleware/auth';

type Ownable = { ownerId: string; agencyId: string | null; assignedAgentId: string | null };

export const isAgencyManager = (u: AuthUser) => !!u.agencyId && (u.agencyRole === 'OWNER' || u.agencyRole === 'MANAGER');

/** May this user modify/see the leads of this property? (Admins are deliberately NOT included; they use /admin.) */
export function canManage(u: AuthUser, p: Ownable): boolean {
  if (p.ownerId === u.id || p.assignedAgentId === u.id) return true;
  return isAgencyManager(u) && p.agencyId === u.agencyId;
}

/** Prisma filter for "properties this user manages". */
export function managedPropertyWhere(u: AuthUser): Prisma.PropertyWhereInput {
  if (isAgencyManager(u)) return { OR: [{ agencyId: u.agencyId }, { ownerId: u.id }] };
  return { OR: [{ ownerId: u.id }, { assignedAgentId: u.id }] };
}

/** Who a buyer's inquiry/message is routed to. */
export const contactUserId = (p: { ownerId: string; assignedAgentId: string | null }) => p.assignedAgentId ?? p.ownerId;
