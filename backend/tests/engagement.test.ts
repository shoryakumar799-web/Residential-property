import { beforeAll, describe, expect, it } from 'vitest';
import { prisma } from '../src/lib/prisma';
import { api, auth, makeAdmin, publishedProperty, resetDb, signup, type Session } from './helpers';

let seller: Session, buyer: Session, buyer2: Session, admin: Session, pid: string;
const inHours = (h: number) => new Date(Date.now() + h * 3600_000).toISOString();

beforeAll(async () => {
  await resetDb();
  [seller, buyer, buyer2] = [await signup('SELLER'), await signup('BUYER'), await signup('BUYER')];
  admin = await makeAdmin();
  pid = await publishedProperty(seller, admin);
});

describe('favorites', () => {
  it('saves idempotently, lists and removes', async () => {
    await api().post(`/api/v1/properties/${pid}/favorite`).set(auth(buyer)).expect(200);
    await api().post(`/api/v1/properties/${pid}/favorite`).set(auth(buyer)).expect(200);
    const l = await api().get('/api/v1/me/favorites').set(auth(buyer)).expect(200);
    expect(l.body.data).toHaveLength(1);
    expect((await api().get(`/api/v1/properties/${pid}`).set(auth(buyer))).body.data.isFavorite).toBe(true);
    await api().delete(`/api/v1/properties/${pid}/favorite`).set(auth(buyer)).expect(204);
    expect((await api().get('/api/v1/me/favorites').set(auth(buyer))).body.data).toHaveLength(0);
  });
  it('requires auth', async () => {
    await api().post(`/api/v1/properties/${pid}/favorite`).expect(401);
  });
});

describe('inquiries', () => {
  it('buyer inquires; duplicates and self-inquiries are blocked; seller manages the lead', async () => {
    const r = await api().post(`/api/v1/properties/${pid}/inquiries`).set(auth(buyer)).send({ message: 'Is the price negotiable?' }).expect(201);
    await api().post(`/api/v1/properties/${pid}/inquiries`).set(auth(buyer)).send({ message: 'Is the price negotiable?' }).expect(409);
    await api().post(`/api/v1/properties/${pid}/inquiries`).set(auth(seller)).send({ message: 'Inquiring on my own place' }).expect(422);
    await api().post(`/api/v1/properties/${pid}/inquiries`).set(auth(buyer2)).send({ message: 'x' }).expect(400);

    const list = await api().get('/api/v1/seller/inquiries').set(auth(seller)).expect(200);
    expect(list.body.data[0].buyer.name).toBeTruthy();
    await api().get('/api/v1/seller/inquiries').set(auth(buyer)).expect(403);

    await api().patch(`/api/v1/seller/inquiries/${r.body.data.id}`).set(auth(buyer)).send({ status: 'CLOSED_WON' }).expect(403);
    await api().patch(`/api/v1/seller/inquiries/${r.body.data.id}`).set(auth(seller)).send({ status: 'CONTACTED', sellerNotes: 'Called back' }).expect(200);

    const mine = await api().get('/api/v1/me/inquiries').set(auth(buyer)).expect(200);
    expect(mine.body.data[0].status).toBe('CONTACTED');
    expect(mine.body.data[0].sellerNotes).toBeUndefined(); // private to the seller side
    const n = await api().get('/api/v1/notifications').set(auth(seller)).expect(200);
    expect(n.body.data.some((x: { type: string }) => x.type === 'INQUIRY_RECEIVED')).toBe(true);
  });
});

describe('visits', () => {
  it('validates timing, prevents double-booked slots, and enforces the status machine', async () => {
    await api().post(`/api/v1/properties/${pid}/visits`).set(auth(buyer)).send({ scheduledAt: inHours(0.5) }).expect(422);
    await api().post(`/api/v1/properties/${pid}/visits`).set(auth(buyer)).send({ scheduledAt: 'not-a-date' }).expect(400);

    const when = inHours(48);
    const v1 = await api().post(`/api/v1/properties/${pid}/visits`).set(auth(buyer)).send({ scheduledAt: when }).expect(201);
    await api().post(`/api/v1/properties/${pid}/visits`).set(auth(buyer)).send({ scheduledAt: inHours(72) }).expect(409); // already has an upcoming visit
    const v2 = await api().post(`/api/v1/properties/${pid}/visits`).set(auth(buyer2)).send({ scheduledAt: when }).expect(201); // requests may overlap...

    await api().patch(`/api/v1/seller/visits/${v1.body.data.id}`).set(auth(buyer)).send({ status: 'CONFIRMED' }).expect(403);
    await api().patch(`/api/v1/seller/visits/${v1.body.data.id}`).set(auth(seller)).send({ status: 'CONFIRMED' }).expect(200);
    const clash = await api().patch(`/api/v1/seller/visits/${v2.body.data.id}`).set(auth(seller)).send({ status: 'CONFIRMED' }).expect(409); // ...but only one can be confirmed
    expect(clash.body.error.code).toBe('SLOT_TAKEN');
    await api().patch(`/api/v1/seller/visits/${v1.body.data.id}`).set(auth(seller)).send({ status: 'COMPLETED' }).expect(422); // cannot complete a future visit

    const hist = await api().get('/api/v1/me/visits').set(auth(buyer)).expect(200);
    expect(hist.body.data[0].status).toBe('CONFIRMED');
    await api().post(`/api/v1/me/visits/${v1.body.data.id}/cancel`).set(auth(buyer2)).expect(404); // not theirs
    await api().post(`/api/v1/me/visits/${v1.body.data.id}/cancel`).set(auth(buyer)).expect(200);
    await api().post(`/api/v1/me/visits/${v1.body.data.id}/cancel`).set(auth(buyer)).expect(409);
  });
});

describe('reviews', () => {
  it('require a completed visit and are unique per buyer', async () => {
    await api().post(`/api/v1/properties/${pid}/reviews`).set(auth(buyer2)).send({ rating: 5 }).expect(403);
    const v = await prisma.propertyVisit.findFirstOrThrow({ where: { buyerId: buyer2.id } });
    await prisma.propertyVisit.update({ where: { id: v.id }, data: { status: 'COMPLETED' } });
    await api().post(`/api/v1/properties/${pid}/reviews`).set(auth(buyer2)).send({ rating: 6 }).expect(400);
    await api().post(`/api/v1/properties/${pid}/reviews`).set(auth(buyer2)).send({ rating: 4, comment: 'Great place' }).expect(201);
    await api().post(`/api/v1/properties/${pid}/reviews`).set(auth(buyer2)).send({ rating: 5 }).expect(409);
    const l = await api().get(`/api/v1/properties/${pid}/reviews`).expect(200);
    expect(l.body.meta.averageRating).toBe(4);
  });
});

describe('messaging', () => {
  it('only participants can read or write a conversation', async () => {
    const c = await api().post('/api/v1/conversations').set(auth(buyer)).send({ propertyId: pid, message: 'Hello, is it available?' }).expect(201);
    const cid = c.body.data.conversation.id;
    await api().post(`/api/v1/conversations/${cid}/messages`).set(auth(seller)).send({ body: 'Yes it is.' }).expect(201);
    await api().get(`/api/v1/conversations/${cid}/messages`).set(auth(buyer2)).expect(404);
    await api().post(`/api/v1/conversations/${cid}/messages`).set(auth(buyer2)).send({ body: 'intruder' }).expect(404);

    const list = await api().get('/api/v1/conversations').set(auth(buyer)).expect(200);
    expect(list.body.data[0].unreadCount).toBe(1);
    await api().post(`/api/v1/conversations/${cid}/read`).set(auth(buyer)).expect(200);
    expect((await api().get('/api/v1/conversations').set(auth(buyer))).body.data[0].unreadCount).toBe(0);
    const again = await api().post('/api/v1/conversations').set(auth(buyer)).send({ propertyId: pid, message: 'Following up' }).expect(201);
    expect(again.body.data.conversation.id).toBe(cid); // one thread per buyer+property
  });
});
