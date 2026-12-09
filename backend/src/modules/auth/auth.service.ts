import type { User } from '@prisma/client';
import { env } from '../../config/env';
import { audit, type AuditCtx } from '../../lib/audit';
import { randomUUID } from 'node:crypto';
import { randomToken, sha256 } from '../../lib/crypto';
import { AppError, E } from '../../lib/errors';
import { signAccess } from '../../lib/jwt';
import { burnPasswordCheck, hashPassword, verifyPassword } from '../../lib/password';
import { prisma } from '../../lib/prisma';
import { msg91OtpProvider } from '../../lib/msg91';

const MAX_FAILED = 5;
const LOCK_MIN = 15;

export const publicUser = (u: User) => ({
  id: u.id,
  email: u.email,
  name: u.name,
  phone: u.phone,
  phoneVerified: !!u.phoneVerifiedAt,
  role: u.role,
  emailVerified: !!u.emailVerifiedAt,
  identityVerified: u.identityVerified,
  agencyId: u.agencyId,
  agencyRole: u.agencyRole,
  createdAt: u.createdAt,
});

type OtpIdentity = {
  purpose: 'login' | 'register';
  name: string;
  email: string;
  phone: string;
  role?: 'BUYER' | 'SELLER';
};

const sameIdentity = (user: User, input: OtpIdentity) =>
  user.email === input.email.toLowerCase() && user.phone === input.phone && user.name === input.name && user.role !== 'ADMIN';

export async function requestOtp(input: OtpIdentity) {
  msg91OtpProvider.assertConfigured();
  const existing = await prisma.user.findFirst({
    where: { OR: [{ email: input.email.toLowerCase() }, { phone: input.phone }] },
  });
  const eligible =
    input.purpose === 'register'
      ? !existing
      : !!existing && sameIdentity(existing, input) && existing.status === 'ACTIVE';
  if (eligible) await msg91OtpProvider.request(input.phone);
}

async function issueTokens(user: User, meta: { ip?: string; userAgent?: string }, familyId?: string) {
  const refreshToken = randomToken();
  const expiresAt = new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 86400_000);
  await prisma.refreshToken.create({
    data: {
      userId: user.id,
      tokenHash: sha256(refreshToken),
      familyId: familyId ?? randomUUID(),
      expiresAt,
      ip: meta.ip,
      userAgent: meta.userAgent,
    },
  });
  return { accessToken: signAccess(user.id, user.tokenVersion), expiresIn: env.ACCESS_TOKEN_TTL_MIN * 60, refreshToken, refreshExpiresAt: expiresAt };
}

export async function verifyOtp(input: OtpIdentity & { otp: string }, ctx: AuditCtx, meta: { ip?: string; userAgent?: string }) {
  if (!(await msg91OtpProvider.verify(input.phone, input.otp))) {
    throw new AppError(401, 'INVALID_OTP', 'The code is invalid or has expired.');
  }

  const user = await prisma.user.findFirst({
    where: { OR: [{ email: input.email.toLowerCase() }, { phone: input.phone }] },
  });
  let authenticatedUser: User;
  if (input.purpose === 'register') {
    if (user) throw E.conflict('An account already exists for this email or mobile number.', 'ACCOUNT_EXISTS');
    if (!input.role) throw E.badRequest('Choose whether you are buying or selling.');
    authenticatedUser = await prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          email: input.email.toLowerCase(),
          passwordHash: await hashPassword(randomToken()),
          name: input.name,
          phone: input.phone,
          phoneVerifiedAt: new Date(),
          role: input.role,
        },
      });
      await audit(tx, { ...ctx, actorId: created.id }, 'AUTH_REGISTER', 'User', created.id, { role: created.role });
      return created;
    });
  } else {
    if (!user || !sameIdentity(user, input) || user.status !== 'ACTIVE') {
      throw new AppError(401, 'INVALID_OTP', 'The code is invalid or has expired.');
    }
    authenticatedUser = await prisma.user.update({
      where: { id: user.id },
      data: { phoneVerifiedAt: user.phoneVerifiedAt ?? new Date(), lastLoginAt: new Date() },
    });
    await audit(prisma, { ...ctx, actorId: user.id }, 'AUTH_LOGIN', 'User', user.id);
  }
  return { user: authenticatedUser, ...(await issueTokens(authenticatedUser, meta)) };
}

export async function loginAdmin(email: string, password: string, meta: { ip?: string; userAgent?: string }) {
  const configuredEmail = env.SEED_ADMIN_EMAIL?.toLowerCase();
  const user = configuredEmail && email.toLowerCase() === configuredEmail
    ? await prisma.user.findUnique({ where: { email: configuredEmail } })
    : null;
  const invalid = new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
  if (!user || user.role !== 'ADMIN') {
    await burnPasswordCheck(password);
    throw invalid;
  }
  if (user.lockedUntil && user.lockedUntil > new Date()) throw E.tooMany('Too many failed attempts. Try again later.', 'ACCOUNT_LOCKED');
  if (!(await verifyPassword(user.passwordHash, password))) {
    const attempts = user.failedLoginAttempts + 1;
    await prisma.user.update({
      where: { id: user.id },
      data: attempts >= MAX_FAILED
        ? { failedLoginAttempts: 0, lockedUntil: new Date(Date.now() + LOCK_MIN * 60_000) }
        : { failedLoginAttempts: attempts },
    });
    await audit(prisma, { actorId: user.id, ip: meta.ip, userAgent: meta.userAgent }, 'AUTH_LOGIN_FAILED', 'User', user.id);
    throw invalid;
  }
  if (user.status !== 'ACTIVE') throw new AppError(403, 'ACCOUNT_SUSPENDED', 'This account has been suspended');
  const fresh = await prisma.user.update({ where: { id: user.id }, data: { failedLoginAttempts: 0, lockedUntil: null, lastLoginAt: new Date() } });
  await audit(prisma, { actorId: user.id, ip: meta.ip, userAgent: meta.userAgent }, 'AUTH_LOGIN', 'User', user.id);
  return { user: fresh, ...(await issueTokens(fresh, meta)) };
}

export async function refresh(rawToken: string, meta: { ip?: string; userAgent?: string }) {
  const rec = await prisma.refreshToken.findUnique({ where: { tokenHash: sha256(rawToken) }, include: { user: true } });
  const bad = new AppError(401, 'TOKEN_INVALID', 'Invalid refresh token');
  if (!rec) throw bad;
  if (rec.revokedAt) {
    // A rotated token was presented again: treat as theft and kill the whole family.
    await prisma.refreshToken.updateMany({ where: { familyId: rec.familyId, revokedAt: null }, data: { revokedAt: new Date() } });
    await audit(prisma, { actorId: rec.userId, ip: meta.ip }, 'AUTH_REFRESH_REUSE_DETECTED', 'User', rec.userId);
    throw new AppError(401, 'TOKEN_REUSED', 'Refresh token reuse detected; please sign in again');
  }
  if (rec.expiresAt < new Date()) throw bad;
  if (rec.user.status !== 'ACTIVE') throw new AppError(403, 'ACCOUNT_SUSPENDED', 'This account has been suspended');
  if (
    (rec.user.role === 'ADMIN' && rec.user.email !== env.SEED_ADMIN_EMAIL?.toLowerCase()) ||
    (rec.user.role !== 'ADMIN' && !rec.user.phoneVerifiedAt)
  ) {
    throw bad;
  }
  // Rotate atomically: only one concurrent caller can win the revoke.
  const rotated = await prisma.refreshToken.updateMany({ where: { id: rec.id, revokedAt: null }, data: { revokedAt: new Date() } });
  if (rotated.count !== 1) throw bad;
  return { user: rec.user, ...(await issueTokens(rec.user, meta, rec.familyId)) };
}

export async function logout(rawToken: string | undefined) {
  if (!rawToken) return;
  const rec = await prisma.refreshToken.findUnique({ where: { tokenHash: sha256(rawToken) } });
  if (rec) await prisma.refreshToken.updateMany({ where: { familyId: rec.familyId, revokedAt: null }, data: { revokedAt: new Date() } });
}

export async function logoutAll(userId: string, ctx: AuditCtx) {
  await prisma.$transaction([
    prisma.user.update({ where: { id: userId }, data: { tokenVersion: { increment: 1 } } }),
    prisma.refreshToken.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } }),
  ]);
  await audit(prisma, ctx, 'AUTH_LOGOUT_ALL', 'User', userId);
}

