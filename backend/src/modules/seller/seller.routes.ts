import { Router } from 'express';
import { InquiryStatus, VisitStatus } from '@prisma/client';
import { z } from 'zod';
import { ctxOf } from '../../lib/audit';
import { ah, ok, param } from '../../lib/http';
import { idParam, paginationQuery } from '../../lib/pagination';
import { authenticate, me, requireRole } from '../../middleware/auth';
import { bodyOf, queryOf, validate } from '../../middleware/validate';
import { listMine } from '../properties/property.service';
import { mineQuerySchema } from '../properties/property.schemas';
import * as svc from './seller.service';

export const sellerRouter = Router();
sellerRouter.use(authenticate, requireRole('SELLER', 'AGENT'));

sellerRouter.get('/dashboard', ah(async (req, res) => ok(res, await svc.dashboard(me(req)))));

sellerRouter.get('/properties', validate({ query: mineQuerySchema }), ah(async (req, res) => {
  const { items, meta } = await listMine(me(req), queryOf(req));
  ok(res, items, meta);
}));

const inquiryQuery = paginationQuery.extend({
  status: z.nativeEnum(InquiryStatus).optional(),
  propertyId: z.string().uuid().optional(),
  assignedToId: z.string().uuid().optional(),
});
export const listInquiriesHandler = ah(async (req, res) => {
  const { items, meta } = await svc.listInquiries(me(req), queryOf(req));
  ok(res, items, meta);
});
sellerRouter.get('/inquiries', validate({ query: inquiryQuery }), listInquiriesHandler);
sellerRouter.patch('/inquiries/:id',
  validate({
    params: idParam,
    body: z.object({
      status: z.nativeEnum(InquiryStatus).optional(),
      sellerNotes: z.string().trim().max(2000).nullish(),
      assignedToId: z.string().uuid().nullish(),
    }).strict().refine((o) => Object.keys(o).length > 0, 'At least one field is required'),
  }),
  ah(async (req, res) => ok(res, await svc.updateInquiry(me(req), param(req, 'id'), bodyOf(req), ctxOf(req)))));

sellerRouter.get('/visits', validate({ query: paginationQuery.extend({ status: z.nativeEnum(VisitStatus).optional(), propertyId: z.string().uuid().optional() }) }), ah(async (req, res) => {
  const { items, meta } = await svc.listVisits(me(req), queryOf(req));
  ok(res, items, meta);
}));
sellerRouter.patch('/visits/:id',
  validate({
    params: idParam,
    body: z.object({
      status: z.enum(['CONFIRMED', 'DECLINED', 'CANCELLED', 'COMPLETED', 'NO_SHOW']),
      sellerNote: z.string().trim().max(500).optional(),
    }).strict(),
  }),
  ah(async (req, res) => ok(res, await svc.updateVisit(me(req), param(req, 'id'), bodyOf(req), ctxOf(req)))));

