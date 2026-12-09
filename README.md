# StayNest Complete — Unified Full-Stack Real Estate Platform

This repository merges the three StayNest project archives (`staynest.zip`, `STAYNESTFORM.zip`, and `staynest-backend.zip`) into a single cohesive monorepo:

- **`frontend/`** — React 19 + TypeScript + Vite + Tailwind CSS v4 marketplace web application, featuring:
  - Property search, map search, neighborhood maps, property detail pages, and multi-step `PropertyInquiryForm`
  - 5 Role-based dashboards: **Buyer**, **Seller**, **Agent**, **Employee** (Internal Advisory Desk), and **Admin**
  - Full Lead Management Workspace (KPI cards, status pipeline, lead assignment, private call comments, CSV export, and audit trails)
  - **`frontend/server/`** — Node.js + SQLite (`node:sqlite`) API server powering `/api/*` (phone OTP auth, properties, inquiries/leads, visits)
- **`backend/`** — Production-grade Express + TypeScript + PostgreSQL + Prisma + Zod REST API (`/api/v1/*`), featuring:
  - JWT access/refresh token rotation, MSG91 phone OTP for buyers and sellers, and one environment-provisioned administrator login
  - Full property lifecycle & RERA/document moderation, agency team management, buyer-seller messaging, property reviews & abuse reports, and Razorpay payment/promotion integration

---

## Quick Start

### Option A: Frontend + Built-in SQLite Lead & Marketplace Server (Fastest, Zero External DB)
```bash
cd frontend
npm install
# Terminal 1: Start the built-in Node/SQLite API server on http://127.0.0.1:4000
npm run server

# Terminal 2: Start the Vite dev server on http://localhost:5173 (proxies /api -> :4000)
npm run dev
```
Configure the following in `frontend/.env` before starting the API:

- `MSG91_AUTH_KEY` and `MSG91_TEMPLATE_ID` for SMS one-time passwords
- `STAYNEST_ADMIN_EMAIL` and `STAYNEST_ADMIN_PASSWORD` for the sole administrator account. Use a password of at least 16 characters.

Copy the variable names from `frontend/.env.example`. The API refuses customer sign-in if MSG91 is not configured; there is no demo OTP or demo-account bypass.

### Option B: Enterprise PostgreSQL + Prisma Backend (`backend/`)
```bash
cd backend
cp .env.example .env
docker compose up -d
npm install
npx prisma migrate dev --name init
npm run db:seed
npm run dev
```
See `backend/README.md` and `backend/docs/API.md` for full endpoint documentation.
