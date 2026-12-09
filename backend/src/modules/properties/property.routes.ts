import { Router } from 'express';
import { z } from 'zod';
import { ctxOf } from '../../lib/audit';
import { ah, created, ok, param } from '../../lib/http';
import { idParam } from '../../lib/pagination';
import { privateFilePath } from '../../lib/storage';
import { authenticate, me, optionalAuth, requireRole, requireVerifiedPhone } from '../../middleware/auth';
import { writeLimiter } from '../../middleware/rateLimit';
import { documentUpload, imageUpload } from '../../middleware/upload';
import { bodyOf, queryOf, validate } from '../../middleware/validate';
import * as s from './property.schemas';
import * as svc from './property.service';

export const propertyRouter = Router();
const seller = [authenticate, requireRole('SELLER', 'AGENT')];
const sellerVerified = [...seller, requireVerifiedPhone];
const idAndImage = z.object({ id: z.string().uuid(), imageId: z.string().uuid() });
const idAndDoc = z.object({ id: z.string().uuid(), docId: z.string().uuid() });

// ── public ──
propertyRouter.get('/', optionalAuth, validate({ query: s.searchSchema }), ah(async (req, res) => {
  const { items, meta } = await svc.search(queryOf<s.SearchQuery>(req), req.user);
  ok(res, items, meta);
}));

propertyRouter.get('/:id', optionalAuth, validate({ params: idParam }), ah(async (req, res) => {
  ok(res, await svc.getDetail(param(req, 'id'), req.user));
}));

// ── seller / agent ──
propertyRouter.post('/', ...sellerVerified, writeLimiter, validate({ body: s.createPropertySchema }), ah(async (req, res) => {
  created(res, await svc.createProperty(me(req), bodyOf(req), ctxOf(req)));
}));

propertyRouter.patch('/:id', ...sellerVerified, validate({ params: idParam, body: s.updatePropertySchema }), ah(async (req, res) => {
  ok(res, await svc.updateProperty(me(req), param(req, 'id'), bodyOf(req), ctxOf(req)));
}));

propertyRouter.delete('/:id', ...seller, validate({ params: idParam }), ah(async (req, res) => {
  await svc.archiveProperty(me(req), param(req, 'id'), ctxOf(req));
  res.status(204).end();
}));

propertyRouter.post('/:id/submit', ...sellerVerified, validate({ params: idParam }), ah(async (req, res) => {
  await svc.submitProperty(me(req), param(req, 'id'), ctxOf(req));
  ok(res, { status: 'PENDING_REVIEW' });
}));
propertyRouter.post('/:id/withdraw', ...seller, validate({ params: idParam }), ah(async (req, res) => {
  await svc.withdrawProperty(me(req), param(req, 'id'), ctxOf(req));
  ok(res, { status: 'DRAFT' });
}));
propertyRouter.post('/:id/mark-sold', ...seller, validate({ params: idParam }), ah(async (req, res) => {
  await svc.markSold(me(req), param(req, 'id'), ctxOf(req));
  ok(res, { status: 'SOLD' });
}));
propertyRouter.get('/:id/performance', ...seller, validate({ params: idParam }), ah(async (req, res) => {
  ok(res, await svc.performance(me(req), param(req, 'id')));
}));

// ── images (public once the listing is live) ──
propertyRouter.post('/:id/images', ...sellerVerified, validate({ params: idParam }), imageUpload.array('images', 10), ah(async (req, res) => {
  created(res, await svc.addImages(me(req), param(req, 'id'), (req.files as Express.Multer.File[]) ?? [], ctxOf(req)));
}));
propertyRouter.patch('/:id/images/:imageId', ...seller, validate({ params: idAndImage, body: s.imagePatchSchema }), ah(async (req, res) => {
  ok(res, await svc.updateImage(me(req), param(req, 'id'), param(req, 'imageId'), bodyOf(req)));
}));
propertyRouter.delete('/:id/images/:imageId', ...seller, validate({ params: idAndImage }), ah(async (req, res) => {
  await svc.deleteImage(me(req), param(req, 'id'), param(req, 'imageId'), ctxOf(req));
  res.status(204).end();
}));

// ── ownership / RERA documents (private: owner, agency managers and admins only) ──
propertyRouter.post('/:id/documents', ...sellerVerified, validate({ params: idParam }), documentUpload.single('file'), validate({ body: s.documentUploadSchema }), ah(async (req, res) => {
  const { type } = bodyOf<{ type: Parameters<typeof svc.addDocument>[2] }>(req);
  created(res, await svc.addDocument(me(req), param(req, 'id'), type, req.file, ctxOf(req)));
}));
propertyRouter.get('/:id/documents', authenticate, validate({ params: idParam }), ah(async (req, res) => {
  ok(res, await svc.listDocuments(me(req), param(req, 'id')));
}));
propertyRouter.get('/:id/documents/:docId/download', authenticate, validate({ params: idAndDoc }), ah(async (req, res) => {
  const d = await svc.getDocumentForDownload(me(req), param(req, 'id'), param(req, 'docId'), ctxOf(req));
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'private, no-store');
  res.type(d.mimeType);
  res.download(privateFilePath(d.storageKey), d.fileName);
}));
propertyRouter.delete('/:id/documents/:docId', ...seller, validate({ params: idAndDoc }), ah(async (req, res) => {
  await svc.deleteDocument(me(req), param(req, 'id'), param(req, 'docId'), ctxOf(req));
  res.status(204).end();
}));
