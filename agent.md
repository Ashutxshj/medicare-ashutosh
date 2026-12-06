# Agent Rules & Engineering Regulations — MediCare

> **MANDATORY FIRST READ:** Any AI agent or developer working in this repository MUST read this file (`agent.md`), along with the linked reference documents below, **before writing any code, schema, or UI**.

---

## 1. Mandatory Reference Files (Read First)

1. **Project Planning & Tracking:** [`plan.md`](./plan.md) — Follow stages in order and update checkboxes (`- [x]`) only after verifying the work runs cleanly.
2. **System Architecture:** [`arch.md`](./arch.md) — 3-tier architecture, API module boundaries, RBAC matrix, and screen blueprint.
3. **Database Design & Setup:** [`db.md`](./db.md) — Supabase PostgreSQL setup, exact table/column definitions, constraints, indexes, and dump/restore rules.
4. **UI Design Rules (Binding):** [`ui-design-rules.md`](./ui-design-rules.md) — Visual system, responsive layout, accessibility, component states, and screen review checklist.
5. **UX Design Rules (Binding):** [`../ux-design-rules.md`](../ux-design-rules.md) — Laws of UX (Fitts's Law $\ge 44\times 44\text{px}$ touch targets & $8\text{–}12\text{px}$ spacing, Hick's Law single primary CTA per screen state, Progressive Disclosure, Jakob's Law standard conventions, Miller's Law 3–5 item chunking).
6. **Project Overview & Credentials:** [`README.md`](./README.md) — Demo accounts, setup commands, and submission requirements.

---

## 2. Non-Negotiable Architecture & Data Rules

1. **Strict 3-Tier Separation:**
   - The React `frontend/` MUST NEVER connect to PostgreSQL/Supabase directly.
   - Every single piece of data must flow: `React Client -> Express REST API -> PostgreSQL (Supabase) -> JSON Response`.
2. **Golden Rule — ZERO Hard-Coded Data:**
   - Never hard-code lists, doctors, slots, medicines, dashboard counts, chart series, or recent activity in the frontend.
   - *Reviewer verification test:* If a doctor's fee is updated in the DB or an appointment is deleted in the DB, the UI must immediately reflect the change on refresh.
3. **Pagination & Case-Insensitive Search (Rule R10):**
   - All list endpoints (`doctors`, `appointments`, `patients`, `medicines`, `orders`, `prescriptions`, `lab-tests`, `lab-bookings`) MUST support pagination (`page`, `limit`) and case-insensitive partial search (`ILIKE`).
4. **SQL & Database Safety:**
   - Use parameterized SQL queries (`$1, $2, ...`) via `pg` (`node-postgres`) — NEVER string-interpolate user input into SQL.
   - Multi-step state mutations (booking appointments, creating prescriptions, placing pharmacy orders & decrementing stock) MUST run inside database transactions (`BEGIN` ... `COMMIT` / `ROLLBACK`).

---

## 3. Security, Auth & RBAC Rules

1. **Authentication Flow:**
   - Passwords must be hashed with `bcrypt` before storing in `users.password_hash`. Never store or return plain-text passwords.
   - `POST /api/auth/register` creates **`PATIENT`** accounts only. `DOCTOR`, `PHARMACIST`, and `ADMIN` accounts are created only via Admin APIs or database seed.
   - Login issues a signed JWT containing `{ id, email, role }`.
   - Frontend sends `Authorization: Bearer <token>` on every protected API request.
2. **HTTP Status Discipline:**
   - Missing, expired, or invalid JWT $\rightarrow$ **`401 Unauthorized`**.
   - Valid JWT with wrong role or insufficient ownership $\rightarrow$ **`403 Forbidden`**.
   - Validation error / invalid state / insufficient stock / expired medicine $\rightarrow$ **`400 Bad Request`** with clear `{ message, status, timestamp }`.
   - Duplicate email or double-booked slot $\rightarrow$ **`409 Conflict`**.
3. **Backend Ownership & Data Scoping (R5, R6):**
   - Never rely solely on hiding frontend buttons. Enforce role & ownership in Express middleware and service queries.
   - A `PATIENT` must ONLY ever read/cancel/reschedule their own appointments, prescriptions, orders, and lab bookings.
   - A `DOCTOR` must ONLY ever see their own queue/patients and write prescriptions for appointments assigned to them.
4. **Secrets Hygiene:**
   - Never commit `.env`, Supabase credentials, or JWT secrets. Always maintain `.env.example` in both `backend/` and `frontend/`.

---

## 4. Mandatory Business Rules (R1–R10)

Every rule below MUST be enforced on the backend:

| ID | Rule | Required HTTP & Enforcement |
| :--- | :--- | :--- |
| **R1** | No double-booking (`doctor_id + appointment_date + slot_time` where `status != 'CANCELLED'`), even under concurrent requests | `409 Conflict: "Slot already booked"` — Partial DB unique index + transaction check |
| **R2** | Cannot book past date/time, doctor's weekly off day, or slots outside doctor's configured timings | `400 Bad Request: "Invalid date/slot"` — Backend date/slot generator & validator |
| **R3** | Cannot cancel/reschedule a `COMPLETED` appointment; patient cannot book two active appointments at the exact same date+slot with different doctors | `400` / `409` with clear message — Backend transaction check |
| **R4** | Medicine stock never goes negative; ordering more than available stock fails | `400 Bad Request: "Only X left in stock"` — `SELECT ... FOR UPDATE` inside transaction + DB `CHECK (stock >= 0)` |
| **R5** | Prescription can only be created for an existing appointment belonging to that doctor (`1 appointment = max 1 prescription`) | `403` / `404` / `409` — Backend ownership check + unique `appointment_id` |
| **R6** | Strict JWT scoping (patient sees only own records; doctor sees only own queue/patients) | `403` or filtered by `req.user.id` |
| **R7** | Email unique across all users; phone validated (10 digits) | `409` / `400` — DB `UNIQUE` + Express validator |
| **R8** | Expired medicines (`expiry_date < CURRENT_DATE`) cannot be ordered; show warning badge to Pharmacist/Admin | `400 Bad Request` on checkout + UI badge |
| **R9** | Deactivated doctor (`is_available = false`) disappears from search & cannot be booked (existing bookings remain visible in history) | `404` / `400` on booking + `WHERE is_available = true` in public search |
| **R10** | All list APIs support pagination (`page`, `limit`) and case-insensitive partial search (`ILIKE`) | Backend query builder |

**Required Edge-Case Handling:**
- Concurrent double-booking $\rightarrow$ handled atomically by DB partial unique constraint returning `409`.
- Doctor deactivated after booking $\rightarrow$ existing appointments stay readable in Patient/Doctor history, new bookings blocked.
- Deleting a medicine from catalog when referenced by historical prescriptions/orders $\rightarrow$ use **soft-delete** (`is_active = false`), never hard-delete rows with foreign key history.
- Account deactivation vs appointment history $\rightarrow$ use `users.is_active = false` so historical records remain intact.

---

## 5. UI & UX Directives (Matching Mockups + Design Rules)

Before creating any React component or page:
1. **Follow `ui-design-rules.md` & `ux-design-rules.md` strictly:**
   - **Color System (Rule 4 of UI Rules):** Grayscale base (`#F8FAFC` background, `#FFFFFF` cards, `#E2E8F0` borders, `#0F172A` / `#475569` text) + **one brand hue** in HSB-derived teal shades matching the MediCare reference mockups:
     - Primary Teal: `#0D7A6E` / `#0F766E` (buttons, active nav pill, selected slot/date)
     - Bright Teal accent: `#14B8A6` / `#0D9488` (confirm CTA, highlights)
     - Soft Mint tint: `#ECFDF5` / `#F0FDFA` (calendar container, low-key callouts, notification pill)
     - Deep Slate Sidebar: `#0B2230` / `#0F2937` (left navigation sidebar for dashboards)
     - Semantic status tints ONLY for badges/alerts: Green (Confirmed/Completed/In stock), Amber (Pending/Low stock), Red (Cancelled/Out of stock/Expired).
   - **Typography (Rule 11):** Use **Inter** (or **Plus Jakarta Sans** / **Figtree** via Google Fonts) consistently across the app with slight negative tracking (`-0.01em` to `-0.02em`) on page titles (`h1`).
   - **Light from Above (Rule 2):** Subtle top-to-bottom surface depth and downward shadows (`0 1px 3px rgba(15,23,42,0.06), 0 4px 12px rgba(15,23,42,0.04)`) on raised cards; subtle inset focus/well feel on inputs. Never bottom-light elements.
   - **Whitespace & Chunking (UI Rule 5, UX Miller's Law):** Generous card padding (`20px–24px`), section gaps (`24px+`), clear visual separation, and max 3–5 grouped items per section.
   - **Targets & Primary CTAs (UX Fitts's & Hick's Law):** Buttons $\ge 40\text{–}44\text{px}$ height, $\ge 8\text{–}12\text{px}$ gap between adjacent actions, and one clear primary CTA per screen state.
   - **Stable Hover/Selected States (UI Rule 10):** Never change font-size, font-weight, or text-case on hover/selected — only color, background, border, or shadow.
2. **Match Reference Mockups (Fig 1 – Fig 6):**
   - **Fig 1 (Login & Role Selection):** Split layout — deep teal left panel with `+ MediCare` branding + 4 clickable role cards (`Patient`, `Doctor`, `Admin`, `Pharmacist`); right panel with email, password, selected role field, `Sign In` button, `Register` toggle/link, and seeded demo credentials hint box.
   - **Fig 2 (Patient Dashboard):** Dark sidebar (`+ MediCare`, 7 nav items) + greeting header + notification pill + 4 KPI cards + 2-column row (`Next Appointment` card + teal `Quick Actions` 2x2 grid) + `Recent Visits & Prescriptions` table.
   - **Fig 3 (Doctor Search & Listing):** Top search bar (`Search by name, specialization or symptom...`) + `Search` + `Filters` drawer/bar + specialization filter chips (`All`, `Cardiology`, `Dermatology`, `Pediatrics`, `Orthopedics`, `General Physician`, etc.) + sort control + 3-column responsive doctor card grid (`Avatar`, name, specialization, experience, star rating, consultation fee, next slot, `Book Now` + `View Profile`) + pagination.
   - **Fig 4 (Live Slot Booking):** 2-column picker — soft-mint monthly calendar (disabling past dates & weekly off days, highlighting selected vs fully booked vs available) + right-side slot grid (`Booked` disabled vs available pills) + `Reason for visit` input + bottom dark-slate sticky summary bar with `Confirm Booking` CTA.
   - **Fig 5 (Prescription & Pharmacy Split/Linked View):** Clean clinical Rx card (doctor header, patient meta, medicine table with Dose/Frequency/Duration, Advice, `Add Medicine +` / `Save Prescription` for Doctor, `Download / Print PDF` for Patient) paired with Pharmacy Medicine Order cards showing `In stock`, `Low stock` (amber), `Out of stock` (red, disabled `Notify`), and `View Cart` bar.
   - **Fig 6 (Admin Dashboard):** Dark sidebar (`+ MediCare Admin`) + 4 KPI cards (`Total Patients`, `Doctors`, `Appointments`, `Revenue`) + `Export Report` button + 2-column charts (`Appointments — Last 7 Days` bar chart + `Patients by Department` donut chart via Recharts) + `Latest Appointments` & `Low-Stock Medicines` tables.
3. **Every Screen Must Handle:**
   - Loading state (skeletons or spinner)
   - Empty state (friendly message + CTA, e.g., `"No doctors found"`)
   - Inline form validation & toast error notifications (e.g., `"Slot booked, please pick another"`)
   - Responsive layout (mobile drawer/bottom bar + desktop sidebar)
   - Dedicated `404 Not Found` page

---

## 6. Git & Stage Workflow Rules

1. **Progressive Commits:** Never dump all code into one commit. Commit logically as stages complete using Conventional Commits (`docs:`, `feat:`, `fix:`, `chore:`), aiming for 8–15 clean commits across the project.
2. **Stage Discipline:** Before checking off any item in `plan.md`:
   - Verify the backend endpoint with real API calls (`curl` / script / test) and confirm status codes (`200`, `201`, `400`, `401`, `403`, `404`, `409`).
   - Verify the frontend renders with live DB data and passes `ui-design-rules.md` ¶13 & `ux-design-rules.md` checklists.
3. **Submission Readiness:** Ensure `database/medicare_dump.sql` is tested via clean `psql` restore before considering the project complete.
