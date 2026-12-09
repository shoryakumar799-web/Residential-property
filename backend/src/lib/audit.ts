import type { Prisma } from '@prisma/client';
import type { Request } from 'express';
import type { Db } from './prisma';

export interface AuditCtx { actorId?: string | null; ip?: string; userAgent?: string }

export const ctxOf = (req: Request): AuditCtx => ({
  actorId: req.user?.id ?? null,
  ip: req.ip,
  userAgent: req.get('user-agent')?.slice(0, 300),
});

export async function audit(
  db: Db,
  ctx: AuditCtx,
  action: string,
  entityType: string,
  entityId?: string | null,
  metadata?: Prisma.InputJsonValue,
) {
  await db.auditLog.create({
    data: {
      actorId: ctx.actorId ?? null,
      action,
      entityType,
      entityId: entityId ?? null,
      metadata,
      ipAddress: ctx.ip,
      userAgent: ctx.userAgent,
    },
  });
}
