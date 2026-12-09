import { beforeAll, describe, expect, it } from 'vitest';
import { prisma } from '../src/lib/prisma';
import { PNG, api, auth, draftProperty, makeAdmin, propertyPayload, publishedProperty, resetDb, signup, type Session } from './helpers';

let seller: Session, other: Session, buyer: Session, admin: Session;
beforeAll(async () => {
  await resetDb();
  [seller, other, buyer] = [await signup('SELLER'), await signup('SELLER'), await signup('BUYER')];
  admin = await makeAdmin();
});

describe('property lifecycle', () => {
  it('buyers cannot create listings', async () => {
    await api().post('/api/v1/properties').set(auth(buyer)).send(propertyPayload()).expect(403);
  });

  it('ignores/rejects client-controlled status, ownership and promotion fields', async () => {
    for (const bad of [{ status: 'PUBLISHED' }, { verificationStatus: 'VERIFIED' }, { ownerId: other.id }, { featuredUntil: '2099-01-01' }, { viewCount: 9999 }]) {
      const r = await api().post('/api/v1/properties').set(auth(seller)).send(propertyPayload(bad)).expect(400);
      expect(r.body.error.code).toBe('VALIDATION_ERROR');
    }
  });

  it('validates field and cross-field rules', async () => {
    await api().post('/api/v1/properties').set(auth(seller)).send(propertyPayload({ pinCode: '12' })).expect(400);
    await api().post('/api/v1/properties').set(auth(seller)).send(propertyPayload({ price: -5 })).expect(400);
    const r = await api().post('/api/v1/properties').set(auth(seller)).send(propertyPayload({ reraApplicable: true, reraNumber: null })).expect(422);
    expect(r.body.error.details[0].field).toBe('reraNumber');
    await api().post('/api/v1/properties').set(auth(seller)).send(propertyPayload({ category: 'RESIDENTIAL_PLOT' })).expect(422); // bedrooms etc. not allowed on plots
    await api().post('/api/v1/properties').set(auth(seller)).send(propertyPayload({ floorNumber: 20, totalFloors: 10 })).expect(422);
  });

  it('full path: draft → submit → admin approve → public', async () => {
    const id = await draftProperty(seller);
    await api().get(`/api/v1/properties/${id}`).expect(404); // drafts are private
    await api().get(`/api/v1/properties/${id}`).set(auth(seller)).expect(200);

    const empty = await api().post('/api/v1/properties').set(auth(seller)).send(propertyPayload({ title: 'Another sunny apartment listing' })).expect(201);
    const noPhotos = await api().post(`/api/v1/properties/${empty.body.data.id}/submit`).set(auth(seller)).expect(422);
    expect(noPhotos.body.error.details[0].field).toBe('images');

    await api().post(`/api/v1/properties/${id}/submit`).set(auth(seller)).expect(200);
    await api().post(`/api/v1/admin/properties/${id}/approve`).set(auth(seller)).expect(403); // sellers cannot self-approve
    await api().post(`/api/v1/properties/${id}/submit`).set(auth(seller)).expect(409); // already pending
    await api().post(`/api/v1/admin/properties/${id}/approve`).set(auth(admin)).expect(200);
    await api().post(`/api/v1/admin/properties/${id}/approve`).set(auth(admin)).expect(409); // not double-approvable

    const pub = await api().get(`/api/v1/properties/${id}`).expect(200);
    expect(pub.body.data.status).toBe('PUBLISHED');
    expect(pub.body.data.ownershipNotes).toBeUndefined();
    expect(pub.body.data.owner.email).toBeUndefined();
    const logs = await prisma.auditLog.findMany({ where: { entityId: id } });
    expect(logs.map((l) => l.action)).toEqual(expect.arrayContaining(['PROPERTY_CREATED', 'PROPERTY_SUBMITTED', 'PROPERTY_APPROVED']));
  });

  it('rejection carries a reason and the owner can fix and resubmit', async () => {
    const id = await draftProperty(seller, { title: 'Needs some work apartment' });
    await api().post(`/api/v1/properties/${id}/submit`).set(auth(seller)).expect(200);
    await api().post(`/api/v1/admin/properties/${id}/reject`).set(auth(admin)).send({ reason: 'x' }).expect(400);
    await api().post(`/api/v1/admin/properties/${id}/reject`).set(auth(admin)).send({ reason: 'Photos are blurry and the PIN code looks wrong' }).expect(200);
    const d = await api().get(`/api/v1/properties/${id}`).set(auth(seller)).expect(200);
    expect(d.body.data.rejectionReason).toMatch(/blurry/);
    await api().post(`/api/v1/properties/${id}/submit`).set(auth(seller)).expect(200);
  });

  it("other sellers cannot edit, archive or see another's private data", async () => {
    const id = await draftProperty(seller);
    await api().patch(`/api/v1/properties/${id}`).set(auth(other)).send({ price: 1 }).expect(403);
    await api().delete(`/api/v1/properties/${id}`).set(auth(other)).expect(403);
    await api().get(`/api/v1/properties/${id}/documents`).set(auth(other)).expect(403);
  });

  it('material edits to a live listing send it back to review; price edits do not', async () => {
    const id = await publishedProperty(seller, admin, { title: 'Live listing under edit test' });
    const p = await api().patch(`/api/v1/properties/${id}`).set(auth(seller)).send({ price: 9_000_000 }).expect(200);
    expect(p.body.data.status).toBe('PUBLISHED');
    const m = await api().patch(`/api/v1/properties/${id}`).set(auth(seller)).send({ city: 'Indore' }).expect(200);
    expect(m.body.data.status).toBe('PENDING_REVIEW');
    await api().get(`/api/v1/properties/${id}`).expect(404);
  });

  it('archiving removes a listing from public view', async () => {
    const id = await publishedProperty(seller, admin, { title: 'Soon to be archived listing' });
    await api().delete(`/api/v1/properties/${id}`).set(auth(seller)).expect(204);
    await api().get(`/api/v1/properties/${id}`).expect(404);
    await api().patch(`/api/v1/properties/${id}`).set(auth(seller)).send({ price: 5 }).expect(409);
  });

  it('rejects non-image uploads even with an image mimetype', async () => {
    const id = await draftProperty(seller);
    await api().post(`/api/v1/properties/${id}/images`).set(auth(seller)).attach('images', Buffer.from('<script>alert(1)</script> not an image'), { filename: 'x.png', contentType: 'image/png' }).expect(400);
  });

  it('keeps ownership documents private', async () => {
    const id = await draftProperty(seller);
    const up = await api().post(`/api/v1/properties/${id}/documents`).set(auth(seller)).field('type', 'SALE_DEED').attach('file', Buffer.from('%PDF-1.4 test document body'), 'deed.pdf').expect(201);
    const docId = up.body.data.id;
    await api().get(`/api/v1/properties/${id}/documents/${docId}/download`).expect(401);
    await api().get(`/api/v1/properties/${id}/documents/${docId}/download`).set(auth(buyer)).expect(403);
    await api().get(`/api/v1/properties/${id}/documents/${docId}/download`).set(auth(seller)).expect(200);
    await api().get(`/api/v1/properties/${id}/documents/${docId}/download`).set(auth(admin)).expect(200);
    expect(up.body.data.storageKey).toBeUndefined();
  });
});

describe('search', () => {
  let a: string, b: string, c: string;
  beforeAll(async () => {
    await resetDb();
    seller = await signup('SELLER');
    admin = await makeAdmin();
    a = await publishedProperty(seller, admin, { title: 'Budget flat in Bhopal city', category: 'FLAT', price: 3_000_000, bedrooms: 2, city: 'Bhopal', furnishing: 'UNFURNISHED' });
    b = await publishedProperty(seller, admin, { title: 'Luxury villa in Indore suburb', category: 'VILLA', price: 25_000_000, bedrooms: 5, city: 'Indore', pinCode: '452001', latitude: 22.7196, longitude: 75.8577, floorNumber: null, totalFloors: 2, plotArea: 4000, reraApplicable: false, reraNumber: null });
    c = await publishedProperty(seller, admin, { title: 'Residential plot on highway', category: 'RESIDENTIAL_PLOT', price: 6_000_000, city: 'Bhopal', bedrooms: null, bathrooms: null, carpetArea: null, builtUpArea: null, furnishing: null, floorNumber: null, totalFloors: null, constructionAgeYears: null, plotArea: 2400 });
    const amen = await prisma.amenity.findFirstOrThrow({ where: { slug: 'gym' } });
    await api().patch(`/api/v1/properties/${a}`).set(auth(seller)).send({ amenityIds: [amen.id] }).expect(200);
  });

  const ids = async (qs: string) => (await api().get(`/api/v1/properties?${qs}`).expect(200)).body.data.map((p: { id: string }) => p.id);

  it('filters by city, category, price, bedrooms, area, amenities', async () => {
    expect(new Set(await ids('city=bhopal'))).toEqual(new Set([a, c]));
    expect(await ids('category=VILLA')).toEqual([b]);
    expect(new Set(await ids('category=VILLA,FLAT'))).toEqual(new Set([a, b]));
    expect(await ids('minPrice=10000000')).toEqual([b]);
    expect(await ids('maxPrice=4000000')).toEqual([a]);
    expect(await ids('minBedrooms=4')).toEqual([b]);
    expect(await ids('minArea=2000&maxArea=3000')).toEqual([c]);
    expect(await ids('amenities=gym')).toEqual([a]); // amenity edits do not unpublish
    expect(await ids('amenities=gym,lift')).toEqual([]); // ALL amenities must match
  });

  it('filters by geo radius and sorts', async () => {
    expect(await ids('lat=22.72&lng=75.86&radiusKm=10')).toEqual([b]);
    expect(await ids('sort=price_asc')).toEqual([a, c, b]);
    expect(await ids('sort=price_desc')).toEqual([b, c, a]);
  });

  it('paginates with metadata and caps the limit', async () => {
    const r = await api().get('/api/v1/properties?limit=2&page=2&sort=price_asc').expect(200);
    expect(r.body.data).toHaveLength(1);
    expect(r.body.meta).toMatchObject({ page: 2, limit: 2, total: 3, totalPages: 2 });
    await api().get('/api/v1/properties?limit=500').expect(400);
    await api().get('/api/v1/properties?minPrice=9&maxPrice=1').expect(400);
  });
});
