import { createApp } from './app';
import { env } from './config/env';
import { logger } from './lib/logger';
import { prisma } from './lib/prisma';
import { expirePromotions } from './modules/payments/payment.service';

const app = createApp();
const server = app.listen(env.PORT, () => logger.info(`StayNest API listening on :${env.PORT}`));

// Housekeeping: end lapsed promotions and purge dead tokens.
const job = setInterval(async () => {
  try {
    const n = await expirePromotions();
    if (n) logger.info({ expired: n }, 'promotions expired');
    await prisma.refreshToken.deleteMany({ where: { expiresAt: { lt: new Date(Date.now() - 7 * 86400_000) } } });
    await prisma.oneTimeToken.deleteMany({ where: { expiresAt: { lt: new Date(Date.now() - 7 * 86400_000) } } });
  } catch (err) {
    logger.error({ err }, 'housekeeping failed');
  }
}, 5 * 60_000);
job.unref();

const shutdown = (sig: string) => {
  logger.info({ sig }, 'shutting down');
  clearInterval(job);
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
};
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
