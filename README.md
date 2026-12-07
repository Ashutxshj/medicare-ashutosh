# MediCare — Smart Hospital & Pharmacy Management System

A full-stack, role-based Hospital & Pharmacy Management web application built with **React.js (Vite)**, **Node.js (Express)**, and **PostgreSQL (Supabase)**.

Every screen runs end-to-end against authenticated REST APIs and a live relational database—featuring role-based access control, live conflict-free slot booking, digital prescriptions, transactional pharmacy stock management, lab test tracking, and live admin analytics.

---

## Tech Stack & Versions

| Layer | Technology | Details |
| :--- | :--- | :--- |
| **Frontend** | React 18 + Vite | React Router v6, Axios, Tailwind CSS, Lucide Icons, Recharts |
| **Backend** | Node.js + Express | `pg` (`node-postgres`), JWT (`jsonwebtoken`), `bcryptjs`, CORS, `express-validator` |
| **Database** | PostgreSQL 15+ (Supabase) | Relational schema with FKs, `CHECK` constraints, partial unique indexes, and transactional locks |

---

## Demo / Seed Accounts

All 4 roles are pre-seeded in `database/seed.sql`:

| Role | Email | Password | What to Test |
| :--- | :--- | :--- | :--- |
| **Admin** | `admin@medicare.in` | `admin123` | Live KPI dashboard, 7-day & department charts, doctor/patient CRUD, CSV export |
| **Doctor** | `dr.rao@medicare.in` | `doctor123` | Today's appointment queue, mark Complete/No-show, write digital prescription, order lab test |
| **Patient** | `priya@medicare.in` | `patient123` | Search doctors, book live slots, view/print Rx, order medicines, book/track lab tests |
| **Pharmacist** | `pharma@medicare.in` | `pharma123` | Medicine master CRUD, low-stock (`< 10`) & expiry alerts, fulfil patient orders |

> **Note:** Self-registration via `/register` creates **Patient** accounts only. Doctor, Pharmacist, and Admin accounts are provisioned by the Admin or via database seed. Additional seeded doctors (`dr.khan@medicare.in`, `dr.iyer@medicare.in`, `dr.nair@medicare.in`, `dr.shah@medicare.in`, `dr.das@medicare.in`) and patients are also included in `database/seed.sql`.

## Live Deployment

- **Frontend:** [Open MediCare](https://medicare-ashutosh.vercel.app/login)
- **Backend API base URL:** `https://medicare-ashutosh.onrender.com/api`
- **Backend health check:** [Check API status](https://medicare-ashutosh.onrender.com/api/health) — a healthy response is `{"status":"ok"}`.

Use the [live verification runbook and video script](docs/demo-walkthrough.md) to check the deployment, walk through each role, and record the demo. The demo accounts above are shared seeded accounts; changes made while testing (bookings, orders, prescriptions, inventory, or status updates) are saved in the live database.

---

## Folder Structure

```text
medicare-ashutosh/
|-- README.md                  # Project guide, demo accounts, setup & restore steps
|-- plan.md                    # Stage-by-stage development checklist
|-- arch.md                    # 3-tier system architecture & RBAC specification
|-- db.md                      # Supabase setup & complete PostgreSQL schema documentation
|-- agent.md                   # Engineering & UI/UX guidelines
|-- frontend/                  # React + Vite SPA
|-- backend/                   # Node.js + Express REST API
|-- database/
|   |-- schema.sql             # DDL (tables, constraints, indexes)
|   |-- seed.sql               # Seed data
|   `-- medicare_dump.sql      # Portable schema + seed SQL snapshot
`-- docs/                      # ER diagram & Postman collection
```

---

## 10-Minute Setup Steps

### 1. Prerequisites
- Node.js `v18+` and `npm`
- PostgreSQL `15+` (`psql` / `pg_dump`) or a Supabase PostgreSQL project

### 2. Database Setup / Restore
**Option A — Restore the checked-in SQL snapshot:**
```bash
createdb -U postgres medicare
psql -U postgres -d medicare -f database/medicare_dump.sql
```
The checked-in snapshot combines the canonical schema and repeatable seed SQL. It was restored and validated with embedded PostgreSQL; a native `pg_dump` export and clean `psql` restore still require PostgreSQL CLI tools.

**Option B — Fresh setup on Supabase (or empty PostgreSQL DB):**
```bash
psql "<YOUR_SUPABASE_OR_POSTGRES_DATABASE_URL>" -f database/schema.sql
psql "<YOUR_SUPABASE_OR_POSTGRES_DATABASE_URL>" -f database/seed.sql
```

### 3. Backend Setup (`http://localhost:5000`)
```bash
cd backend
cp .env.example .env
# Update DATABASE_URL, DB_SSL (true for Supabase, false for local Postgres), and JWT_SECRET in .env
npm install
npm run dev
```

### 4. Frontend Setup (`http://localhost:5173`)
```bash
cd frontend
cp .env.example .env
# Ensure VITE_API_URL=http://localhost:5000/api
npm install
npm run dev
```

---

## Key Features & Backend Business Rules

- **Strict JWT + RBAC (`401` / `403`):** Every protected endpoint validates JWT and enforces role + resource ownership on the backend.
- **Conflict-Free Live Slot Booking (R1, R2, R3, R9):** Live slots calculated from doctor timings minus active bookings; past dates/weekly offs rejected; concurrent double-bookings blocked by PostgreSQL partial unique indexes (`409 Conflict`).
- **Digital Prescriptions & PDF Print (R5):** 1-to-1 link between completed/active visit and prescription, scoped strictly to the visit's doctor and patient.
- **Transactional Pharmacy Inventory (R4, R8):** Ordering medicines uses `SELECT ... FOR UPDATE` row locking inside a DB transaction; negative stock, expired medicines, and inactive items are rejected at the API level.
- **Lab Test Tracking:** Book tests, progress status (`BOOKED -> SAMPLE_COLLECTED -> REPORT_READY`), and download reports.
- **Live Admin Analytics & Export:** Real-time counts, 7-day appointment bar chart, department distribution donut chart, doctor/patient activation toggles, and CSV export.

## API Verification Without a Local PostgreSQL Server

The backend includes a repeatable integration check backed by embedded PostgreSQL. It applies the schema and seed data, then exercises authentication, RBAC, booking conflicts, prescriptions, stock locking/restoration, expired stock rejection, lab status transitions, and admin endpoints.

```bash
cd backend
npm install
npm run verify:memory
```

For the full app, use a real PostgreSQL 15+ database or Supabase and follow the database setup above. The live Supabase instance was provisioned with `database/schema.sql` and `database/seed.sql`; the checked-in snapshot is built from those canonical files.

Additional implementation notes: [ER diagram](docs/er-diagram.md), [Postman collection](docs/postman_collection.json), [design rules](ui-design-rules.md), and [UX rules](ux-design-rules.md). A timed walkthrough outline is in [docs/demo-walkthrough.md](docs/demo-walkthrough.md).

---

## Screenshots & Demo Video

- **Demo Video (3–6 min):** [Watch the MediCare walkthrough](docs/medicare-demo.mp4) or review the [walkthrough outline](docs/demo-walkthrough.md).
- **Sign-in screen:** [View screenshot](docs/screenshots/medicare-login.png).
- **Patient dashboard:** [View screenshot](docs/screenshots/medicare-patient.png).
- **Doctor queue:** [View screenshot](docs/screenshots/medicare-doctor.png).
- **Pharmacist portal:** [View screenshot](docs/screenshots/medicare-pharmacist.png).
- **Admin dashboard:** [View screenshot](docs/screenshots/medicare-admin.png).

## Known Limitations
- Payments, SMS/email reminders, and video consultations are not integrated.
- The lab report download is a printable booking summary, not a clinical result document. Upload or connect real result files before clinical use.
