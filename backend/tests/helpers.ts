import request from 'supertest';
import { createApp } from '../src/app';
import { testOutbox } from '../src/lib/mailer';
import { prisma } from '../src/lib/prisma';
import { hashPassword } from '../src/lib/password';
import { randomToken } from '../src/lib/crypto';
import { AMENITIES, PLANS } from '../prisma/seedData';

export const app = createApp();
export const api = () => request(app);
export const PW = 'Sup3r-secret-pw';
export const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');

export async function resetDb() {
  const tables = await prisma.$queryRaw<{ tablename: string }[]>`SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename NOT LIKE '\_prisma%'`;
  await prisma.$executeRawUnsafe(`TRUNCATE ${tables.map((t) => `"${t.tablename}"`).join(', ')} RESTART IDENTITY CASCADE`);
  for (const [name, slug, category] of AMENITIES) await prisma.amenity.create({ data: { name, slug, category } });
  for (const p of PLANS) await prisma.listingPlan.create({ data: p });
  testOutbox.length = 0;
}

let n = 0;
export type Session = { id: string; email: string; token: string; refresh: string };

/** Register or seed a test-only agent, then authenticate through the OTP flow. */
export async function signup(role: 'BUYER' | 'SELLER' | 'AGENT'): Promise<Session> {
  const email = `${role.toLowerCase()}${++n}@example.com`;
  const phone = `+1555${String(n).padStart(7, '0')}`;
  const name = `Test ${role} ${n}`;
  if (role === 'AGENT') {
    await prisma.user.create({
      data: {
        email,
        passwordHash: await hashPassword(randomToken()),
        name,
        phone,
        phoneVerifiedAt: new Date(),
        role,
      },
    });
  } else {
    const identity = { purpose: 'register', email, phone, name, role };
    await api().post('/api/v1/auth/otp/request').send(identity).expect(200);
    await api().post('/api/v1/auth/otp/verify').send({ ...identity, otp: '246810' }).expect(200);
  }
  return login(email);
}

export async function login(email: string, password = PW): Promise<Session> {
  const user = await prisma.user.findUniqueOrThrow({ where: { email } });
  const r = user.role === 'ADMIN'
    ? await api().post('/api/v1/auth/admin-login').set('x-client-type', 'mobile').send({ email, password }).expect(200)
    : await api()
        .post('/api/v1/auth/otp/verify')
        .set('x-client-type', 'mobile')
        .send({ purpose: 'login', name: user.name, email, phone: user.phone, otp: '246810' })
        .expect(200);
  return { id: r.body.data.user.id, email, token: r.body.data.accessToken, refresh: r.body.data.refreshToken };
}

export async function makeAdmin(): Promise<Session> {
  const email = process.env.SEED_ADMIN_EMAIL!;
  const password = process.env.SEED_ADMIN_PASSWORD!;
  await prisma.user.upsert({
    where: { email },
    update: { passwordHash: await hashPassword(password), name: 'Admin', role: 'ADMIN', status: 'ACTIVE' },
    create: { email, passwordHash: await hashPassword(password), name: 'Admin', role: 'ADMIN', emailVerifiedAt: new Date() },
  });
  return login(email, password);
}

export const auth = (s: Session) => ({ Authorization: `Bearer ${s.token}` });

export const propertyPayload = (over: Record<string, unknown> = {}) => ({
  title: 'Spacious 3BHK apartment near the lake',
  description: 'Bright corner apartment with lake views, modular kitchen and two covered parking slots.',
  category: 'APARTMENT', price: 8_500_000, bedrooms: 3, bathrooms: 2, carpetArea: 1250, builtUpArea: 1500,
  furnishing: 'SEMI_FURNISHED', constructionAgeYears: 4, floorNumber: 5, totalFloors: 12, coveredParking: 2,
  addressLine1: '12 Lake View Road', locality: 'Arera Colony', city: 'Bhopal', state: 'Madhya Pradesh', pinCode: '462016',
  latitude: 23.2156, longitude: 77.4304, ownershipType: 'FREEHOLD', reraApplicable: true, reraNumber: 'P-BPL-21-0001', ...over,
});

/** Creates a draft, uploads 3 photos and submits it. */
export async function draftProperty(seller: Session, over: Record<string, unknown> = {}) {
  const r = await api().post('/api/v1/properties').set(auth(seller)).send(propertyPayload(over)).expect(201);
  const id = r.body.data.id as string;
  await api().post(`/api/v1/properties/${id}/images`).set(auth(seller)).attach('images', PNG, 'a.png').attach('images', PNG, 'b.png').attach('images', PNG, 'c.png').expect(201);
  return id;
}

export async function publishedProperty(seller: Session, admin: Session, over: Record<string, unknown> = {}) {
  const id = await draftProperty(seller, over);
  await api().post(`/api/v1/properties/${id}/submit`).set(auth(seller)).expect(200);
  await api().post(`/api/v1/admin/properties/${id}/approve`).set(auth(admin)).expect(200);
  return id;
}
