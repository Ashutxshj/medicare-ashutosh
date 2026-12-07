# Live verification and demo walkthrough

This guide is for the deployed MediCare app. The demo logins are shared seeded accounts connected to the live database. Read-only checks are safe to repeat. Creating bookings, prescriptions, lab orders, medicine orders, or changing statuses writes persistent records. For write-flow verification or a recorded demo that includes those actions, use a disposable demo database or be prepared to leave the changes in the live demo data.

## Live links

- **Frontend:** [https://medicare-ashutosh.vercel.app/login](https://medicare-ashutosh.vercel.app/login)
- **Backend API base URL:** `https://medicare-ashutosh.onrender.com/api`
- **Backend health:** [https://medicare-ashutosh.onrender.com/api/health](https://medicare-ashutosh.onrender.com/api/health)

If the Render service has been renamed, replace the `onrender.com` hostname above with the service's current URL from the Render dashboard.

## Before you start

1. Open the backend health link. **Expected:** JSON containing `"status":"ok"`. If the first request is slow, wait for Render to wake and refresh once.
2. Open the frontend link directly at `/login`, then refresh the page. **Expected:** the MediCare sign-in screen both times; no Vercel 404. This confirms the SPA route rewrite is deployed.
3. Use a desktop browser around 1365 px wide. Keep browser zoom at 100% and close unrelated tabs or personal notifications before recording.
4. Use the demo credentials in the root README. Choose the matching role in the **I am a** selector. Sign out with the icon at the bottom of the left sidebar before switching roles.
5. In DevTools → Network, optionally confirm the login request goes to `medicare-ashutosh.onrender.com` and returns a successful response. The UI should then load that role's dashboard and data.
6. Never show passwords, database URLs, access tokens, or non-demo personal data in a recording. Do not change the shared demo passwords.

## Read-only verification checklist

Run this first. Do not press buttons that create, cancel, fulfil, deactivate, or edit records during this pass.

| Step | What to do | Expected result |
| --- | --- | --- |
| Frontend route | Open `/login` directly, refresh, and open `/register`. | Login and registration screens load without a Vercel 404. Registration form is available for a patient account. |
| API health | Open `/api/health` on the Render host. | HTTP 200 and `{"status":"ok"}`. |
| Admin | Sign in as `admin@medicare.in` / `admin123`. | Admin overview loads live KPI cards, appointment chart, department chart, latest appointments, and stock alerts. |
| Admin lists/export | Open **Doctors**, **Patients**, **Appointments**, **Prescriptions**, **Inventory**, **Orders**, and **Lab bookings**. Use **Export report** from the overview. | Each list loads without an API/CORS error; CSV downloads. Do not use edit, toggle, or status controls in this read-only pass. |
| Doctor | Sign out; sign in as `dr.rao@medicare.in` / `doctor123`. Open **Today’s queue** and **Order a lab test**. | Queue loads or shows its intentional empty state. The lab form loads visits and available tests. Do not complete/no-show visits or submit a lab order in this pass. |
| Patient | Sign out; sign in as `priya@medicare.in` / `patient123`. | Patient overview loads live KPIs, appointment information, and recent visits. |
| Patient care pages | Open **Find doctors**, search `cardiology`, view Dr. Rao’s profile/reviews, then open **Appointments**, **Prescriptions**, **Pharmacy**, **Medicine orders**, and **Lab tests**. | Doctor results/profile, visit history, prescription details, medicine catalog/stock badges, order history, and lab catalog/progress load. Do not book or place orders in this pass. |
| Pharmacist | Sign out; sign in as `pharma@medicare.in` / `pharma123`. Open **Inventory** and **Orders**. | Inventory shows stock and expiry indicators; order list loads (or shows its empty state). Do not edit stock or fulfil/cancel orders in this pass. |
| Logout/role access | Sign out. Try opening `https://medicare-ashutosh.vercel.app/app` in the signed-out browser. | The app redirects to `/login`. After signing in, navigation only shows the current role's workspace. |

### Optional write-flow verification

Do these only when the live database is intended for testing. The rows remain in the database after the check; cancellations change status but do not erase the audit record.

1. **Appointment:** sign in as Priya → **Find doctors** → search and choose a doctor → **Book now** → select a future date and one of the slots returned by the app → enter a fictional reason → **Confirm appointment**. **Expected:** a confirmation screen with an `MC-` ID and a new row under **Appointments**. If desired, cancel that new confirmed appointment from the appointments list; **expected:** its status changes to `CANCELLED`.
2. **Medicine order and stock restoration:** as Priya, open **Pharmacy**, add one unit of an in-stock, unexpired medicine such as Paracetamol, then choose **Place order**. **Expected:** success notification and a `PENDING` row under **Medicine orders**. Sign in as the pharmacist, find that new order, and choose **Cancel**. **Expected:** order status becomes `CANCELLED` and the medicine quantity is restored. Do not use an expired or out-of-stock item.
3. **Lab tracking:** as Priya, open **Lab tests**, book one test, and confirm it appears with status `BOOKED`. As Admin, open **Lab bookings** and advance that test once to `SAMPLE_COLLECTED`, then again to `REPORT_READY`. **Expected:** the progress state updates at each step and the patient can download the printable report summary. This is a demo summary, not a clinical lab result.
4. **Prescription:** use an appointment visible in Dr. Rao’s queue in a disposable/demo database. Open **Write Rx**, add a medicine and fictional dose/frequency/duration, and save. **Expected:** the prescription is saved against that visit and appears in the patient’s **Prescriptions** page. This write is permanent; avoid doing it on shared data unless you intend to keep it.

### Edge-case verification for the video

Use Postman for these two checks because the UI prevents selecting an already-booked slot and disables ordering unavailable stock. This makes the API's rejection visible. Set `apiUrl` to `https://medicare-ashutosh.onrender.com/api`; send the **Login** request from `docs/postman_collection.json` as Priya first so its test script saves the patient token. Keep the Authorization header/token hidden while recording.

1. **Double booking:** GET `/doctors` and choose an available doctor's `id`. GET `/doctors/{id}/slots?date={future-weekday}` for a weekday at least one day ahead, then choose one returned slot. Send authenticated `POST /appointments` with that `doctor_id`, date, slot, and a fictional reason. **Expected first response:** HTTP `201` and an appointment object. Send the *identical request body again*. **Expected second response:** HTTP `409` with `"message":"Slot already booked"`. To clean up the test, send authenticated `PATCH /appointments/{created-id}/cancel`; expect HTTP `200` and status `CANCELLED`. Do not use a date or slot that is not returned by the live slots endpoint.
2. **Out of stock:** while still using Priya's token, GET `/pharmacy/medicines?q=Azithromycin`. Confirm a returned medicine has `stock: 0`, and copy its actual `id`. Send authenticated `POST /pharmacy/orders` with body `{"items":[{"medicine_id":<zero-stock-id>,"qty":1}]}`. **Expected:** HTTP `400` and a message that only `0` units are available. The transaction rolls back, so no order is created and stock remains zero.

If the live catalog no longer contains an item with zero stock, show this edge case against a disposable seeded database instead of changing live inventory just for the video.

## Troubleshooting quick checks

- **Vercel shows 404 at `/login`:** confirm `frontend/vercel.json` is included in the deployment and redeploy the latest `master` commit.
- **Login says database connection/authentication failed:** inspect Render logs and confirm `DATABASE_URL` is the full Supabase **Session pooler** URL, with the pooler username and current database password; keep `DB_SSL=true`. Never put this URL in the frontend or commit it.
- **Browser reports a CORS error:** set Render `FRONTEND_URL` to exactly `https://medicare-ashutosh.vercel.app`, save, and redeploy the backend.
- **A screen is empty:** first confirm the correct role is selected, then check whether that account has records in that feature. Empty states can be valid; API/CORS errors are not.

## Video recording setup

- Aim for **about 4 minutes**. Record at 1080p if available; use a desktop viewport that shows the sidebar and page content.
- Start at the login page and sign in/out between roles. Do a quick login rehearsal before recording so the Render cold start does not interrupt narration.
- Keep the narration below as the voice-over script. The bracketed text is an action cue, not spoken narration.
- Use read-only views for the recording unless you are using a disposable demo database. Avoid submitting forms or changing seeded appointment/order statuses just for a take.
- If you want to demonstrate a mutation, use the optional write-flow verification above and expect the change to remain in the live database.

## Full video script (~4:05)

### 0:00–0:20 — Opening

**On screen:** Open the MediCare login page. Briefly show the brand and role selector.

**Say:** “MediCare is a role-based hospital and pharmacy management app. Patients can find doctors, review prescriptions, order medicines, and follow lab bookings. Doctors, pharmacists, and administrators each get a workspace for their part of the care process.”

### 0:20–1:10 — Patient journey

**On screen:** Sign in as Priya. Show the overview cards, then Find doctors; search `cardiology`; open Dr. Rao’s profile and reviews. Open Appointments, Prescriptions, Pharmacy, and Lab tests. Show a medicine stock badge and a lab progress row.

**Say:** “I’m signed in as Priya, a patient. The overview summarizes upcoming care and recent activity from the database. In Find doctors, I can search by specialty or symptom, compare clinicians, and review a profile. The appointment page keeps confirmed visits and care history together. Prescriptions show medicine instructions and can be printed. The pharmacy labels stock availability, while lab bookings show each test’s progress. Booking and ordering are connected to the live API; I’m keeping this walkthrough read-only so the shared demo records stay intact.”

### 1:10–1:50 — Doctor workspace

**On screen:** Sign out; sign in as Dr. Rao. Open Today’s queue. Point to the appointment status and the Complete, No show, and Write Rx actions. Open the lab-order page without submitting.

**Say:** “The doctor workspace centers on today’s queue. The doctor can review each visit, record a completion or no-show, and write a prescription linked to the selected appointment. The lab-order screen links a test to a visit. Those actions are saved by the API with doctor and patient ownership checks.”

### 1:50–2:20 — Pharmacist workspace

**On screen:** Sign out; sign in as the pharmacist. Open Inventory, show low-stock/expiry indicators, then open Orders and show a pending order if one is present.

**Say:** “The pharmacist sees the medicine catalog with stock and expiry indicators, plus patient orders awaiting fulfilment. Inventory updates and order status changes are handled by the backend. Cancelling a pending order restores its reserved stock. I’m showing the workflow without changing the shared demo data.”

### 2:20–3:10 — Administrator workspace

**On screen:** Sign out; sign in as Admin. Show the overview KPIs, seven-day appointment chart, department chart, latest appointments, and low-stock alerts. Open Doctors and Patients briefly; return and click Export report if you want the download visible.

**Say:** “The administrator has a live overview of care activity, appointments, departments, and stock alerts. The management pages provide role-appropriate tools for doctor and patient records, appointments, prescriptions, pharmacy, and lab bookings. The CSV export provides a portable appointment report. These screens use the same API and database as the other roles.”

### 3:10–3:35 — Edge cases

**On screen:** In Postman, show the identical appointment request returning `201` and then `409`. Show the cleanup cancellation response. Then show the order request for the zero-stock medicine returning `400`. Keep bearer tokens out of view.

**Say:** “I’m also checking two important failure paths at the API. The first booking succeeds, but sending the same doctor, date, and slot again is rejected with a conflict response. An order for a medicine with zero stock is rejected as well. The failed order does not reduce stock or create an order.”

### 3:35–4:05 — Security and close

**On screen:** Sign out and show the login screen again. Optionally show the backend health link in a separate tab, without exposing environment settings or tokens.

**Say:** “MediCare uses authenticated API requests and server-side role checks so each account sees its own permitted workspace. The deployment runs the React frontend on Vercel, the Express API on Render, and PostgreSQL on Supabase. Payments, messaging reminders, video consultations, and real clinical lab-result files are outside this demo. This is MediCare: one connected workspace for appointments, prescriptions, pharmacy, and lab tracking.”

## Final recording check

- [ ] `/login` loads directly and the health endpoint returns `{"status":"ok"}`.
- [ ] Each of the four seeded roles can sign in and reaches the correct workspace.
- [ ] Patient search, prescription, pharmacy, and lab pages load.
- [ ] Doctor queue, pharmacist inventory/orders, and admin overview load.
- [ ] No password, database URL, JWT, browser autofill, or non-demo information is visible.
- [ ] Any data-changing demo action was performed only on a database where the resulting records are acceptable.
