import { beforeAll, describe, expect, it } from 'vitest';
import { prisma } from '../src/lib/prisma';
import { checkoutSignature, webhookSignature } from '../src/modules/payments/gateway';
import { expirePromotions } from '../src/modules/payments/payment.service';
import { api, auth, makeAdmin, propertyPayload, publishedProperty, resetDb, signup, type Session } from './helpers';

let seller: Session, other: Session, admin: Session, pid: string, planId: string;

beforeAll(async () => {
  await resetDb();
  [seller, other] = [await signup('SELLER'), await signup('SELLER')];
  admin = await makeAdmin();
  pid = await publishedProperty(seller, admin);
  planId = (await prisma.listingPlan.findUniqueOrThrow({ where: { code: 'boost-7' } })).id;
});

const checkout = (s: Session, body: Record<string, unknown>) => api().post('/api/v1/promotions/checkout').set(auth(s)).send(body);
const webhook = (event: object, sig?: string) => {
  const raw = JSON.stringify(event);
  return api().post('/api/v1/payments/webhook').set('Content-Type', 'application/json').set('x-razorpay-signature', sig ?? webhookSignature(raw)).send(raw);
};
const captured = (orderId: string, amount: number, id = 'pay_test_1') => ({ event: 'payment.captured', payload: { payment: { entity: { id, order_id: orderId, amount, currency: 'INR', status: 'captured' } } } });

describe('promotions & payments', () => {
  it('lists plans publicly', async () => {
    const r = await api().get('/api/v1/plans').expect(200);
    expect(r.body.data.length).toBe(3);
  });

  it('ignores any client-supplied price and rejects extra fields', async () => {
    await checkout(seller, { planId, propertyId: pid, amount: 1, pricePaise: 1 }).expect(400);
    const r = await checkout(seller, { planId, propertyId: pid }).expect(201);
    expect(r.body.data.amount).toBe(99_900); // from ListingPlan, not the request
    const p = await prisma.property.findUniqueOrThrow({ where: { id: pid } });
    expect(p.featuredUntil).toBeNull(); // checkout alone promotes nothing
  });

  it("cannot promote someone else's listing, or an unpublished one", async () => {
    await checkout(other, { planId, propertyId: pid }).expect(403);
    const draft = (await api().post('/api/v1/properties').set(auth(seller)).send(propertyPayload({ title: 'Unpublished draft for promo' }))).body.data.id;
    await checkout(seller, { planId, propertyId: draft }).expect(422);
  });

  it('client "payment succeeded" claims without a valid signature change nothing', async () => {
    const c = (await checkout(seller, { planId, propertyId: pid }).expect(201)).body.data;
    const bad = await api().post('/api/v1/payments/verify').set(auth(seller)).send({ orderId: c.orderId, paymentId: 'pay_fake_123', signature: 'a'.repeat(64) }).expect(400);
    expect(bad.body.error.code).toBe('INVALID_SIGNATURE');
    expect((await prisma.property.findUniqueOrThrow({ where: { id: pid } })).featuredUntil).toBeNull();
    expect((await prisma.payment.findUniqueOrThrow({ where: { id: c.paymentId } })).status).toBe('CREATED');
  });

  it('webhooks need a valid signature and the right amount', async () => {
    const c = (await checkout(seller, { planId, propertyId: pid }).expect(201)).body.data;
    await webhook(captured(c.orderId, 99_900), 'f'.repeat(64)).expect(401);
    await api().post('/api/v1/payments/webhook').send({}).expect(401);
    const mismatch = await webhook(captured(c.orderId, 100)).expect(400);
    expect(mismatch.body.error.code).toBe('AMOUNT_MISMATCH');
    expect((await prisma.payment.findUniqueOrThrow({ where: { id: c.paymentId } })).status).toBe('CREATED');
  });

  it('a signed, correct webhook activates the promotion exactly once', async () => {
    const c = (await checkout(seller, { planId, propertyId: pid }).expect(201)).body.data;
    const first = await webhook(captured(c.orderId, 99_900, 'pay_ok_1')).expect(200);
    expect(first.body.data.alreadyProcessed).toBe(false);
    const replay = await webhook(captured(c.orderId, 99_900, 'pay_ok_1')).expect(200);
    expect(replay.body.data.alreadyProcessed).toBe(true);

    const after = await prisma.property.findUniqueOrThrow({ where: { id: pid } });
    const days = (after.featuredUntil!.getTime() - Date.now()) / 86400_000;
    expect(days).toBeGreaterThan(6.9);
    expect(days).toBeLessThan(7.1);
    expect(await prisma.listingSubscription.count({ where: { paymentId: c.paymentId, status: 'ACTIVE' } })).toBe(1);

    const search = await api().get('/api/v1/properties').expect(200);
    expect(search.body.data[0].isFeatured).toBe(true);
  });

  it('client callback with a valid signature is accepted, and stacking extends the end date', async () => {
    const before = (await prisma.property.findUniqueOrThrow({ where: { id: pid } })).featuredUntil!;
    const c = (await checkout(seller, { planId, propertyId: pid }).expect(201)).body.data;
    await api().post('/api/v1/payments/verify').set(auth(other)).send({ orderId: c.orderId, paymentId: 'pay_ok_2', signature: checkoutSignature(c.orderId, 'pay_ok_2') }).expect(404); // not their order
    await api().post('/api/v1/payments/verify').set(auth(seller)).send({ orderId: c.orderId, paymentId: 'pay_ok_2', signature: checkoutSignature(c.orderId, 'pay_ok_2') }).expect(200);
    const after = (await prisma.property.findUniqueOrThrow({ where: { id: pid } })).featuredUntil!;
    expect(after.getTime() - before.getTime()).toBeGreaterThan(6.9 * 86400_000);
  });

  it('expiry job ends lapsed promotions and clears the featured flag', async () => {
    await prisma.listingSubscription.updateMany({ where: { status: 'ACTIVE' }, data: { endsAt: new Date(Date.now() - 1000) } });
    expect(await expirePromotions()).toBeGreaterThan(0);
    expect((await prisma.property.findUniqueOrThrow({ where: { id: pid } })).featuredUntil).toBeNull();
  });

  it('admin sees payments and revenue; others do not', async () => {
    const s = await api().get('/api/v1/admin/payments/summary').set(auth(admin)).expect(200);
    expect(s.body.data.totalRevenuePaise).toBe(99_900 * 2);
    await api().get('/api/v1/admin/payments').set(auth(seller)).expect(403);
  });
});
