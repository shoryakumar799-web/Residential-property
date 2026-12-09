import { execSync } from 'node:child_process';
import 'dotenv/config';

export default function setup() {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) throw new Error('Set TEST_DATABASE_URL (a dedicated database: it is wiped on every run)');
  if (!/test/i.test(url)) throw new Error('TEST_DATABASE_URL must contain "test" – refusing to wipe a non-test database');
  execSync('npx prisma db push --force-reset --skip-generate --accept-data-loss', { stdio: 'inherit', env: { ...process.env, DATABASE_URL: url } });
}
