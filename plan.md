# Project Execution Plan — MediCare

Check off (`- [x]`) each item only after implementation and verification against `agent.md`, `arch.md`, `db.md`, `ui-design-rules.md`, and `ux-design-rules.md`. Completing documentation does not mark an application implementation stage complete.

---

## Stage 0 — Repository, Planning & Architecture Setup
- [x] Create project repository `medicare-ashutosh` with `frontend/`, `backend/`, `database/`, `docs/` folders and initialize Git
- [x] Create `.gitignore` (excluding `node_modules/`, `.env`, `dist/`, `uploads/`)
- [x] Create `agent.md` (binding engineering, RBAC, R1–R10, and UI/UX rules)
- [x] Create `arch.md` (3-tier architecture, tech stack, RBAC matrix, API modules, screen map)
- [x] Create `db.md` (Supabase PostgreSQL setup, full schema, constraints, seed minimums, dump/restore workflow)
- [x] Create `README.md` (seed accounts, tech stack, setup guide)
- [x] Create `plan.md` (this checklist)
- [x] Add repository-local `ui-design-rules.md` and `ux-design-rules.md` referenced by the engineering guide

---

## Stage 1 — Database Schema & Seed Data (PostgreSQL / Supabase)
- [x] Write `database/schema.sql` with all 12 tables, foreign keys, `CHECK` constraints, and partial unique indexes (`R1`, `R3`, `R4`, `R5`, `R7`)
- [x] Write `database/seed.sql` with 4 mandatory demo accounts + 13+ users, 6 doctors, 16+ medicines (incl. low-stock, out-of-stock, expired), 12+ appointments, 4+ prescriptions, 6+ lab tests, lab bookings, pharmacy orders, and reviews
- [x] Connect Supabase PostgreSQL project and execute `schema.sql` + `seed.sql` cleanly
- [x] Verify schema, repeatable seed counts, and critical DB constraints using embedded PostgreSQL (`npm run verify:memory`)

---

## Stage 2 — Backend Foundation & Auth/RBAC (`backend/`)
- [x] Initialize Node.js + Express app (`package.json`, `.env.example`, `src/config/db.js`, CORS, JSON parser, global error handler)
- [x] Implement JWT authentication middleware (`401` on missing/invalid token) and RBAC guard (`403` on wrong role)
- [x] Implement `/api/auth/register` (Patient only, bcrypt hash, email uniqueness `409`, phone validation `400` — R7)
- [x] Implement `/api/auth/login` (returns JWT `{ id, email, role }` + user profile) and `/api/auth/me`
- [x] Implement `/api/profile` (`PUT /` role-specific updates + `PUT /password`)
- [x] Commit Stage 1 & 2 progress cleanly to Git (`409cdd0`, `1acb61c`)

---

## Stage 3 — Doctor Search, Live Slot Engine & Appointments (M2, M3)
- [x] Implement `GET /api/doctors` (search by name/specialization/symptom, filters, sort, pagination — R9, R10) and `GET /api/doctors/:id`
- [x] Implement `GET /api/doctors/:id/slots?date=YYYY-MM-DD` (live slots from doctor timings minus active bookings and past times — R2)
- [x] Implement `POST /api/appointments` inside DB transaction enforcing R1 (`409`), R2 (`400`), R3 (`409`), R9 (`404`/`400`)
- [x] Implement `GET /api/appointments/my`, `PATCH /api/appointments/:id/cancel`, `PATCH /api/appointments/:id/reschedule` (blocking `COMPLETED` — R3, scoping by JWT — R6)
- [x] Implement Doctor endpoints: `GET /api/appointments/doctor/queue`, `PATCH /api/appointments/:id/status` (`COMPLETED` / `NO_SHOW`)
- [x] Commit Doctor & Appointment APIs (`df02088`)

---

## Stage 4 — Prescriptions, Pharmacy Stock & Lab Tests (M4, M5, M6)
- [x] Implement `POST /api/prescriptions`, `GET /api/prescriptions/my`, `GET /api/prescriptions/:id` (enforcing doctor ownership R5 & patient scoping R6)
- [x] Implement Pharmacy Medicine Master CRUD (`GET/POST/PUT/DELETE /api/pharmacy/medicines` with soft-delete `is_active = false`, pagination, search, low-stock & expiry flags)
- [x] Implement `POST /api/pharmacy/orders` inside transaction with `FOR UPDATE` stock lock, R4 (`stock >= qty`), R8 (`expiry_date >= today`), and `is_active` check
- [x] Implement `GET /api/pharmacy/orders` (scoped by role) and `PATCH /api/pharmacy/orders/:id/status` (`PENDING -> DELIVERED` / `CANCELLED` stock restore)
- [x] Implement Lab Tests APIs (`GET /api/labs/tests`, `POST /api/labs/bookings`, `GET /api/labs/bookings`, `PATCH /api/labs/bookings/:id/status`, report download endpoint)
- [x] Commit Prescription, Pharmacy & Lab APIs (`056c112`)

---

## Stage 5 — Dashboards, Admin Management & Docs (M7)
- [x] Implement `GET /api/dashboard/patient` (live KPIs, next appointment, recent visits)
- [x] Implement `GET /api/admin/overview` (live KPIs, 7-day appointments series, department breakdown, latest appointments, low-stock alerts, recent registrations)
- [x] Implement Admin CRUD & toggles for doctors (`/api/admin/doctors`), patients (`/api/admin/patients`), all appointments/prescriptions/orders, and CSV export
- [x] Implement `POST /api/doctors/:id/reviews` (only completed visits)
- [x] Add Postman collection (`docs/postman_collection.json`) and ER diagram (`docs/er-diagram.md`)
- [x] Commit Backend & Docs (`ede0f8d`, `a88afa4`)

---

## Stage 6 — Frontend Foundation & Auth UI (`frontend/`)
- [x] Initialize React + Vite + Tailwind CSS + React Router + Axios + Lucide Icons + Recharts + Inter font
- [x] Set up theme tokens matching `ui-design-rules.md` & mockups (grayscale base, single teal HSB palette, light-from-above shadows, stable hover/selected states)
- [x] Implement `AuthContext`, `CartContext`, Axios JWT interceptor, protected route guards, Toast system, Loading Skeletons, Empty States, and `404` page
- [x] Build Login & Role Selection screen (matching Fig 1) + Patient Registration form with inline validation
- [x] Build responsive Role Shell Layout (dark slate sidebar on desktop, drawer/nav on mobile, top header, notification pill)
- [x] Commit Frontend foundation & Auth UI (`c3ea822`)

---

## Stage 7 — Patient, Doctor, Pharmacist & Admin Screens
- [x] Build **Patient Dashboard** (Fig 2: KPIs, Next Appointment, Quick Actions, Recent Visits)
- [x] Build **Find Doctors & Doctor Profile** (Fig 3: search, chips, filters, sort, cards, pagination, profile + reviews)
- [x] Build **Live Slot Booking** (Fig 4: calendar disabling past/off days, live slot grid, reason input, dark summary bar, confirmation ID) & **My Appointments**
- [x] Build **Prescriptions & Pharmacy Ordering** (Fig 5: print/PDF Rx view, cart drawer/checkout, order history, stock/expiry badges)
- [x] Build **Lab Tests** (catalog, book, status stepper, download report)
- [x] Build **Doctor Portal** (Today's Queue, Complete/No-show, Write Rx editor + order lab test, Profile/Timings)
- [x] Build **Pharmacist Portal** (Medicine CRUD, Low-Stock `< 10` & Expiry alerts, Order Fulfilment)
- [x] Build **Admin Portal** (Fig 6: KPIs, Recharts bar & donut charts, Latest Appointments, Doctor/Patient CRUD & activation toggles, CSV Export)
- [x] Build **Profile & Settings** page across all 4 roles
- [x] Commit Frontend feature screens in clean logical commits (`77296f0`)

---

## Stage 8 — End-to-End Verification, UI/UX Audit & DB Dump Test
- [ ] Audit every screen against the review checklists in `ui-design-rules.md` and `ux-design-rules.md`
- [x] Verify Golden Rule: modify DB values directly and confirm frontend reflects updates (zero hard-coded data)
- [x] Test all Business Rules **R1–R10** via direct API requests (bypassing UI): `401`, `403`, `409` double-booking, `400` past/off slot, `400` insufficient/expired stock, ownership checks
- [ ] Export `database/medicare_dump.sql` (`--schema=public --no-owner --no-acl`) and verify clean `dropdb` + `createdb` + `psql` restore locally + login check

---

## Stage 9 — Documentation, Video & Submission
- [x] Capture screenshots of running app (all 4 roles) and update `README.md`
- [x] Verify `README.md` includes exact 10-minute setup, DB restore command, 4 demo logins, features & limitations
- [x] Record 3–6 minute voice-over screen recording covering all 6 required walkthrough steps
- [x] Push public GitHub repo (`medicare-ashutosh`) and verify clean clone + incognito video access
- [ ] Send submission email with repo link, DB dump, video link, 4 demo credentials, and tech choices

---

## Verification Notes (2026-12-06)
- Live Supabase PostgreSQL 17.12 provisioned from `database/schema.sql` and `database/seed.sql`; verified all seeded table counts and restored the appointment count to 14 after removing walkthrough-only bookings.
- `backend/npm run verify:memory`: passed the checked-in SQL snapshot restore, repeatable seed counts, and Stage 1–5 API checks, including auth/RBAC, scheduling, ownership, prescriptions, stock/expiry, labs, admin, pagination/search, doctor deactivation, and API response to a direct database update.
- `frontend/npm run build`: passed production build. Live browser checks passed for all four roles; screenshots are in `docs/screenshots/` and the 3:45 voice-over walkthrough is `docs/medicare-demo.mp4`.
- `database/medicare_dump.sql` is a portable snapshot combining canonical schema and seed SQL, restored in embedded PostgreSQL. A native `pg_dump --schema=public --no-owner --no-acl` export and clean PostgreSQL CLI restore remain unverified because `pg_dump`/`psql` are unavailable.
- Public push verified at `575be53`: anonymous shallow clone succeeded, the clone contains the SQL snapshot and MP4 without `.env`, and GitHub returned HTTP 200 for the public MP4 URL. Submission email remains pending a recipient address and a connected mail account.
