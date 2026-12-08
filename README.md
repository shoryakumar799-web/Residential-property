# Residential-property
# StayNest Complete — Unified Full-Stack Real Estate Platform

This repository merges the three StayNest project archives (`staynest.zip`, `STAYNESTFORM.zip`, and `staynest-backend.zip`) into a single cohesive monorepo:

- **`frontend/`** — React 19 + TypeScript + Vite + Tailwind CSS v4 marketplace web application, featuring:
  - Property search, map search, neighborhood maps, property detail pages, and multi-step `PropertyInquiryForm`
  - 5 Role-based dashboards: **Buyer**, **Seller**, **Agent**, **Employee** (Internal Advisory Desk), and **Admin**
  - Full Lead Management Workspace (KPI cards, status pipeline, lead assignment, private call comments, CSV export, and audit trails)
  - **`frontend/server/`** — Zero-dependency Node.js + SQLite (`node:sqlite`) API server powering `/api/*` out of the box (auth, properties, inquiries/leads, visits, seeded demo accounts)
- **`backend/`** — Production-grade Express + TypeScript + PostgreSQL + Prisma + Zod REST API (`/api/v1/*`), featuring:
  - JWT access/refresh token rotation, Argon2 password hashing, email verification & password resets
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
**Demo Accounts** (Password: `Staynest@2026`, or use one-click Quick Role Access on `/login`):
- Admin: `nandini.iyer@staynest-demo.in`
- Employee 1: `rohan.verma@staynest-demo.in`
- Employee 2: `kavita.nair@staynest-demo.in`
- Buyer: `aarav.singhania@staynest-demo.in`
- Seller: `raghavendra.k@staynest-demo.in`
- Agent: `meera.deshmukh@staynest-demo.in`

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

From the project root:
cd frontend
npm.cmd run start


Then open:
http://127.0.0.1:4000



