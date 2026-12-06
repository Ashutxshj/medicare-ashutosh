# Database Design & Supabase Setup Guide — MediCare

This document specifies the complete PostgreSQL schema, constraints, indexes, seed data, and setup/dump procedures for **MediCare** using **PostgreSQL on Supabase**.

---

## 1. Database Hosting & Connection Architecture (Supabase)

We use **Supabase** strictly as our managed **PostgreSQL 15+ database** (all authentication and RBAC are handled in our Node.js/Express backend via `bcrypt` and `jsonwebtoken`, as required by the evaluation specification).

### Setup Steps (Supabase)
1. Create a new project in [Supabase](https://supabase.com/) (e.g., `medicare-db`).
2. Copy the PostgreSQL connection string from **Project Settings $\rightarrow$ Database $\rightarrow$ Connection String**:
   - Use the **Session Pooler** (IPv4-compatible, port `5432` or `6543`) or **Direct Connection** URI depending on your network.
   - Format: `postgresql://postgres.[project-ref]:[YOUR-PASSWORD]@aws-0-[region].pooler.supabase.com:5432/postgres`
3. Configure `backend/.env`:
   ```env
   DATABASE_URL=postgresql://postgres.<ref>:<password>@<host>:5432/postgres
   DB_SSL=true
   ```
   In `backend/src/config/db.js`, `pg.Pool` uses `{ connectionString: process.env.DATABASE_URL, ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : false }`.
4. **Initialize Schema & Seed Data:**
   - Option A (Supabase SQL Editor): Run `database/schema.sql`, then run `database/seed.sql`.
   - Option B (`psql` CLI):
     ```bash
     psql "$DATABASE_URL" -f database/schema.sql
     psql "$DATABASE_URL" -f database/seed.sql
     ```

---

## 2. Mandatory Database Dump & Clean Restore (`database/medicare_dump.sql`)

> **CRITICAL SUPABASE RULE:** A raw full-database `pg_dump` against Supabase includes Supabase's internal schemas (`auth`, `storage`, `realtime`, `supabase_functions`) and roles (`supabase_admin`), which **will fail** when the evaluator restores `medicare_dump.sql` into a standard local PostgreSQL instance!

Therefore, ALWAYS export **only the `public` schema** without owner/ACL statements:

### Export Command (Run against Supabase before submission)
```bash
pg_dump "$DATABASE_URL" --schema=public --no-owner --no-acl --clean --if-exists -f database/medicare_dump.sql
```

### Mandatory Restore Test (Verify Locally Before Submission)
Test restoring into a clean local PostgreSQL database (`medicare`):
```bash
dropdb -U postgres --if-exists medicare
createdb -U postgres medicare
psql -U postgres -d medicare -f database/medicare_dump.sql
```
After running the restore, point `backend/.env` temporarily to `postgresql://postgres:<pass>@localhost:5432/medicare`, start the backend, and verify login with all 4 demo accounts works seamlessly.

---

## 3. Entity-Relationship Overview

```
users (1) ────── (0..1) doctors (1) ────── (N) appointments (N) ────── (1) patients (0..1) ────── (1) users
                      │                          │                            │
                      │                          ├── (0..1) prescriptions     ├── (N) orders ── (N) order_items ── (1) medicines
                      │                          │         │                  │
                      └── (N) reviews            │         └── (N) prescription_items ── (1) medicines
                                                 │
                                                 └── (patient) ── (N) lab_bookings ── (1) lab_tests
```

---

## 4. Tables, Fields, Constraints & Indexes

### 4.1 `users`
Stores authentication credentials and role identity for all 4 roles.

| Column | Type | Constraints / Notes |
| :--- | :--- | :--- |
| `id` | `SERIAL` | `PRIMARY KEY` |
| `name` | `VARCHAR(120)` | `NOT NULL` |
| `email` | `VARCHAR(150)` | `UNIQUE NOT NULL` (lowercase normalized; enforces **R7**) |
| `password_hash` | `TEXT` | `NOT NULL` (bcrypt hash; never plain text) |
| `phone` | `VARCHAR(20)` | `NOT NULL` (10-digit validated; **R7**) |
| `role` | `VARCHAR(20)` | `NOT NULL CHECK (role IN ('ADMIN','DOCTOR','PATIENT','PHARMACIST'))` |
| `is_active` | `BOOLEAN` | `NOT NULL DEFAULT TRUE` (soft deactivation preserves history) |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` |

- **Indexes:** `idx_users_email` (unique), `idx_users_role` (`role`).

---

### 4.2 `doctors`
1-to-1 profile extension for users with `role = 'DOCTOR'`.

| Column | Type | Constraints / Notes |
| :--- | :--- | :--- |
| `id` | `SERIAL` | `PRIMARY KEY` |
| `user_id` | `INTEGER` | `UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE` |
| `specialization` | `VARCHAR(100)` | `NOT NULL` (e.g., `Cardiology`, `Dermatology`, `Pediatrics`, `Orthopedics`, `General Physician`, `Neurology`) |
| `qualifications` | `VARCHAR(200)` | `NOT NULL` (e.g., `MBBS, MD (Cardiology)`) |
| `experience_years` | `INTEGER` | `NOT NULL DEFAULT 0 CHECK (experience_years >= 0)` |
| `consultation_fee` | `NUMERIC(10,2)` | `NOT NULL CHECK (consultation_fee >= 0)` |
| `rating` | `NUMERIC(3,2)` | `NOT NULL DEFAULT 4.5 CHECK (rating >= 0 AND rating <= 5)` |
| `bio` | `TEXT` | Nullable clinical biography |
| `symptom_tags` | `TEXT` | Comma-separated keywords (e.g., `fever,cough,chest pain`) to power symptom search (M2) |
| `timings` | `JSONB` | `NOT NULL` — e.g. `{"days":[1,2,3,4,5,6],"offDays":[0],"start":"10:00","end":"16:00","slotMinutes":30,"breaks":["13:00","13:30"]}` (**R2**) |
| `is_available` | `BOOLEAN` | `NOT NULL DEFAULT TRUE` (**R9**: false hides from search & blocks new bookings) |

- **Indexes:** `idx_doctors_specialization` (`specialization`), `idx_doctors_available` (`is_available`).

---

### 4.3 `patients`
1-to-1 profile extension for users with `role = 'PATIENT'`.

| Column | Type | Constraints / Notes |
| :--- | :--- | :--- |
| `id` | `SERIAL` | `PRIMARY KEY` |
| `user_id` | `INTEGER` | `UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE` |
| `age` | `INTEGER` | `CHECK (age >= 0 AND age <= 130)` |
| `gender` | `VARCHAR(20)` | `CHECK (gender IN ('Male','Female','Other'))` |
| `blood_group` | `VARCHAR(10)` | e.g., `O+`, `A+`, `B+`, `AB-` |
| `address` | `TEXT` | Nullable |
| `allergies` | `TEXT` | Nullable |
| `emergency_contact` | `VARCHAR(30)` | Nullable |

---

### 4.4 `appointments`
Core scheduling table with DB-level double-booking protection.

| Column | Type | Constraints / Notes |
| :--- | :--- | :--- |
| `id` | `SERIAL` | `PRIMARY KEY` |
| `patient_id` | `INTEGER` | `NOT NULL REFERENCES patients(id)` |
| `doctor_id` | `INTEGER` | `NOT NULL REFERENCES doctors(id)` |
| `appointment_date` | `DATE` | `NOT NULL` |
| `slot_time` | `TIME` | `NOT NULL` (e.g., `10:00:00`, `11:30:00`) |
| `reason` | `TEXT` | `NOT NULL` |
| `status` | `VARCHAR(20)` | `NOT NULL DEFAULT 'CONFIRMED' CHECK (status IN ('CONFIRMED','COMPLETED','CANCELLED','NO_SHOW'))` |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` |

- **Critical Constraints & Indexes:**
  - `uq_doctor_date_slot_active`: `CREATE UNIQUE INDEX uq_doctor_date_slot_active ON appointments (doctor_id, appointment_date, slot_time) WHERE status != 'CANCELLED';` (**Enforces R1 at DB level!**)
  - `uq_patient_date_slot_active`: `CREATE UNIQUE INDEX uq_patient_date_slot_active ON appointments (patient_id, appointment_date, slot_time) WHERE status != 'CANCELLED';` (**Enforces R3 overlap across doctors at DB level!**)
  - `idx_appointments_doctor_date` on `(doctor_id, appointment_date)`
  - `idx_appointments_patient` on `(patient_id, appointment_date DESC)`

---

### 4.5 `prescriptions`
Digital Rx linked 1-to-1 with an appointment.

| Column | Type | Constraints / Notes |
| :--- | :--- | :--- |
| `id` | `SERIAL` | `PRIMARY KEY` |
| `appointment_id` | `INTEGER` | `UNIQUE NOT NULL REFERENCES appointments(id)` (**1 appointment = max 1 Rx; R5**) |
| `doctor_id` | `INTEGER` | `NOT NULL REFERENCES doctors(id)` |
| `patient_id` | `INTEGER` | `NOT NULL REFERENCES patients(id)` |
| `notes` | `TEXT` | Clinical advice / notes |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` |

- **Indexes:** `idx_prescriptions_patient` (`patient_id`), `idx_prescriptions_doctor` (`doctor_id`).

---

### 4.6 `medicines`
Pharmacy medicine master with stock & expiry checks.

| Column | Type | Constraints / Notes |
| :--- | :--- | :--- |
| `id` | `SERIAL` | `PRIMARY KEY` |
| `name` | `VARCHAR(150)` | `NOT NULL` |
| `category` | `VARCHAR(80)` | `NOT NULL` (e.g., `Analgesic`, `Antibiotic`, `Antihistamine`, `Supplement`, `Cardiac`) |
| `description` | `TEXT` | Nullable |
| `price` | `NUMERIC(10,2)` | `NOT NULL CHECK (price >= 0)` |
| `stock` | `INTEGER` | `NOT NULL DEFAULT 0 CHECK (stock >= 0)` (**Enforces R4 at DB level; low-stock alert when `< 10`**) |
| `expiry_date` | `DATE` | `NOT NULL` (**Checked against `CURRENT_DATE` for R8**) |
| `is_active` | `BOOLEAN` | `NOT NULL DEFAULT TRUE` (soft-delete preserves Rx/Order history) |

- **Indexes:** `idx_medicines_name` (`name`), `idx_medicines_category` (`category`).

---

### 4.7 `prescription_items`
Join table linking prescriptions to medicines.

| Column | Type | Constraints / Notes |
| :--- | :--- | :--- |
| `id` | `SERIAL` | `PRIMARY KEY` |
| `prescription_id` | `INTEGER` | `NOT NULL REFERENCES prescriptions(id) ON DELETE CASCADE` |
| `medicine_id` | `INTEGER` | `NOT NULL REFERENCES medicines(id)` |
| `dose` | `VARCHAR(60)` | `NOT NULL` (e.g., `1 tab`, `5 ml`) |
| `frequency` | `VARCHAR(80)` | `NOT NULL` (e.g., `Twice daily`, `Once at night`) |
| `duration` | `VARCHAR(60)` | `NOT NULL` (e.g., `5 days`) |
| `quantity` | `INTEGER` | `NOT NULL DEFAULT 1 CHECK (quantity >= 1)` |

---

### 4.8 `orders` & `order_items` (Pharmacy Orders)

**`orders`**
| Column | Type | Constraints / Notes |
| :--- | :--- | :--- |
| `id` | `SERIAL` | `PRIMARY KEY` |
| `patient_id` | `INTEGER` | `NOT NULL REFERENCES patients(id)` |
| `prescription_id` | `INTEGER` | `NULL REFERENCES prescriptions(id)` (optional link to Rx) |
| `total_amount` | `NUMERIC(10,2)` | `NOT NULL CHECK (total_amount >= 0)` |
| `status` | `VARCHAR(20)` | `NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','DELIVERED','CANCELLED'))` |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` |

**`order_items`**
| Column | Type | Constraints / Notes |
| :--- | :--- | :--- |
| `id` | `SERIAL` | `PRIMARY KEY` |
| `order_id` | `INTEGER` | `NOT NULL REFERENCES orders(id) ON DELETE CASCADE` |
| `medicine_id` | `INTEGER` | `NOT NULL REFERENCES medicines(id)` |
| `qty` | `INTEGER` | `NOT NULL CHECK (qty >= 1)` |
| `price` | `NUMERIC(10,2)` | `NOT NULL CHECK (price >= 0)` (unit price snapshot at order time) |

---

### 4.9 `lab_tests` & `lab_bookings`

**`lab_tests` (Master Catalog)**
| Column | Type | Constraints / Notes |
| :--- | :--- | :--- |
| `id` | `SERIAL` | `PRIMARY KEY` |
| `name` | `VARCHAR(120)` | `NOT NULL UNIQUE` |
| `description` | `TEXT` | Nullable |
| `price` | `NUMERIC(10,2)` | `NOT NULL CHECK (price >= 0)` |
| `turnaround_hours` | `INTEGER` | `NOT NULL CHECK (turnaround_hours >= 1)` |

**`lab_bookings`**
| Column | Type | Constraints / Notes |
| :--- | :--- | :--- |
| `id` | `SERIAL` | `PRIMARY KEY` |
| `patient_id` | `INTEGER` | `NOT NULL REFERENCES patients(id)` |
| `lab_test_id` | `INTEGER` | `NOT NULL REFERENCES lab_tests(id)` |
| `ordered_by_doctor_id` | `INTEGER` | `NULL REFERENCES doctors(id)` (if ordered by doctor from Rx screen) |
| `booking_date` | `DATE` | `NOT NULL` |
| `status` | `VARCHAR(30)` | `NOT NULL DEFAULT 'BOOKED' CHECK (status IN ('BOOKED','SAMPLE_COLLECTED','REPORT_READY'))` |
| `report_url` | `TEXT` | Nullable (downloadable report endpoint/file) |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` |

---

### 4.10 `reviews` (Optional Bonus Table — Included)
| Column | Type | Constraints / Notes |
| :--- | :--- | :--- |
| `id` | `SERIAL` | `PRIMARY KEY` |
| `doctor_id` | `INTEGER` | `NOT NULL REFERENCES doctors(id)` |
| `patient_id` | `INTEGER` | `NOT NULL REFERENCES patients(id)` |
| `appointment_id` | `INTEGER` | `UNIQUE NOT NULL REFERENCES appointments(id)` (only 1 review per completed visit) |
| `rating` | `INTEGER` | `NOT NULL CHECK (rating BETWEEN 1 AND 5)` |
| `comment` | `TEXT` | Nullable |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` |

---

## 5. Minimum Seed Data Specification

`database/seed.sql` must populate realistic records meeting/exceeding every PDF minimum:

| Entity | Minimum Required | Planned Seed |
| :--- | :--- | :--- |
| **Users (all roles)** | 12+ | 13 users: 1 Admin, 6 Doctors, 5 Patients, 1 Pharmacist (including all 4 mandatory demo logins) |
| **Doctors** | 5–6 | 6 doctors: Cardiologist (`Dr. Ananya Rao`), Dermatologist (`Dr. Vikram Khan`), Pediatrician (`Dr. Meera Iyer`), Orthopedic (`Dr. Arjun Nair`), General Physician (`Dr. Kavya Shah`), Neurologist (`Dr. Rohit Das`) |
| **Medicines** | 15+ | 16 medicines across categories; includes normal stock, **low-stock** (`< 10`, e.g., Cetirizine 8 left), **out-of-stock** (`0`, e.g., Azithromycin), and **expired** (`expiry_date < today`) for R8 testing |
| **Appointments** | 10+ (mixed status) | 12+ appointments spanning last 7 days (`COMPLETED`, `CANCELLED`), today (`CONFIRMED`), and tomorrow (`CONFIRMED`) so dashboard charts & queues look realistic |
| **Prescriptions** | 3+ | 4+ prescriptions linked to `COMPLETED` appointments, each with 2–4 `prescription_items` |
| **Pharmacy Orders** | — | 3+ orders (`PENDING` and `DELIVERED`) so revenue & monthly spend KPIs are populated |
| **Lab Tests** | 6+ | 6 tests: CBC, Lipid Profile, HbA1c, LFT, Thyroid Profile, Vitamin D + 3–4 sample `lab_bookings` across `BOOKED`, `SAMPLE_COLLECTED`, `REPORT_READY` |
| **Reviews** | 2–3 per doctor | 2–3 seeded reviews per doctor linked to past completed appointments |

---

## 6. Database-Level Business Rule Enforcement Summary

1. **Double-Booking Prevention (R1 & R3):** Partial unique indexes on `appointments` reject concurrent double-bookings at the PostgreSQL layer even under race conditions, returning SQLSTATE `23505` which Express maps to `409 Conflict`.
2. **Non-Negative Medicine Stock (R4):** Order placement executes inside `BEGIN ... COMMIT` using `SELECT id, name, stock, price, expiry_date, is_active FROM medicines WHERE id = $1 FOR UPDATE`. If `stock < qty`, Express rolls back and returns `400`; DB `CHECK (stock >= 0)` acts as the final safety net.
3. **Referential Integrity & Soft Deletes:** `medicines.is_active` and `doctors.is_available` / `users.is_active` preserve historical prescriptions, appointments, and billing totals instead of breaking foreign keys.
