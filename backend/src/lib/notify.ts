import type { NotificationType, Prisma } from '@prisma/client';
import type { Db } from './prisma';

export const notify = (db: Db, userId: string, type: NotificationType, title: string, body: string, data?: Prisma.InputJsonValue) =>
  db.notification.create({ data: { userId, type, title, body, data } });
