import { beforeAll, describe, expect, it } from 'vitest';
import { prisma } from '../src/lib/prisma';
import { PNG, api, auth, draftProperty, makeAdmin, publishedProperty, resetDb, signup, type Session } from './helpers';

let seller: Session, buyer: Session, admin: Session, agent: Session, agent2: Session;

beforeAll(async () => {
  await resetDb();
  [seller, buyer, agent, agent2] = [await signup('SELLER'), await signup('BUYER'), await signup('AGENT'), await signup('AGENT')];
  admin = await makeAdmin();
});

describe('admin access control', () => {
  it('every admin route rejects non-admins and anonymous callers', async () => {
    for (const path of ['/users', '/properties', '/documents', '/verifications', '/reports', '/payments', '/analytics', '/audit-logs'])
      for (const who of [seller, buyer, agent]) await api().get(`/api/v1/admin${path}`).set(auth(who)).expect(403);
    await api().get('/api/v1/admin/users').expect(401);
  });

  it('role changes in the DB take effect immediately (token carries no role)', async () => {
    const u = await signup('SELLER');
    await api().get('/api/v1/seller/dashboard').set(auth(u)).expect(200);
    await prisma.user.update({ where: { id: u.id }, data: { role: 'BUYER' } });
    await api().get('/api/v1/seller/dashboard').set(auth(u)).expect(403);
  });
});

describe('moderation', () => {
  it('suspending a user kills their sessions and hides their listings', async () => {
    const s = await signup('SELLER');
    const pid = await publishedProperty(s, admin, { title: 'Listing owned by a bad actor' });
    await api().get(`/api/v1/properties/${pid}`).expect(200);
    await api().patch(`/api/v1/admin/users/${s.id}`).set(auth(admin)).send({ status: 'SUSPENDED' }).expect(400); // reason required
    await api().patch(`/api/v1/admin/users/${s.id}`).set(auth(admin)).send({ status: 'SUSPENDED', reason: 'Confirmed fraud reports' }).expect(200);
    await api().get('/api/v1/auth/me').set(auth(s)).expect(401);
    await api().post('/api/v1/auth/refresh').send({ refreshToken: s.refresh }).expect(401);
    await api().post('/api/v1/auth/otp/verify').send({
      purpose: 'login',
      email: s.email,
      name: s.email,
      phone: '+15550000000',
      otp: '246810',
    }).expect(401);
    await api().get(`/api/v1/properties/${pid}`).expect(404);
    expect((await api().get('/api/v1/properties')).body.data.find((p: { id: string }) => p.id === pid)).toBeUndefined();
  });

  it('admins cannot be moderated or self-moderated through the API', async () => {
    const other = await prisma.user.create({
      data: { email: 'legacy-admin@example.test', passwordHash: 'unusable', name: 'Old Admin', role: 'ADMIN' },
    });
    await api().patch(`/api/v1/admin/users/${other.id}`).set(auth(admin)).send({ status: 'SUSPENDED', reason: 'testing guards' }).expect(403);
    await api().patch(`/api/v1/admin/users/${admin.id}`).set(auth(admin)).send({ status: 'SUSPENDED', reason: 'testing guards' }).expect(422);
    await api().patch(`/api/v1/admin/users/${buyer.id}`).set(auth(admin)).send({ role: 'ADMIN', reason: 'sneaky escalation' }).expect(400);
  });

  it('document review gates property verification', async () => {
    const id = await draftProperty(seller, { title: 'Doc review listing apartment' });
    const up = await api().post(`/api/v1/properties/${id}/documents`).set(auth(seller)).field('type', 'SALE_DEED').attach('file', PNG, 'deed.png').expect(201);
    await api().post(`/api/v1/admin/properties/${id}/verification`).set(auth(admin)).send({ status: 'VERIFIED' }).expect(422); // nothing approved yet
    await api().patch(`/api/v1/admin/documents/${up.body.data.id}`).set(auth(admin)).send({ status: 'REJECTED' }).expect(422); // needs a note
    await api().patch(`/api/v1/admin/documents/${up.body.data.id}`).set(auth(admin)).send({ status: 'APPROVED' }).expect(200);
    await api().patch(`/api/v1/admin/documents/${up.body.data.id}`).set(auth(admin)).send({ status: 'APPROVED' }).expect(409);
    await api().post(`/api/v1/admin/properties/${id}/verification`).set(auth(admin)).send({ status: 'VERIFIED' }).expect(422); // RERA applies: needs a RERA certificate too
    const rera = await api().post(`/api/v1/properties/${id}/documents`).set(auth(seller)).field('type', 'RERA_CERTIFICATE').attach('file', PNG, 'rera.png').expect(201);
    await api().patch(`/api/v1/admin/documents/${rera.body.data.id}`).set(auth(admin)).send({ status: 'APPROVED' }).expect(200);
    await api().post(`/api/v1/admin/properties/${id}/verification`).set(auth(admin)).send({ status: 'VERIFIED' }).expect(200);
    expect((await prisma.property.findUniqueOrThrow({ where: { id } })).verificationStatus).toBe('VERIFIED');
  });

  it('identity verification flips the user flag', async () => {
    const v = await api().post('/api/v1/verifications').set(auth(seller)).field('type', 'IDENTITY').field('documentLast4', '1234').attach('file', PNG, 'id.png').expect(201);
    await api().post('/api/v1/verifications').set(auth(seller)).field('type', 'IDENTITY').attach('file', PNG, 'id.png').expect(409);
    await api().patch(`/api/v1/admin/verifications/${v.body.data.id}`).set(auth(admin)).send({ status: 'APPROVED' }).expect(200);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: seller.id } })).identityVerified).toBe(true);
  });

  it('report handling can archive the property, and is audited', async () => {
    const pid = await publishedProperty(seller, admin, { title: 'Reported listing apartment here' });
    const r = await api().post('/api/v1/reports').set(auth(buyer)).send({ propertyId: pid, reason: 'FRAUD', description: 'The photos are stolen from another site.' }).expect(201);
    await api().post('/api/v1/reports').set(auth(buyer)).send({ propertyId: pid, reason: 'FRAUD', description: 'Duplicate report attempt here.' }).expect(409);
    await api().patch(`/api/v1/admin/reports/${r.body.data.id}`).set(auth(admin)).send({ status: 'RESOLVED' }).expect(422);
    await api().patch(`/api/v1/admin/reports/${r.body.data.id}`).set(auth(admin)).send({ status: 'RESOLVED', resolution: 'Confirmed; removed listing', action: 'ARCHIVE_PROPERTY' }).expect(200);
    expect((await prisma.property.findUniqueOrThrow({ where: { id: pid } })).status).toBe('ARCHIVED');
    const logs = await api().get(`/api/v1/admin/audit-logs?entityType=Report&entityId=${r.body.data.id}`).set(auth(admin)).expect(200);
    expect(logs.body.data.map((l: { action: string }) => l.action)).toContain('REPORT_HANDLED');
  });

  it('analytics returns marketplace totals', async () => {
    const r = await api().get('/api/v1/admin/analytics').set(auth(admin)).expect(200);
    expect(r.body.data).toHaveProperty('users.byRole');
    expect(r.body.data).toHaveProperty('moderationQueue.listingsPendingReview');
    expect(r.body.data).toHaveProperty('revenue.totalPaise');
  });
});

describe('agencies', () => {
  it('agent creates an agency, adds a teammate, and leads are shared inside the agency only', async () => {
    const ag = await api().post('/api/v1/agency').set(auth(agent)).send({ name: 'Lakeside Realty' }).expect(201);
    await api().post('/api/v1/agency').set(auth(seller)).send({ name: 'Nope Realty' }).expect(403);
    const owner = await login2(agent);
    expect(owner.agencyRole).toBe('OWNER');

    await api().post('/api/v1/agency/members').set(auth(agent)).send({ email: agent2.email, agencyRole: 'AGENT' }).expect(201);
    await api().post('/api/v1/agency/members').set(auth(agent)).send({ email: buyer.email }).expect(404); // not an eligible agent
    await api().post('/api/v1/agency/members').set(auth(agent2)).send({ email: agent.email }).expect(403); // plain members cannot add people

    const pid = await publishedProperty(agent, admin, { title: 'Agency listing near the lake' });
    expect((await prisma.property.findUniqueOrThrow({ where: { id: pid } })).agencyId).toBe(ag.body.data.id);
    const inq = await api().post(`/api/v1/properties/${pid}/inquiries`).set(auth(buyer)).send({ message: 'Interested in this listing' }).expect(201);

    // Plain member sees no lead for the owner's listing until it is assigned to them.
    expect((await api().get('/api/v1/agency/leads').set(auth(agent2)).expect(200)).body.data).toHaveLength(0);
    expect((await api().get('/api/v1/agency/leads').set(auth(agent)).expect(200)).body.data).toHaveLength(1);
    await api().patch(`/api/v1/seller/inquiries/${inq.body.data.id}`).set(auth(agent2)).send({ status: 'CONTACTED' }).expect(403);
    await api().patch(`/api/v1/seller/inquiries/${inq.body.data.id}`).set(auth(agent)).send({ assignedToId: agent2.id }).expect(200);
    await api().patch(`/api/v1/properties/${pid}`).set(auth(agent)).send({ assignedAgentId: agent2.id }).expect(200);
    await api().patch(`/api/v1/seller/inquiries/${inq.body.data.id}`).set(auth(agent2)).send({ status: 'CONTACTED' }).expect(200);

    await api().patch(`/api/v1/properties/${pid}`).set(auth(seller)).send({ price: 1 }).expect(403); // outsiders still locked out
    await api().delete(`/api/v1/agency/members/${agent2.id}`).set(auth(agent)).expect(204);
    await api().patch(`/api/v1/seller/inquiries/${inq.body.data.id}`).set(auth(agent2)).send({ status: 'CLOSED_LOST' }).expect(403); // access gone
  });
});

async function login2(s: Session) {
  return (await api().get('/api/v1/auth/me').set(auth(s)).expect(200)).body.data as { agencyRole: string };
}
