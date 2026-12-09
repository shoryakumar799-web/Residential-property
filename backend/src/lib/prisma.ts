import { Prisma, PrismaClient } from '@prisma/client';

export const prisma = new PrismaClient();
/** Either the root client or a transaction client. */
export type Db = PrismaClient | Prisma.TransactionClient;
