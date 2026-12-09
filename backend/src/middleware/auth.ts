import type { AgencyRole, Role } from '@prisma/client';
import type { NextFunction, Request, Response } from 'express';
import { env } from '../config/env';
import { E, AppError } from '../lib/errors';
import { ah } from '../lib/http';
import { verifyAccess } from '../lib/jwt';
import { prisma } from '../lib/prisma';

export interface AuthUser {
  id: string;
  name: string;
  role: Role;
  agencyId: string | null;
  agencyRole: AgencyRole | null;
  emailVerified: boolean;
  phoneVerified: boolean;
  identityVerified: boolean;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

async function loadUser(req: Request) {
  const h = req.headers.authorization;
  if (!h?.startsWith('Bearer ')) throw E.unauthorized();
  let claims;
  try {
    claims = verifyAccess(h.slice(7));
  } catch {
    throw new AppError(401, 'TOKEN_INVALID', 'Invalid or expired access token');
  }
  // Role, status and agency membership always come from the database, never from the token.
  const u = await prisma.user.findUnique({ where: { id: claims.sub } });
  if (!u || u.tokenVersion !== claims.tv) throw new AppError(401, 'TOKEN_INVALID', 'Invalid or expired access token');
  if (u.status !== 'ACTIVE') throw new AppError(403, 'ACCOUNT_SUSPENDED', 'This account has been suspended');
  if (u.role === 'ADMIN' && u.email !== env.SEED_ADMIN_EMAIL?.toLowerCase()) {
    throw new AppError(403, 'ADMIN_ACCESS_DISABLED', 'Administrator access is not configured for this account');
  }
  if (u.role !== 'ADMIN' && !u.phoneVerifiedAt) {
    throw new AppError(403, 'PHONE_NOT_VERIFIED', 'Verify your mobile number to continue');
  }
  req.user = {
    id: u.id,
    name: u.name,
    role: u.role,
    agencyId: u.agencyId,
    agencyRole: u.agencyRole,
    emailVerified: !!u.emailVerifiedAt,
    phoneVerified: !!u.phoneVerifiedAt,
    identityVerified: u.identityVerified,
  };
}

export const authenticate = ah(async (req, _res, next) => {
  await loadUser(req);
  next();
});

/** Anonymous allowed; a *present but invalid* token is still rejected. */
export const optionalAuth = ah(async (req, _res, next) => {
  if (req.headers.authorization) await loadUser(req);
  next();
});

export const requireRole =
  (...roles: Role[]) =>
  (req: Request, _res: Response, next: NextFunction) =>
    req.user && roles.includes(req.user.role) ? next() : next(E.forbidden());

export const requireVerifiedPhone = (req: Request, _res: Response, next: NextFunction) =>
  req.user?.phoneVerified ? next() : next(new AppError(403, 'PHONE_NOT_VERIFIED', 'Verify your mobile number to continue'));

export const me = (req: Request): AuthUser => {
  if (!req.user) throw E.unauthorized();
  return req.user;
};
