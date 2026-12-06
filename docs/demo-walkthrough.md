# MediCare demo walkthrough (3–6 minutes)

Use a configured PostgreSQL database with `database/seed.sql` applied. The four role credentials are listed in the root README. Keep patient information fictional during the recording.

## Recording outline

1. **Opening (20–30 seconds):** Introduce MediCare as one workspace for appointments, prescriptions, medicine orders, and lab tracking. Show the role sign-in screen.
2. **Patient journey (60–90 seconds):** Sign in as Priya. Show the live dashboard, search for a clinician, check available dates and slots, book a visit, then review appointments and a prescription. Add an in-stock medicine to the cart and place an order. Book a lab test and show its status.
3. **Doctor journey (45–60 seconds):** Sign in as Dr. Rao. Open the queue, complete a visit, and create a prescription linked to that appointment. Show the patient context and medicine instructions.
4. **Pharmacy journey (35–50 seconds):** Sign in as the pharmacist. Show stock and expiry alerts, inspect pending orders, then fulfil or cancel one and explain that cancellation restores stock.
5. **Admin journey (45–60 seconds):** Sign in as the administrator. Show current KPIs, appointment chart, department breakdown, stock alerts, doctor availability, and CSV export.
6. **Close (15–25 seconds):** Reiterate that the four portals use the same authenticated API and live PostgreSQL data. Mention any deliberately out-of-scope integrations, such as payment or messaging.

## Capture checklist

- Use a browser window wide enough to show the role navigation and primary content.
- Avoid exposing real connection strings, personal data, or password managers.
- Capture one screenshot each of patient dashboard, doctor queue, pharmacy inventory, and admin overview.
- Verify the public demo credentials and links before sharing a recording.
