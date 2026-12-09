# StayNest backend

Express · TypeScript · PostgreSQL · Prisma · Zod. API reference: [`docs/API.md`](docs/API.md).

## Setup
```bash
cp .env.example .env            # set JWT_ACCESS_SECRET (openssl rand -base64 48)
docker compose up -d            # Postgres with `staynest` and `staynest_test` databases
npm install
npx prisma migrate dev --name init   # creates + applies the first migration (commit prisma/migrations)
npm run db:seed                 # amenities, 3 promotion plans, admin from SEED_ADMIN_*
npm run dev                     # http://localhost:4000  (GET /health)
```
Customer accounts register and sign in with a MSG91 phone OTP; set `MSG91_AUTH_KEY` and `MSG91_TEMPLATE_ID`. The only administrator is provisioned by `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD` in the server environment. Use a password of at least 16 characters, then rerun `npm run db:seed` after changing it. Never put these values in frontend code.

## Tests
Integration tests hit a real Postgres (`TEST_DATABASE_URL`, must contain "test"; it is wiped each run).
```bash
npm test
```
Suites: auth, property lifecycle + search, buyer engagement + messaging, payments (signature / amount / idempotency), admin + agencies.

## Production notes
- `NODE_ENV=production` refuses to start with `PAYMENT_PROVIDER=mock`, default payment secrets, missing SMTP/MSG91 configuration, or missing administrator credentials.
- Run `npm run build && npm run db:deploy && npm start`. Set `TRUST_PROXY=1` behind a load balancer.
- Uploads go to `UPLOAD_DIR` (local disk). Swap `src/lib/storage.ts` for S3/GCS before running more than one instance.
- Point the gateway webhook at `POST /api/v1/payments/webhook`.
- Extra tables beyond your list: `RefreshToken`, `OneTimeToken` (session + email/reset tokens).
