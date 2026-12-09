import { Router } from 'express';
import { z } from 'zod';
import { ctxOf } from '../../lib/audit';
import { ah, created, ok, param } from '../../lib/http';
import { idParam, paginationQuery, type Pagination } from '../../lib/pagination';
import { authenticate, me, requireVerifiedPhone } from '../../middleware/auth';
import { writeLimiter } from '../../middleware/rateLimit';
import { bodyOf, queryOf, validate } from '../../middleware/validate';
import * as svc from './messaging.service';

export const messagingRouter = Router();
messagingRouter.use(authenticate);
const text = z.string().trim().min(1).max(2000);

messagingRouter.get('/', validate({ query: paginationQuery }), ah(async (req, res) => {
  const { items, meta } = await svc.listConversations(me(req), queryOf<Pagination>(req));
  ok(res, items, meta);
}));
messagingRouter.post('/', requireVerifiedPhone, writeLimiter, validate({ body: z.object({ propertyId: z.string().uuid(), message: text }).strict() }), ah(async (req, res) => {
  const b = bodyOf<{ propertyId: string; message: string }>(req);
  created(res, await svc.startConversation(me(req), b.propertyId, b.message, ctxOf(req)));
}));
messagingRouter.get('/:id/messages', validate({ params: idParam, query: paginationQuery }), ah(async (req, res) => {
  const { items, meta } = await svc.listMessages(me(req), param(req, 'id'), queryOf<Pagination>(req));
  ok(res, items, meta);
}));
messagingRouter.post('/:id/messages', requireVerifiedPhone, writeLimiter, validate({ params: idParam, body: z.object({ body: text }).strict() }), ah(async (req, res) => {
  created(res, await svc.sendMessage(me(req), param(req, 'id'), bodyOf<{ body: string }>(req).body));
}));
messagingRouter.post('/:id/read', validate({ params: idParam }), ah(async (req, res) => ok(res, await svc.markRead(me(req), param(req, 'id')))));
