import { beforeAll, describe, expect, it } from 'vitest';
import { signAccess } from '../src/lib/jwt';
import { prisma } from '../src/lib/prisma';
import { api, auth, makeAdmin, resetDb, signup } from './helpers';

beforeAll(resetDb);

describe('auth', () => {
  it('creates customers only after phone OTP verification', async () => {
    const identity = {
      purpose: 'register',
      email: 'buyer@example.com',
      name: 'Buyer Example',
      phone: '+1 (555) 000-0042',
      role: 'BUYER',
    };

    await api().post('/api/v1/auth/otp/request').send(identity).expect(200);
    const session = await api()
      .post('/api/v1/auth/otp/verify')
      .send({ ...identity, phone: '+15550000042', otp: '246810' })
      .expect(200);

    expect(session.body.data.user.phoneVerified).toBe(true);
    expect(session.body.data.user.role).toBe('BUYER');
    const user = await prisma.user.findUniqueOrThrow({ where: { email: identity.email } });
    expect(user.passwordHash.startsWith('$argon2id$')).toBe(true);
    expect(user.phoneVerifiedAt).toBeInstanceOf(Date);
  });

  it('requires an eligible identity and valid OTP for customer login', async () => {
    const user = await signup('BUYER');
    const record = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    const badOtp = await api()
      .post('/api/v1/auth/otp/verify')
      .send({ purpose: 'login', name: record.name, email: record.email, phone: record.phone, otp: '000000' })
      .expect(401);
    expect(badOtp.body.error.code).toBe('INVALID_OTP');

    await api()
      .post('/api/v1/auth/otp/request')
      .send({ purpose: 'login', name: record.name, email: record.email, phone: record.phone })
      .expect(200);
    await api()
      .post('/api/v1/auth/otp/verify')
      .send({ purpose: 'login', name: record.name, email: record.email, phone: record.phone, otp: '246810' })
      .expect(200);
  });

  it('removes customer password and email-link authentication routes', async () => {
    await api().post('/api/v1/auth/login').send({ email: 'buyer@example.com', password: 'anything' }).expect(404);
    await api().post('/api/v1/auth/register').send({ email: 'buyer@example.com', password: 'anything' }).expect(404);
    await api().post('/api/v1/auth/forgot-password').send({ email: 'buyer@example.com' }).expect(404);
    await api().post('/api/v1/auth/otp/request').send({
      purpose: 'register',
      email: 'bad@example.com',
      name: 'Bad Role',
      phone: '+15550000043',
      role: 'ADMIN',
    }).expect(400);
  });

  it('allows password login only for the configured administrator', async () => {
    const admin = await makeAdmin();
    expect(admin.email).toBe(process.env.SEED_ADMIN_EMAIL);
    await api().post('/api/v1/auth/admin-login').send({
      email: 'someone@example.test',
      password: process.env.SEED_ADMIN_PASSWORD,
    }).expect(401);

    const legacyAdmin = await prisma.user.create({
      data: { email: 'legacy-admin@example.test', passwordHash: 'unusable', name: 'Old Admin', role: 'ADMIN' },
    });
    await api()
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${signAccess(legacyAdmin.id, legacyAdmin.tokenVersion)}`)
      .expect(403);
    expect(legacyAdmin.status).toBe('ACTIVE');
  });

  it('rotates refresh tokens and revokes the family on reuse', async () => {
    const session = await signup('BUYER');
    const rotated = await api().post('/api/v1/auth/refresh').set('x-client-type', 'mobile').send({ refreshToken: session.refresh }).expect(200);
    expect(rotated.body.data.refreshToken).not.toBe(session.refresh);
    const reuse = await api().post('/api/v1/auth/refresh').send({ refreshToken: session.refresh }).expect(401);
    expect(reuse.body.error.code).toBe('TOKEN_REUSED');
    await api().post('/api/v1/auth/refresh').send({ refreshToken: rotated.body.data.refreshToken }).expect(401);
  });

  it('logout revokes the session', async () => {
    const session = await signup('BUYER');
    await api().post('/api/v1/auth/logout').send({ refreshToken: session.refresh }).expect(200);
    await api().post('/api/v1/auth/refresh').send({ refreshToken: session.refresh }).expect(401);
  });

  it('rejects tampered or missing tokens', async () => {
    await api().get('/api/v1/auth/me').expect(401);
    await api().get('/api/v1/auth/me').set('Authorization', 'Bearer abc.def.ghi').expect(401);
  });
});
