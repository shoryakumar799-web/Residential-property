import { Router, type Request, type Response } from 'express';
import { isProd } from '../../config/env';
import { ctxOf } from '../../lib/audit';
import { AppError } from '../../lib/errors';
import { ah, ok } from '../../lib/http';
import { prisma } from '../../lib/prisma';
import { authenticate, me } from '../../middleware/auth';
import { authLimiter } from '../../middleware/rateLimit';
import { bodyOf, validate } from '../../middleware/validate';
import * as s from './auth.schemas';
import * as svc from './auth.service';

export const authRouter = Router();
const COOKIE = 'sn_refresh';
const cookieOpts = { httpOnly: true, secure: isProd, sameSite: 'strict' as const, path: '/api/v1/auth' };
const meta = (req: Request) => ({ ip: req.ip, userAgent: req.get('user-agent')?.slice(0, 300) });
const isMobile = (req: Request) => req.get('x-client-type') === 'mobile';

function sendSession(req: Request, res: Response, r: Awaited<ReturnType<typeof svc.loginAdmin>>) {
  // Web: refresh token travels only in an httpOnly cookie. Mobile (x-client-type: mobile): returned in the body.
  res.cookie(COOKIE, r.refreshToken, { ...cookieOpts, expires: r.refreshExpiresAt });
  ok(res, {
    user: svc.publicUser(r.user),
    accessToken: r.accessToken,
    expiresIn: r.expiresIn,
    ...(isMobile(req) ? { refreshToken: r.refreshToken } : {}),
  });
}

const refreshTokenFrom = (req: Request) => (req.cookies?.[COOKIE] as string | undefined) ?? (req.body?.refreshToken as string | undefined);

authRouter.post('/otp/request', authLimiter, validate({ body: s.otpRequestSchema }), ah(async (req, res) => {
  await svc.requestOtp(bodyOf(req));
  ok(res, { message: 'If the details are eligible, a verification code has been sent.' });
}));

authRouter.post('/otp/verify', authLimiter, validate({ body: s.otpVerifySchema }), ah(async (req, res) => {
  sendSession(req, res, await svc.verifyOtp(bodyOf(req), ctxOf(req), meta(req)));
}));

authRouter.post('/admin-login', authLimiter, validate({ body: s.loginSchema }), ah(async (req, res) => {
  const { email, password } = bodyOf<{ email: string; password: string }>(req);
  sendSession(req, res, await svc.loginAdmin(email, password, meta(req)));
}));

authRouter.post('/refresh', authLimiter, validate({ body: s.refreshSchema }), ah(async (req, res) => {
  const t = refreshTokenFrom(req);
  if (!t) throw new AppError(401, 'TOKEN_INVALID', 'Refresh token missing');
  sendSession(req, res, await svc.refresh(t, meta(req)));
}));

authRouter.post('/logout', validate({ body: s.refreshSchema }), ah(async (req, res) => {
  await svc.logout(refreshTokenFrom(req));
  res.clearCookie(COOKIE, cookieOpts);
  ok(res, { message: 'Logged out' });
}));

authRouter.post('/logout-all', authenticate, ah(async (req, res) => {
  await svc.logoutAll(me(req).id, ctxOf(req));
  res.clearCookie(COOKIE, cookieOpts);
  ok(res, { message: 'All sessions revoked' });
}));

authRouter.get('/me', authenticate, ah(async (req, res) => {
  ok(res, svc.publicUser(await prisma.user.findUniqueOrThrow({ where: { id: me(req).id } })));
}));

authRouter.patch('/me', authenticate, validate({ body: s.updateMeSchema }), ah(async (req, res) => {
  const b = bodyOf<{ name?: string }>(req);
  ok(res, svc.publicUser(await prisma.user.update({ where: { id: me(req).id }, data: b })));
}));

