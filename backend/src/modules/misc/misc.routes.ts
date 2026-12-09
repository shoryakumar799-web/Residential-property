import { Router } from 'express';
import { UserVerificationType } from '@prisma/client';
import { z } from 'zod';
import { ctxOf, audit } from '../../lib/audit';
import { E } from '../../lib/errors';
import { ah, created, ok, param } from '../../lib/http';
import { idParam, paginationQuery, pageArgs, pageMeta, type Pagination } from '../../lib/pagination';
import { prisma } from '../../lib/prisma';
import { requireKind, saveFile, removeFile } from '../../lib/storage';
import { authenticate, me } from '../../middleware/auth';
import { documentUpload } from '../../middleware/upload';
import { queryOf, validate } from '../../middleware/validate';

export const miscRouter = Router();

// ── amenities (public catalogue) ──
miscRouter.get('/amenities', ah(async (_req, res) => ok(res, await prisma.amenity.findMany({ orderBy: [{ category: 'asc' }, { name: 'asc' }] }))));

// ── notifications ──
miscRouter.get('/notifications', authenticate, validate({ query: paginationQuery.extend({ unread: z.enum(['true', 'false']).optional() }) }), ah(async (req, res) => {
  const q = queryOf<Pagination & { unread?: 'true' | 'false' }>(req);
  const where = { userId: me(req).id, ...(q.unread === 'true' ? { readAt: null } : {}) };
  const [total, unread, rows] = await Promise.all([
    prisma.notification.count({ where }),
    prisma.notification.count({ where: { userId: me(req).id, readAt: null } }),
    prisma.notification.findMany({ where, orderBy: { createdAt: 'desc' }, ...pageArgs(q) }),
  ]);
  ok(res, rows, { ...pageMeta(q, total), unreadCount: unread });
}));
miscRouter.post('/notifications/read-all', authenticate, ah(async (req, res) => {
  const r = await prisma.notification.updateMany({ where: { userId: me(req).id, readAt: null }, data: { readAt: new Date() } });
  ok(res, { marked: r.count });
}));
miscRouter.patch('/notifications/:id/read', authenticate, validate({ params: idParam }), ah(async (req, res) => {
  const r = await prisma.notification.updateMany({ where: { id: param(req, 'id'), userId: me(req).id }, data: { readAt: new Date() } });
  if (!r.count) throw E.notFound('Notification not found');
  ok(res, { read: true });
}));

// ── user verification (identity / agent licence) ──
miscRouter.post('/verifications', authenticate, documentUpload.single('file'),
  validate({ body: z.object({ type: z.nativeEnum(UserVerificationType), documentLast4: z.string().regex(/^[A-Za-z0-9]{4}$/).optional() }).strict() }),
  ah(async (req, res) => {
    const u = me(req);
    const { type, documentLast4 } = req.body as { type: UserVerificationType; documentLast4?: string };
    if (!req.file) throw E.badRequest('No file received (use multipart field "file")');
    if (type === 'AGENT_LICENSE' && u.role !== 'AGENT') throw E.forbidden('Only agents can submit an agent licence');
    if (await prisma.userVerification.findFirst({ where: { userId: u.id, type, status: 'PENDING' }, select: { id: true } })) throw E.conflict('A verification of this type is already pending', 'DUPLICATE_PENDING');
    const kind = requireKind(req.file.buffer, ['application/pdf', 'image/jpeg', 'image/png']);
    const key = await saveFile('private', req.file.buffer, kind.ext);
    try {
      const v = await prisma.$transaction(async (tx) => {
        const row = await tx.userVerification.create({
          data: { userId: u.id, type, storageKey: key, fileName: req.file!.originalname.replace(/[^\w.\- ]/g, '_').slice(0, 120), mimeType: kind.mime, documentLast4 },
          select: { id: true, type: true, status: true, createdAt: true },
        });
        await audit(tx, ctxOf(req), 'USER_VERIFICATION_SUBMITTED', 'UserVerification', row.id, { type });
        return row;
      });
      created(res, v);
    } catch (e) {
      await removeFile('private', key);
      throw e;
    }
  }));
miscRouter.get('/verifications', authenticate, ah(async (req, res) => {
  ok(res, await prisma.userVerification.findMany({ where: { userId: me(req).id }, orderBy: { createdAt: 'desc' }, select: { id: true, type: true, status: true, reviewNote: true, createdAt: true, reviewedAt: true } }));
}));
