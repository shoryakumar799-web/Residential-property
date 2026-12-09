import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import argon2 from 'argon2';

const prisma = new PrismaClient();

import { AMENITIES, PLANS } from './seedData';

async function main() {
  for (const [name, slug, category] of AMENITIES) await prisma.amenity.upsert({ where: { slug }, update: {}, create: { name, slug, category } });
  for (const p of PLANS) await prisma.listingPlan.upsert({ where: { code: p.code }, update: {}, create: p });

  const email = process.env.SEED_ADMIN_EMAIL?.toLowerCase();
  const password = process.env.SEED_ADMIN_PASSWORD;
  if (email && password) {
    if (password.length < 16) throw new Error('SEED_ADMIN_PASSWORD must be at least 16 characters');
    const passwordHash = await argon2.hash(password, { type: argon2.argon2id });
    await prisma.user.updateMany({
      where: { role: 'ADMIN', email: { not: email } },
      data: { status: 'SUSPENDED', tokenVersion: { increment: 1 } },
    });
    await prisma.user.upsert({
      where: { email },
      update: {
        passwordHash,
        name: 'StayNest Admin',
        role: 'ADMIN',
        status: 'ACTIVE',
        emailVerifiedAt: new Date(),
        tokenVersion: { increment: 1 },
      },
      create: { email, passwordHash, name: 'StayNest Admin', role: 'ADMIN', emailVerifiedAt: new Date(), identityVerified: true },
    });
    console.log(`Admin ready: ${email}`);
  }
}
main().finally(() => prisma.$disconnect());
