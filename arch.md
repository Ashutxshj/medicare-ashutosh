# System Architecture — MediCare (Smart Hospital & Pharmacy Management System)

This document captures the system architecture, tech stack choices, RBAC matrix, API module design, and UI screen map derived from the **MediCare Skill Evaluation Task**.

---

## 1. High-Level 3-Tier Architecture

> **Core Principle:** The frontend NEVER communicates with the database directly. Every interaction flows through authenticated Express REST APIs backed by PostgreSQL (hosted on Supabase).

```
+-------------------------------------------------------------------------+
|                        1. CLIENT APP (React + Vite)                     |
|  - React Router v6 (Role-protected routes)                              |
|  - Axios (JWT Bearer Interceptor + Global 401/403/409/400 handling)     |
|  - Tailwind CSS + Lucide Icons + Recharts                               |
|  - Portals: Patient | Doctor | Pharmacist | Admin                       |
+------------------------------------+------------------------------------+
                                     |
                              HTTPS / JSON (REST)
                      Authorization: Bearer <JWT>
                                     |
                                     v
+-------------------------------------------------------------------------+
|                    2. API LAYER (Node.js + Express)                     |
|                                                                         |
|  +-----------------------+  +--------------------+  +----------------+  |
|  |   AUTH & SECURITY     |  |   CORE SERVICES    |  | COMMON / UTILS |  |
|  | - Register (Patient)  |  | - Doctors & Slots  |  | - CORS         |  |
|  | - Login (JWT issue)   |  | - Appointments     |  | - Global Error |  |
|  | - bcrypt hashing      |  |   (no double-book) |  |   Handler      |  |
|  | - JWT verify (401)    |  | - Prescriptions    |  | - Validation   |  |
|  | - RBAC guard (403)    |  | - Pharmacy & Stock |  | - Pagination   |  |
|  | - Ownership scoping   |  | - Lab Tests        |  | - CSV Export   |  |
|  |                       |  | - Analytics/KPIs   |  | - Report Files |  |
|  +-----------------------+  +--------------------+  +----------------+  |
+------------------------------------+------------------------------------+
                                     |
                      node-postgres (pg) Pool + SSL
                   Parameterized Queries & Transactions
                                     |
                                     v
+-------------------------------------------------------------------------+
|                3. DATABASE LAYER (PostgreSQL on Supabase)               |
|  - Schema: users, doctors, patients, appointments, prescriptions,       |
|    prescription_items, medicines, orders, order_items, lab_tests,       |
|    lab_bookings, reviews                                                |
|  - Constraints: Partial Unique Index (R1), CHECK (stock >= 0) (R4),     |
|    Unique email (R7), Unique appointment_id on prescriptions (R5)       |
|  - Deliverable: database/schema.sql, seed.sql, medicare_dump.sql        |
+-------------------------------------------------------------------------+
```

### Standard Backend Request Flow
```
Client Request
  -> Express Route + Auth/Role Middleware (401 / 403)
  -> Input Validator (400)
  -> Controller (parses params, delegates to service)
  -> Service / Business Logic (enforces R1–R10, transactions)
  -> Repository / pg Query Layer (parameterized SQL)
  -> PostgreSQL (Supabase)
  -> Uniform JSON Response / Global Error Handler ({ message, status, timestamp })
```

---

## 2. Chosen Tech Stack

| Layer | Choice | Key Libraries & Rationale |
| :--- | :--- | :--- |
| **Frontend** | **React 18 + Vite** | `react-router-dom` (routing + role guards), `axios` (API client + token interceptor), `tailwindcss` (utility styling adhering to `ui-design-rules.md`), `lucide-react` (icons), `recharts` (Admin bar & donut charts), `react-hot-toast` (notifications). |
| **Backend** | **Node.js + Express** | `express`, `pg` (`node-postgres` — simplest, zero ORM/pooler friction with Supabase, explicit `BEGIN/COMMIT` transactions and native partial-index support), `jsonwebtoken`, `bcryptjs`, `cors`, `dotenv`, `express-validator` (or `zod`), `multer` (optional lab report upload). |
| **Database** | **PostgreSQL (Supabase)** | Managed PostgreSQL 15+ on Supabase (`public` schema only). Full SQL DDL (`schema.sql`), deterministic seed (`seed.sql`), and clean `pg_dump` export (`medicare_dump.sql`) restorable on any standard PostgreSQL instance. |
| **Docs & Tools** | **Git + Postman/OpenAPI** | Clean commit history (`feat:`, `fix:`, `docs:`), Postman collection + ER diagram in `docs/`. |

> **Why `pg` (`node-postgres`) instead of an ORM?**
> Using `pg` directly keeps `database/schema.sql`, `database/seed.sql`, and Supabase 100% aligned with zero schema drift, handles PostgreSQL partial unique indexes (`WHERE status != 'CANCELLED'`) and row-level locks (`SELECT ... FOR UPDATE`) natively, and avoids ORM-specific issues with Supabase connection poolers.

---

## 3. Repository Folder Structure

```text
medicare-ashutosh/
|-- README.md                  # Setup guide, demo logins, features, screenshots, video link
|-- plan.md                    # Stage-by-stage checklist tracking build progress
|-- arch.md                    # System architecture (this file)
|-- db.md                      # Database setup, Supabase config, full table/field specs
|-- agent.md                   # Binding engineering & UI/UX rules for agents
|-- .gitignore                 # Excludes node_modules/, .env, dist/, uploads/
|-- frontend/                  # React + Vite SPA
|   |-- .env.example
|   |-- package.json
|   `-- src/
|       |-- api/               # Axios instance & typed API modules
|       |-- components/        # Reusable UI primitives, layout, sidebar, modals, badges
|       |-- context/           # AuthContext, CartContext
|       |-- pages/             # Login/Register, Patient, Doctor, Pharmacist, Admin, 404
|       `-- utils/             # Formatters, date helpers, CSV export, print helpers
|-- backend/                   # Express REST API
|   |-- .env.example
|   |-- package.json
|   `-- src/
|       |-- config/            # env, db pool (Supabase SSL)
|       |-- middleware/        # authenticate (401), authorizeRoles (403), errorHandler
|       |-- routes/            # auth, doctors, appointments, prescriptions, pharmacy, labs, admin, profile
|       |-- controllers/       # HTTP request/response handlers
|       |-- services/          # Business logic & transactions (R1–R10)
|       `-- utils/             # Slot generator, validators, custom AppError classes
|-- database/
|   |-- schema.sql             # Clean DDL (tables, enums/checks, FKs, indexes)
|   |-- seed.sql               # Seeded demo accounts + realistic hospital data
|   `-- medicare_dump.sql      # Mandatory full pg_dump (schema + data)
`-- docs/
    |-- er-diagram.md          # Text/Mermaid ER diagram
    `-- postman_collection.json # API test collection
```

---

## 4. Role-Based Access Control (RBAC Matrix)

All permissions below are enforced in the **Express backend** via `authenticate` (JWT check $\rightarrow$ `401`) and `authorizeRoles(...)` + resource ownership checks ($\rightarrow$ `403`).

| Capability | Patient | Doctor | Pharmacist | Admin |
| :--- | :---: | :---: | :---: | :---: |
| Self-Register | Yes | No (Admin/Seed) | No (Admin/Seed) | No (Seed) |
| Login / Logout / View Own Profile | Yes | Yes | Yes | Yes |
| Search Doctors, View Profile & Live Slots | Yes | No | No | Yes |
| Book / Cancel / Reschedule Appointment | Own only | No | No | Any |
| View Today's Queue, Mark Complete / No-Show | No | Own only | No | Yes |
| Write / Edit Prescription (linked to visit) | View own | Own visits only | View | Yes |
| Manage Medicines & Stock (CRUD, low-stock) | Order only | No | Yes | Yes |
| View / Fulfil Medicine Orders | Own only | No | Yes | Yes |
| Book Lab Test, View/Download Report | Yes | Order for patient | No | Yes (update status/report) |
| Manage Doctors & Patients (CRUD, activate/deactivate) | No | No | No | Yes |
| Admin Dashboard, Charts, Reports & Export | No | No | No | Yes |

---

## 5. API Module Design

Base prefix: `/api`

1. **Auth (`/api/auth`)**
   - `POST /register` — Patient registration (`name`, `email`, `password >= 6`, `phone`, optional patient info)
   - `POST /login` — Email + password (optional role check) $\rightarrow$ `{ token, user }`
   - `GET /me` — Current authenticated user + role profile
2. **Profile (`/api/profile`)**
   - `PUT /` — Update own name/phone/address + role-specific fields (Doctor: timings/fee/bio/specialization; Patient: age/blood_group/allergies/emergency_contact)
   - `PUT /password` — Change password (verifies current password with `bcrypt`)
3. **Doctors (`/api/doctors`)**
   - `GET /` — Public/Patient/Admin doctor search (`q` matching name/specialization/symptoms, filters: `specialization`, `minExp`, `minRating`, `maxFee`, `availability=today|tomorrow`, `sort=rating|fee_asc|experience`, `page`, `limit`)
   - `GET /:id` — Doctor full profile + reviews + next available slot
   - `GET /:id/slots?date=YYYY-MM-DD` — Live slot grid computed from doctor timings minus active (`!= CANCELLED`) DB bookings and past times (R2, R9)
   - `POST /:id/reviews` — Patient submits review (only if patient has a `COMPLETED` visit with that doctor)
4. **Appointments (`/api/appointments`)**
   - `POST /` — Patient books slot (enforces R1, R2, R3, R9 inside transaction)
   - `GET /my` — Patient's appointments (`status`, `timeframe=upcoming|past`, pagination)
   - `GET /doctor/queue` — Doctor's today's queue (or filtered by date) in `slot_time` order
   - `PATCH /:id/cancel` — Patient (own) or Admin cancels (blocks if `COMPLETED` — R3)
   - `PATCH /:id/reschedule` — Patient (own) or Admin moves date/slot (re-runs R1, R2, R3)
   - `PATCH /:id/status` — Doctor (own) or Admin marks `COMPLETED` or `NO_SHOW`
5. **Prescriptions (`/api/prescriptions`)**
   - `POST /` — Doctor creates prescription + `prescription_items` for own appointment (`1:1`, enforces R5)
   - `GET /my` — Patient views own prescriptions (`page`, `limit`)
   - `GET /:id` — Scoped prescription details (Patient own, Doctor own, Pharmacist, Admin) for view/print PDF
6. **Pharmacy (`/api/pharmacy`)**
   - `GET /medicines` — Paginated, searchable medicine catalog (`q`, `category`, `lowStock`, `expired`, `includeInactive` for Pharmacist/Admin)
   - `POST /medicines` / `PUT /medicines/:id` / `DELETE /medicines/:id` (soft-delete `is_active = false`) — Pharmacist/Admin
   - `POST /orders` — Patient places order (`prescription_id` optional, `items[]`); transaction checks `is_active`, non-expired (R8), `stock >= qty` with `FOR UPDATE` (R4), decrements stock
   - `GET /orders` — Patient sees own orders; Pharmacist/Admin see all orders (`status`, pagination)
   - `PATCH /orders/:id/status` — Pharmacist/Admin updates `PENDING -> DELIVERED` (or `CANCELLED` restoring stock)
7. **Lab Tests (`/api/labs`)**
   - `GET /tests` — Paginated list of lab tests (`price`, `turnaround_hours`)
   - `POST /bookings` — Patient books test (or Doctor orders test for patient)
   - `GET /bookings` — Patient sees own bookings; Doctor sees ordered/patient tests; Admin sees all
   - `PATCH /bookings/:id/status` — Admin updates `BOOKED -> SAMPLE_COLLECTED -> REPORT_READY` + `report_url`
   - `GET /bookings/:id/report` — Download/render report PDF (scoped to owner/admin/doctor)
8. **Dashboards & Admin (`/api/dashboard`, `/api/admin`)**
   - `GET /api/dashboard/patient` — Live KPIs (`upcomingCount`, `activePrescriptions`, `readyLabs`, `medicineSpendMonth`), `nextAppointment`, `recentVisits`
   - `GET /api/admin/overview` — Live KPIs (`totalPatients`, `totalDoctors`, `todayAppointments`, `totalRevenue`), `appointmentsLast7Days`, `patientsByDepartment`, `latestAppointments`, `lowStockMedicines`, `recentRegistrations`
   - `GET/POST/PUT/PATCH /api/admin/doctors` — Create/edit/toggle `is_available` (R9)
   - `GET/PUT/PATCH /api/admin/patients` — List/search/edit/toggle `is_active`
   - `GET /api/admin/appointments`, `/api/admin/prescriptions`, `/api/admin/export` (CSV)

---

## 6. Screen Inventory (Aligned with PDF Fig 1 – Fig 6)

1. **Login & Role Selection (`/` / `/login` & `/register`)** — Fig 1 split-screen role selector + auth form + demo credentials hint.
2. **Patient Portal:**
   - Dashboard (Fig 2: 4 KPIs, Next Appointment, 2x2 Quick Actions, Recent Visits)
   - Find Doctors & Profile (Fig 3: Search, chips, filters, sort, cards, pagination, Doctor Profile modal/page)
   - Book Appointment (Fig 4: Calendar + live time slots + reason + dark-slate sticky summary bar)
   - My Appointments (Upcoming/Past tabs, Cancel, Reschedule modal, View Rx)
   - My Prescriptions & Order Medicines (Fig 5: Print/PDF Rx + Pharmacy cart & checkout)
   - Lab Tests (Catalog, Book, Status stepper, Download report)
   - Profile & Health Info
3. **Doctor Portal:**
   - Today's Queue & Dashboard (slot-ordered queue, Complete / No-show, quick Rx trigger)
   - Write Prescription & Order Lab Test (Fig 5 left: search medicine master, dose/frequency/duration, advice)
   - Patient History / Appointments
   - Profile & Timings/Fees Settings
4. **Pharmacist Portal:**
   - Pharmacy Inventory & Low-Stock/Expiry Alerts (`stock < 10`, expired badges, Medicine CRUD)
   - Orders Management (`PENDING -> DELIVERED` fulfilment, inspect linked Rx)
   - Profile
5. **Admin Portal:**
   - Admin Overview (Fig 6: 4 KPIs, 7-day bar chart, department donut chart, Latest Appointments, Low-stock alerts, CSV Export)
   - Manage Doctors (Add/Edit/Activate-Deactivate)
   - Manage Patients (Search/Edit/Activate-Deactivate)
   - All Appointments / Prescriptions / Pharmacy / Lab Bookings Management
6. **Common:** `404 Not Found`, Profile & Password Change, Toast Notifications, Loading Skeletons, Empty/Error States.
