-- MediCare public-schema snapshot. Rebuilds the verified Supabase schema and seeded data.
-- Plain SQL, with no owner or ACL statements.

-- MediCare PostgreSQL schema
-- Apply to an empty database. Seed data is maintained separately in seed.sql.

BEGIN;

CREATE TABLE users (
    id SERIAL PRIMARY KEY,
    name VARCHAR(120) NOT NULL,
    email VARCHAR(150) NOT NULL,
    password_hash TEXT NOT NULL,
    phone VARCHAR(20) NOT NULL,
    role VARCHAR(20) NOT NULL CHECK (role IN ('ADMIN', 'DOCTOR', 'PATIENT', 'PHARMACIST')),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT users_email_lowercase CHECK (email = LOWER(email)),
    CONSTRAINT users_email_unique UNIQUE (email)
);

CREATE TABLE doctors (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    specialization VARCHAR(100) NOT NULL,
    qualifications VARCHAR(200) NOT NULL,
    experience_years INTEGER NOT NULL DEFAULT 0 CHECK (experience_years >= 0),
    consultation_fee NUMERIC(10,2) NOT NULL CHECK (consultation_fee >= 0),
    rating NUMERIC(3,2) NOT NULL DEFAULT 4.5 CHECK (rating BETWEEN 0 AND 5),
    bio TEXT,
    symptom_tags TEXT,
    timings JSONB NOT NULL,
    is_available BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE patients (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    age INTEGER CHECK (age BETWEEN 0 AND 130),
    gender VARCHAR(20) CHECK (gender IN ('Male', 'Female', 'Other')),
    blood_group VARCHAR(10),
    address TEXT,
    allergies TEXT,
    emergency_contact VARCHAR(30)
);

CREATE TABLE appointments (
    id SERIAL PRIMARY KEY,
    patient_id INTEGER NOT NULL REFERENCES patients(id),
    doctor_id INTEGER NOT NULL REFERENCES doctors(id),
    appointment_date DATE NOT NULL,
    slot_time TIME NOT NULL,
    reason TEXT NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'CONFIRMED'
        CHECK (status IN ('CONFIRMED', 'COMPLETED', 'CANCELLED', 'NO_SHOW')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE prescriptions (
    id SERIAL PRIMARY KEY,
    appointment_id INTEGER NOT NULL UNIQUE REFERENCES appointments(id),
    doctor_id INTEGER NOT NULL REFERENCES doctors(id),
    patient_id INTEGER NOT NULL REFERENCES patients(id),
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE medicines (
    id SERIAL PRIMARY KEY,
    name VARCHAR(150) NOT NULL,
    category VARCHAR(80) NOT NULL,
    description TEXT,
    price NUMERIC(10,2) NOT NULL CHECK (price >= 0),
    stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
    expiry_date DATE NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE prescription_items (
    id SERIAL PRIMARY KEY,
    prescription_id INTEGER NOT NULL REFERENCES prescriptions(id) ON DELETE CASCADE,
    medicine_id INTEGER NOT NULL REFERENCES medicines(id),
    dose VARCHAR(60) NOT NULL,
    frequency VARCHAR(80) NOT NULL,
    duration VARCHAR(60) NOT NULL,
    quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity >= 1)
);

CREATE TABLE orders (
    id SERIAL PRIMARY KEY,
    patient_id INTEGER NOT NULL REFERENCES patients(id),
    prescription_id INTEGER REFERENCES prescriptions(id),
    total_amount NUMERIC(10,2) NOT NULL CHECK (total_amount >= 0),
    status VARCHAR(20) NOT NULL DEFAULT 'PENDING'
        CHECK (status IN ('PENDING', 'DELIVERED', 'CANCELLED')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE order_items (
    id SERIAL PRIMARY KEY,
    order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    medicine_id INTEGER NOT NULL REFERENCES medicines(id),
    qty INTEGER NOT NULL CHECK (qty >= 1),
    price NUMERIC(10,2) NOT NULL CHECK (price >= 0)
);

CREATE TABLE lab_tests (
    id SERIAL PRIMARY KEY,
    name VARCHAR(120) NOT NULL UNIQUE,
    description TEXT,
    price NUMERIC(10,2) NOT NULL CHECK (price >= 0),
    turnaround_hours INTEGER NOT NULL CHECK (turnaround_hours >= 1)
);

CREATE TABLE lab_bookings (
    id SERIAL PRIMARY KEY,
    patient_id INTEGER NOT NULL REFERENCES patients(id),
    lab_test_id INTEGER NOT NULL REFERENCES lab_tests(id),
    ordered_by_doctor_id INTEGER REFERENCES doctors(id),
    booking_date DATE NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'BOOKED'
        CHECK (status IN ('BOOKED', 'SAMPLE_COLLECTED', 'REPORT_READY')),
    report_url TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT lab_report_ready_has_url CHECK (status <> 'REPORT_READY' OR report_url IS NOT NULL)
);

CREATE TABLE reviews (
    id SERIAL PRIMARY KEY,
    doctor_id INTEGER NOT NULL REFERENCES doctors(id),
    patient_id INTEGER NOT NULL REFERENCES patients(id),
    appointment_id INTEGER NOT NULL UNIQUE REFERENCES appointments(id),
    rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
    comment TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Case-insensitive email uniqueness protects R7 even if data bypasses the API.
CREATE UNIQUE INDEX uq_users_email_ci ON users (LOWER(email));
CREATE INDEX idx_users_role ON users (role);
CREATE INDEX idx_doctors_specialization ON doctors (specialization);
CREATE INDEX idx_doctors_available ON doctors (is_available);

-- Cancelled appointments release the slot; all other statuses retain it.
CREATE UNIQUE INDEX uq_doctor_date_slot_active
    ON appointments (doctor_id, appointment_date, slot_time)
    WHERE status <> 'CANCELLED';
CREATE UNIQUE INDEX uq_patient_date_slot_active
    ON appointments (patient_id, appointment_date, slot_time)
    WHERE status <> 'CANCELLED';
CREATE INDEX idx_appointments_doctor_date ON appointments (doctor_id, appointment_date);
CREATE INDEX idx_appointments_patient_date ON appointments (patient_id, appointment_date DESC);
CREATE INDEX idx_prescriptions_patient ON prescriptions (patient_id);
CREATE INDEX idx_prescriptions_doctor ON prescriptions (doctor_id);
CREATE INDEX idx_medicines_name ON medicines (name);
CREATE INDEX idx_medicines_category ON medicines (category);
CREATE INDEX idx_orders_patient_created ON orders (patient_id, created_at DESC);
CREATE INDEX idx_lab_bookings_patient_date ON lab_bookings (patient_id, booking_date DESC);
CREATE INDEX idx_reviews_doctor ON reviews (doctor_id);

COMMIT;


-- Deterministic MediCare demo data. Run after schema.sql.
-- Demo passwords are bcrypt hashes: admin123, doctor123, patient123, pharma123.
BEGIN;

INSERT INTO users (name, email, password_hash, phone, role) VALUES
('MediCare Admin', 'admin@medicare.in', '$2a$12$l3rWJ4uany6MYEyYt1e7M.GKvuTnTu6KNM2ZXMXgXiZ1vme4Diy9q', '9000000001', 'ADMIN'),
('Dr. Ananya Rao', 'dr.rao@medicare.in', '$2a$12$5A8.WPiNjbU7jkxY7KFbgOMFbG81Obz/Eg8r3bExHh3PnKM5T3wi6', '9000000002', 'DOCTOR'),
('Dr. Vikram Khan', 'dr.khan@medicare.in', '$2a$12$5A8.WPiNjbU7jkxY7KFbgOMFbG81Obz/Eg8r3bExHh3PnKM5T3wi6', '9000000003', 'DOCTOR'),
('Dr. Meera Iyer', 'dr.iyer@medicare.in', '$2a$12$5A8.WPiNjbU7jkxY7KFbgOMFbG81Obz/Eg8r3bExHh3PnKM5T3wi6', '9000000004', 'DOCTOR'),
('Dr. Arjun Nair', 'dr.nair@medicare.in', '$2a$12$5A8.WPiNjbU7jkxY7KFbgOMFbG81Obz/Eg8r3bExHh3PnKM5T3wi6', '9000000005', 'DOCTOR'),
('Dr. Kavya Shah', 'dr.shah@medicare.in', '$2a$12$5A8.WPiNjbU7jkxY7KFbgOMFbG81Obz/Eg8r3bExHh3PnKM5T3wi6', '9000000006', 'DOCTOR'),
('Dr. Rohit Das', 'dr.das@medicare.in', '$2a$12$5A8.WPiNjbU7jkxY7KFbgOMFbG81Obz/Eg8r3bExHh3PnKM5T3wi6', '9000000007', 'DOCTOR'),
('Priya Sharma', 'priya@medicare.in', '$2a$12$jOxeJHBCoJ/og3nK.pk.neVlGva/aDMNv5RN06Amts2W4oGZ.ytEi', '9000000008', 'PATIENT'),
('Aarav Mehta', 'aarav@medicare.in', '$2a$12$jOxeJHBCoJ/og3nK.pk.neVlGva/aDMNv5RN06Amts2W4oGZ.ytEi', '9000000009', 'PATIENT'),
('Sara Khan', 'sara@medicare.in', '$2a$12$jOxeJHBCoJ/og3nK.pk.neVlGva/aDMNv5RN06Amts2W4oGZ.ytEi', '9000000010', 'PATIENT'),
('Dev Patel', 'dev@medicare.in', '$2a$12$jOxeJHBCoJ/og3nK.pk.neVlGva/aDMNv5RN06Amts2W4oGZ.ytEi', '9000000011', 'PATIENT'),
('Nisha Reddy', 'nisha@medicare.in', '$2a$12$jOxeJHBCoJ/og3nK.pk.neVlGva/aDMNv5RN06Amts2W4oGZ.ytEi', '9000000012', 'PATIENT'),
('MediCare Pharmacy', 'pharma@medicare.in', '$2a$12$h.SWUz1J.Sx35seCbMyeWepkMfIgRoMLy59fWRgNJiJA5abtH/03G', '9000000013', 'PHARMACIST')
ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name, password_hash = EXCLUDED.password_hash,
    phone = EXCLUDED.phone, role = EXCLUDED.role, is_active = TRUE;

INSERT INTO doctors (user_id, specialization, qualifications, experience_years, consultation_fee, rating, bio, symptom_tags, timings)
SELECT u.id, d.specialization, d.qualifications, d.experience_years, d.fee, d.rating, d.bio, d.tags, d.timings::jsonb
FROM (VALUES
 ('dr.rao@medicare.in','Cardiology','MBBS, MD (Cardiology)',14,800,4.9,'Heart health and preventive cardiology.','chest pain, hypertension, palpitations','{"days":[1,2,3,4,5,6],"offDays":[0],"start":"09:00","end":"15:00","slotMinutes":30,"breaks":["12:00","12:30"]}'),
 ('dr.khan@medicare.in','Dermatology','MBBS, MD (Dermatology)',11,650,4.8,'Medical and pediatric dermatology.','rash, acne, allergy, skin','{"days":[1,2,3,4,5,6],"offDays":[0],"start":"10:00","end":"16:00","slotMinutes":30,"breaks":["13:00","13:30"]}'),
 ('dr.iyer@medicare.in','Pediatrics','MBBS, DCH, MD (Pediatrics)',12,600,4.9,'Comprehensive care for children and families.','fever, child, cough, vaccination','{"days":[1,2,3,4,5,6],"offDays":[0],"start":"09:00","end":"15:00","slotMinutes":30,"breaks":["12:00","12:30"]}'),
 ('dr.nair@medicare.in','Orthopedics','MBBS, MS (Orthopedics)',16,750,4.7,'Joint, sports injury, and mobility care.','joint pain, back pain, fracture, injury','{"days":[1,2,3,4,5,6],"offDays":[0],"start":"11:00","end":"17:00","slotMinutes":30,"breaks":["14:00","14:30"]}'),
 ('dr.shah@medicare.in','General Physician','MBBS, MD (Medicine)',9,500,4.8,'Primary care for everyday health concerns.','fever, cold, cough, diabetes','{"days":[1,2,3,4,5,6],"offDays":[0],"start":"08:00","end":"14:00","slotMinutes":30,"breaks":["11:00","11:30"]}'),
 ('dr.das@medicare.in','Neurology','MBBS, DM (Neurology)',13,900,4.9,'Neurological evaluation and ongoing care.','headache, migraine, dizziness, seizure','{"days":[1,2,3,4,5,6],"offDays":[0],"start":"10:00","end":"16:00","slotMinutes":30,"breaks":["13:00","13:30"]}')
) AS d(email,specialization,qualifications,experience_years,fee,rating,bio,tags,timings)
JOIN users u ON u.email = d.email
ON CONFLICT (user_id) DO UPDATE SET specialization=EXCLUDED.specialization,
 qualifications=EXCLUDED.qualifications, experience_years=EXCLUDED.experience_years,
 consultation_fee=EXCLUDED.consultation_fee, rating=EXCLUDED.rating, bio=EXCLUDED.bio,
 symptom_tags=EXCLUDED.symptom_tags, timings=EXCLUDED.timings, is_available=TRUE;

INSERT INTO patients (user_id, age, gender, blood_group, address, allergies, emergency_contact)
SELECT u.id, p.age, p.gender, p.blood_group, p.address, p.allergies, p.emergency_contact
FROM (VALUES
 ('priya@medicare.in',29,'Female','O+','Bengaluru','Penicillin','9000000101'),
 ('aarav@medicare.in',42,'Male','B+','Bengaluru',NULL,'9000000102'),
 ('sara@medicare.in',35,'Female','A+','Mysuru','Dust','9000000103'),
 ('dev@medicare.in',51,'Male','AB+','Bengaluru',NULL,'9000000104'),
 ('nisha@medicare.in',24,'Female','O-','Tumakuru',NULL,'9000000105')
) AS p(email,age,gender,blood_group,address,allergies,emergency_contact)
JOIN users u ON u.email = p.email
ON CONFLICT (user_id) DO UPDATE SET age=EXCLUDED.age, gender=EXCLUDED.gender,
 blood_group=EXCLUDED.blood_group, address=EXCLUDED.address,
 allergies=EXCLUDED.allergies, emergency_contact=EXCLUDED.emergency_contact;

INSERT INTO medicines (name,category,description,price,stock,expiry_date)
SELECT v.* FROM (VALUES
('Paracetamol 500 mg','Analgesic','For fever and mild pain.',25,120,CURRENT_DATE + 500),
('Cetirizine 10 mg','Antihistamine','For allergy symptoms.',32,8,CURRENT_DATE + 380),
('Azithromycin 500 mg','Antibiotic','Prescription medicine.',95,0,CURRENT_DATE + 300),
('Amoxicillin 500 mg','Antibiotic','Prescription medicine.',72,45,CURRENT_DATE + 320),
('Omeprazole 20 mg','Gastrointestinal','For acid reflux.',48,38,CURRENT_DATE + 420),
('Vitamin D3 cholecalciferol','Supplement','Vitamin D supplement.',110,24,CURRENT_DATE + 600),
('Amlodipine 5 mg','Cardiac','For blood pressure.',55,52,CURRENT_DATE + 450),
('Metformin 500 mg','Diabetes','For blood glucose management.',42,60,CURRENT_DATE + 480),
('Ibuprofen 400 mg','Analgesic','For pain and inflammation.',38,31,CURRENT_DATE + 350),
('ORS Sachet','Electrolyte','Oral rehydration salts.',22,75,CURRENT_DATE + 700),
('Pantoprazole 40 mg','Gastrointestinal','For acid-related conditions.',62,18,CURRENT_DATE + 440),
('Salbutamol Inhaler','Respiratory','For clinician-directed respiratory care.',145,12,CURRENT_DATE + 390),
('Calcium + Vitamin D','Supplement','Bone health supplement.',125,27,CURRENT_DATE + 650),
('Montelukast 10 mg','Respiratory','Prescription medicine.',68,19,CURRENT_DATE + 330),
('Cough Syrup 100 ml','Respiratory','Sugar-free formulation.',88,16,CURRENT_DATE + 280),
('Expired Sample Medicine','Other','Seeded only to demonstrate expiry alerts.',15,5,CURRENT_DATE - 1)
) AS v(name,category,description,price,stock,expiry_date)
WHERE NOT EXISTS (SELECT 1 FROM medicines m WHERE m.name=v.name);

INSERT INTO lab_tests (name,description,price,turnaround_hours) VALUES
('Complete Blood Count','Blood cell counts and indices.',450,12),
('Lipid Profile','Cholesterol and triglyceride panel.',700,24),
('HbA1c','Average blood glucose over approximately three months.',550,24),
('Liver Function Test','Common liver enzymes and proteins.',800,24),
('Thyroid Profile','TSH, T3, and T4.',650,24),
('Vitamin D','25-hydroxy vitamin D level.',900,36)
ON CONFLICT (name) DO UPDATE SET description=EXCLUDED.description, price=EXCLUDED.price, turnaround_hours=EXCLUDED.turnaround_hours;

INSERT INTO appointments (patient_id,doctor_id,appointment_date,slot_time,reason,status)
SELECT p.id,d.id,CURRENT_DATE - a.days_ago, a.slot_time::time, a.reason, 'COMPLETED'
FROM (VALUES
 ('priya@medicare.in','dr.rao@medicare.in',6,'09:00','Routine cardiac follow-up'),
 ('aarav@medicare.in','dr.rao@medicare.in',4,'09:30','Blood pressure review'),
 ('sara@medicare.in','dr.khan@medicare.in',6,'10:00','Skin irritation follow-up'),
 ('nisha@medicare.in','dr.khan@medicare.in',3,'10:30','Acne consultation'),
 ('priya@medicare.in','dr.iyer@medicare.in',5,'09:00','Family consultation'),
 ('dev@medicare.in','dr.iyer@medicare.in',2,'09:30','Seasonal fever review'),
 ('aarav@medicare.in','dr.nair@medicare.in',6,'11:00','Knee pain assessment'),
 ('dev@medicare.in','dr.nair@medicare.in',3,'11:30','Mobility follow-up'),
 ('sara@medicare.in','dr.shah@medicare.in',5,'08:00','General health check'),
 ('nisha@medicare.in','dr.shah@medicare.in',2,'08:30','Cold and cough'),
 ('priya@medicare.in','dr.das@medicare.in',4,'10:00','Recurring headache review'),
 ('aarav@medicare.in','dr.das@medicare.in',1,'10:30','Neurology follow-up')
) AS a(patient_email,doctor_email,days_ago,slot_time,reason)
JOIN users pu ON pu.email=a.patient_email JOIN patients p ON p.user_id=pu.id
JOIN users du ON du.email=a.doctor_email JOIN doctors d ON d.user_id=du.id
WHERE NOT EXISTS (
 SELECT 1 FROM appointments existing WHERE existing.patient_id=p.id AND existing.doctor_id=d.id
 AND existing.appointment_date=CURRENT_DATE-a.days_ago AND existing.slot_time=a.slot_time::time
);

INSERT INTO appointments (patient_id,doctor_id,appointment_date,slot_time,reason,status)
SELECT p.id,d.id,CURRENT_DATE + upcoming.days_ahead,upcoming.slot_time::time,upcoming.reason,'CONFIRMED'
FROM (VALUES ('priya@medicare.in','dr.rao@medicare.in',0,'14:00','Cardiology consultation'),
             ('aarav@medicare.in','dr.shah@medicare.in',1,'09:00','Annual health check')) AS upcoming(patient_email,doctor_email,days_ahead,slot_time,reason)
JOIN users pu ON pu.email=upcoming.patient_email JOIN patients p ON p.user_id=pu.id
JOIN users du ON du.email=upcoming.doctor_email JOIN doctors d ON d.user_id=du.id
WHERE NOT EXISTS (
 SELECT 1 FROM appointments existing WHERE existing.doctor_id=d.id
 AND existing.appointment_date=CURRENT_DATE+upcoming.days_ahead AND existing.slot_time=upcoming.slot_time::time
);

INSERT INTO prescriptions (appointment_id,doctor_id,patient_id,notes)
SELECT chosen.id,chosen.doctor_id,chosen.patient_id,'Take medicines as directed. Follow up if symptoms persist.'
FROM (
 SELECT a.id,a.doctor_id,a.patient_id FROM appointments a
 WHERE a.status='COMPLETED' ORDER BY a.appointment_date DESC,a.id LIMIT 4
) chosen
WHERE NOT EXISTS (SELECT 1 FROM prescriptions rx WHERE rx.appointment_id=chosen.id);

INSERT INTO prescription_items (prescription_id,medicine_id,dose,frequency,duration,quantity)
SELECT rx.id,m.id,'1 tablet','Once daily','5 days',5
FROM prescriptions rx
JOIN medicines m ON m.name IN ('Paracetamol 500 mg','Cetirizine 10 mg')
WHERE NOT EXISTS (SELECT 1 FROM prescription_items pi WHERE pi.prescription_id=rx.id);

INSERT INTO orders (patient_id,prescription_id,total_amount,status,created_at)
SELECT p.id,rx.id,64,'PENDING',NOW()-INTERVAL '2 hours'
FROM users u JOIN patients p ON p.user_id=u.id
LEFT JOIN LATERAL (SELECT id FROM prescriptions WHERE patient_id=p.id ORDER BY created_at LIMIT 1) rx ON TRUE
WHERE u.email='priya@medicare.in'
AND NOT EXISTS (SELECT 1 FROM orders o WHERE o.patient_id=p.id AND o.status='PENDING');

INSERT INTO orders (patient_id,total_amount,status,created_at)
SELECT p.id,25,'DELIVERED',NOW()-INTERVAL '3 days'
FROM users u JOIN patients p ON p.user_id=u.id
WHERE u.email='aarav@medicare.in'
AND NOT EXISTS (SELECT 1 FROM orders o WHERE o.patient_id=p.id AND o.status='DELIVERED');

INSERT INTO order_items (order_id,medicine_id,qty,price)
SELECT o.id,m.id,1,m.price FROM orders o JOIN patients p ON p.id=o.patient_id
JOIN users u ON u.id=p.user_id JOIN medicines m ON m.name='Paracetamol 500 mg'
WHERE o.status IN ('PENDING','DELIVERED')
AND NOT EXISTS (SELECT 1 FROM order_items oi WHERE oi.order_id=o.id);

INSERT INTO lab_bookings (patient_id,lab_test_id,ordered_by_doctor_id,booking_date,status,report_url)
SELECT p.id,t.id,d.id,CURRENT_DATE + b.days_ahead,b.status,
       CASE WHEN b.status='REPORT_READY' THEN '/api/labs/bookings/demo-report' ELSE NULL END
FROM (VALUES ('priya@medicare.in','Complete Blood Count','dr.rao@medicare.in',0,'BOOKED'),
             ('aarav@medicare.in','Lipid Profile','dr.shah@medicare.in',-1,'SAMPLE_COLLECTED'),
             ('sara@medicare.in','HbA1c','dr.iyer@medicare.in',-2,'REPORT_READY'),
             ('dev@medicare.in','Thyroid Profile','dr.shah@medicare.in',1,'BOOKED')) AS b(patient_email,test_name,doctor_email,days_ahead,status)
JOIN users pu ON pu.email=b.patient_email JOIN patients p ON p.user_id=pu.id
JOIN lab_tests t ON t.name=b.test_name
JOIN users du ON du.email=b.doctor_email JOIN doctors d ON d.user_id=du.id
WHERE NOT EXISTS (SELECT 1 FROM lab_bookings lb WHERE lb.patient_id=p.id AND lb.lab_test_id=t.id AND lb.booking_date=CURRENT_DATE+b.days_ahead);

INSERT INTO reviews (doctor_id,patient_id,appointment_id,rating,comment)
SELECT ranked.doctor_id,ranked.patient_id,ranked.id,
       CASE WHEN ranked.rank_for_doctor=1 THEN 5 ELSE 4 END,
       CASE WHEN ranked.rank_for_doctor=1 THEN 'Clear explanation and attentive care.' ELSE 'Helpful and professional consultation.' END
FROM (
 SELECT a.id,a.doctor_id,a.patient_id,
        ROW_NUMBER() OVER (PARTITION BY a.doctor_id ORDER BY a.appointment_date,a.id) AS rank_for_doctor
 FROM appointments a WHERE a.status='COMPLETED'
) ranked
WHERE ranked.rank_for_doctor<=2
AND NOT EXISTS (SELECT 1 FROM reviews r WHERE r.appointment_id=ranked.id);

COMMIT;
