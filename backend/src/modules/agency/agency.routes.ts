import { Router } from 'express';
import { AgencyRole, InquiryStatus } from '@prisma/client';
import { z } from 'zod';
import { ctxOf } from '../../lib/audit';
import { E } from '../../lib/errors';
import { ah, created, ok, param } from '../../lib/http';
import { paginationQuery } from '../../lib/pagination';
import { authenticate, me, requireRole, requireVerifiedPhone } from '../../middleware/auth';
import { bodyOf, validate } from '../../middleware/validate';
import { listInquiriesHandler } from '../seller/seller.routes';
import * as svc from './agency.service';

export const agencyRouter = Router();
agencyRouter.use(authenticate);

const opt = (n: number) => z.string().trim().max(n).nullish();
const agencyFields = {
  name: z.string().trim().min(2).max(120),
  description: opt(2000),
  reraAgentNumber: opt(50),
  email: z.string().trim().toLowerCase().email().nullish(),
  phone: z.string().trim().regex(/^\+?[0-9]{10,14}$/).nullish(),
  website: z.string().url().max(200).nullish(),
  city: opt(100),
  state: opt(100),
};
const memberId = z.object({ userId: z.string().uuid() });

agencyRouter.post('/', requireRole('AGENT'), requireVerifiedPhone, validate({ body: z.object(agencyFields).strict() }), ah(async (req, res) => created(res, await svc.createAgency(me(req), bodyOf(req), ctxOf(req)))));
agencyRouter.get('/', ah(async (req, res) => ok(res, await svc.getMyAgency(me(req)))));
agencyRouter.patch('/', validate({ body: z.object(agencyFields).partial().strict().refine((o) => Object.keys(o).length > 0, 'At least one field is required') }), ah(async (req, res) => ok(res, await svc.updateAgency(me(req), bodyOf(req), ctxOf(req)))));

agencyRouter.get('/members', ah(async (req, res) => ok(res, await svc.listMembers(me(req)))));
agencyRouter.post('/members', validate({ body: z.object({ email: z.string().trim().toLowerCase().email(), agencyRole: z.nativeEnum(AgencyRole).default('AGENT') }).strict() }), ah(async (req, res) => {
  const b = bodyOf<{ email: string; agencyRole: AgencyRole }>(req);
  created(res, await svc.addMember(me(req), b.email, b.agencyRole, ctxOf(req)));
}));
agencyRouter.patch('/members/:userId', validate({ params: memberId, body: z.object({ agencyRole: z.nativeEnum(AgencyRole) }).strict() }), ah(async (req, res) => {
  await svc.changeMemberRole(me(req), param(req, 'userId'), bodyOf<{ agencyRole: AgencyRole }>(req).agencyRole, ctxOf(req));
  ok(res, { updated: true });
}));
agencyRouter.delete('/members/:userId', validate({ params: memberId }), ah(async (req, res) => {
  await svc.removeMember(me(req), param(req, 'userId'), ctxOf(req));
  res.status(204).end();
}));

// Lead management: same data as /seller/inquiries, restricted to agency members. Update leads via PATCH /seller/inquiries/:id.
agencyRouter.get('/leads', (req, _res, next) => (req.user?.agencyId ? next() : next(E.notFound('You do not belong to an agency'))),
  validate({ query: paginationQuery.extend({ status: z.nativeEnum(InquiryStatus).optional(), propertyId: z.string().uuid().optional(), assignedToId: z.string().uuid().optional() }) }),
  listInquiriesHandler);
