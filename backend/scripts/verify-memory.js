const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { PGlite } = require('@electric-sql/pglite');

async function main() {
  const databaseDir = path.resolve(__dirname, '../../database');
  const restore = new PGlite();
  await restore.exec(fs.readFileSync(path.join(databaseDir, 'medicare_dump.sql'), 'utf8'));
  const restoredCounts = await restore.query(`SELECT
    (SELECT COUNT(*) FROM users)::int AS users,
    (SELECT COUNT(*) FROM doctors)::int AS doctors,
    (SELECT COUNT(*) FROM patients)::int AS patients,
    (SELECT COUNT(*) FROM medicines)::int AS medicines,
    (SELECT COUNT(*) FROM appointments)::int AS appointments,
    (SELECT COUNT(*) FROM prescriptions)::int AS prescriptions,
    (SELECT COUNT(*) FROM lab_tests)::int AS lab_tests,
    (SELECT COUNT(*) FROM lab_bookings)::int AS lab_bookings,
    (SELECT COUNT(*) FROM reviews)::int AS reviews`);
  assert.deepEqual(restoredCounts.rows[0], {
    users: 13, doctors: 6, patients: 5, medicines: 16, appointments: 14,
    prescriptions: 4, lab_tests: 6, lab_bookings: 4, reviews: 12,
  }, 'public SQL snapshot restores with all seeded entities');
  await restore.close();

  const database = new PGlite();
  await database.exec(fs.readFileSync(path.join(databaseDir, 'schema.sql'), 'utf8'));
  await database.exec(fs.readFileSync(path.join(databaseDir, 'seed.sql'), 'utf8'));
  await database.exec(fs.readFileSync(path.join(databaseDir, 'seed.sql'), 'utf8'));
  const seedCounts = await database.query(`SELECT
    (SELECT COUNT(*) FROM users)::int AS users,
    (SELECT COUNT(*) FROM doctors)::int AS doctors,
    (SELECT COUNT(*) FROM patients)::int AS patients,
    (SELECT COUNT(*) FROM medicines)::int AS medicines,
    (SELECT COUNT(*) FROM appointments)::int AS appointments,
    (SELECT COUNT(*) FROM prescriptions)::int AS prescriptions,
    (SELECT COUNT(*) FROM prescription_items)::int AS prescription_items,
    (SELECT COUNT(*) FROM orders)::int AS orders,
    (SELECT COUNT(*) FROM order_items)::int AS order_items,
    (SELECT COUNT(*) FROM lab_tests)::int AS lab_tests,
    (SELECT COUNT(*) FROM lab_bookings)::int AS lab_bookings,
    (SELECT COUNT(*) FROM reviews)::int AS reviews`);
  assert.deepEqual(seedCounts.rows[0], {
    users: 13, doctors: 6, patients: 5, medicines: 16, appointments: 14,
    prescriptions: 4, prescription_items: 8, orders: 2, order_items: 2,
    lab_tests: 6, lab_bookings: 4, reviews: 12,
  });
  const existingAppointment = await database.query(
    'SELECT patient_id,doctor_id,appointment_date,slot_time,reason FROM appointments ORDER BY id LIMIT 1',
  );
  const slot = existingAppointment.rows[0];
  await assert.rejects(
    database.query(
      'INSERT INTO appointments(patient_id,doctor_id,appointment_date,slot_time,reason) VALUES($1,$2,$3,$4,$5)',
      [slot.patient_id, slot.doctor_id, slot.appointment_date, slot.slot_time, slot.reason],
    ),
    (error) => error.code === '23505',
  );
  await assert.rejects(database.query('UPDATE medicines SET stock=-1 WHERE id=1'), (error) => error.code === '23514');
  await assert.rejects(
    database.query('INSERT INTO prescriptions(appointment_id,doctor_id,patient_id) SELECT appointment_id,doctor_id,patient_id FROM prescriptions LIMIT 1'),
    (error) => error.code === '23505',
  );

  const pg = require('pg');
  pg.Pool = class MemoryPool {
    query(sql, values) { return database.query(sql, values); }
    on() {}
    connect() {
      return Promise.resolve({
        query: (sql, values) => database.query(sql, values),
        release() {},
      });
    }
    async end() {}
  };

  process.env.DATABASE_URL = 'postgresql://memory/medicare';
  process.env.JWT_SECRET = 'local-memory-verification-secret-at-least-32-characters';
  process.env.JWT_EXPIRES_IN = '1h';
  process.env.FRONTEND_URL = 'http://localhost:5173';
  const app = require('../src/app');
  const server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}/api`;

  async function request(route, { method = 'GET', body, token } = {}) {
    const response = await fetch(`${baseUrl}${route}`, {
      method,
      headers: {
        ...(body ? { 'content-type': 'application/json' } : {}),
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    const contentType = response.headers.get('content-type') || '';
    const data = contentType.includes('application/json') ? await response.json() : await response.text();
    return { response, data };
  }

  async function login(email, password, role) {
    const result = await request('/auth/login', { method: 'POST', body: { email, password, role } });
    assert.equal(result.response.status, 200, `login for ${role}`);
    return result.data.token;
  }

  async function assertPaginatedList(route, token) {
    const result = await request(`${route}${route.includes('?') ? '&' : '?'}page=1&limit=1`, { token });
    assert.equal(result.response.status, 200, `paginated list ${route}`);
    assert.equal(result.data.pagination.limit, 1, `limit applied for ${route}`);
    assert.ok(result.data.data.length <= 1, `page size respected for ${route}`);
  }

  try {
    const patientToken = await login('priya@medicare.in', 'patient123', 'PATIENT');
    const doctorToken = await login('dr.rao@medicare.in', 'doctor123', 'DOCTOR');
    const pharmacistToken = await login('pharma@medicare.in', 'pharma123', 'PHARMACIST');
    const adminToken = await login('admin@medicare.in', 'admin123', 'ADMIN');

    assert.equal((await request('/auth/me', { token: patientToken })).response.status, 200);
    assert.equal((await request('/auth/me')).response.status, 401);
    assert.equal((await request('/admin/overview', { token: patientToken })).response.status, 403);
    assert.equal((await request('/pharmacy/medicines', { token: doctorToken })).response.status, 200, 'medicine catalog is readable for clinical prescribing');

    for (const [route, token] of [
      ['/doctors', undefined], ['/appointments/my', patientToken], ['/appointments/doctor/queue', doctorToken],
      ['/prescriptions/my', patientToken], ['/pharmacy/medicines', patientToken], ['/pharmacy/orders', patientToken],
      ['/labs/tests', patientToken], ['/labs/bookings', patientToken], ['/admin/doctors', adminToken],
      ['/admin/patients', adminToken], ['/admin/appointments', adminToken], ['/admin/prescriptions', adminToken],
    ]) await assertPaginatedList(route, token);

    const doctors = await request('/doctors?q=cArDiO&page=1&limit=1');
    assert.equal(doctors.response.status, 200);
    assert.equal(doctors.data.data[0].specialization, 'Cardiology');
    assert.equal(doctors.data.pagination.page, 1);
    assert.equal(doctors.data.pagination.limit, 1);
    assert.ok(doctors.data.pagination.total >= 1, 'case-insensitive partial doctor search reports total matches');
    const feeBefore = Number(doctors.data.data[0].consultation_fee);
    await database.query('UPDATE doctors SET consultation_fee=$1 WHERE id=$2', [feeBefore + 1, doctors.data.data[0].id]);
    const liveDoctor = await request(`/doctors/${doctors.data.data[0].id}`);
    assert.equal(Number(liveDoctor.data.doctor.consultation_fee), feeBefore + 1, 'API reflects direct database updates');
    await database.query('UPDATE doctors SET consultation_fee=$1 WHERE id=$2', [feeBefore, doctors.data.data[0].id]);

    let date = new Date(Date.now() + 86_400_000);
    while (date.getUTCDay() === 0) date = new Date(date.getTime() + 86_400_000);
    const appointmentDate = date.toISOString().slice(0, 10);
    const slots = await request(`/doctors/1/slots?date=${appointmentDate}`);
    assert.equal(slots.response.status, 200);
    assert.ok(slots.data.slots.length > 0, 'future doctor schedule has bookable slots');
    const pastDate = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
    assert.equal((await request(`/doctors/1/slots?date=${pastDate}`)).response.status, 400);
    assert.equal((await request('/appointments', {
      method: 'POST', token: patientToken,
      body: { doctor_id: 1, appointment_date: pastDate, slot_time: '10:00', reason: 'Past appointment check' },
    })).response.status, 400, 'past appointments are rejected by the booking endpoint');
    let Sunday = new Date(`${appointmentDate}T00:00:00Z`);
    while (Sunday.getUTCDay() !== 0) Sunday = new Date(Sunday.getTime() + 86_400_000);
    const offDate = Sunday.toISOString().slice(0, 10);
    const offSlots = await request(`/doctors/1/slots?date=${offDate}`);
    assert.equal(offSlots.response.status, 200);
    assert.equal(offSlots.data.slots.length, 0);
    assert.equal((await request('/appointments', {
      method: 'POST', token: patientToken,
      body: { doctor_id: 1, appointment_date: offDate, slot_time: '10:00', reason: 'Weekly off day check' },
    })).response.status, 400);

    const preferredSlot = slots.data.slots.includes('10:00') ? '10:00' : slots.data.slots[0];
    let appointment = await request('/appointments', {
      method: 'POST', token: patientToken,
      body: { doctor_id: 1, appointment_date: appointmentDate, slot_time: preferredSlot, reason: 'Memory integration review' },
    });
    assert.equal(appointment.response.status, 201);
    const duplicate = await request('/appointments', {
      method: 'POST', token: patientToken,
      body: { doctor_id: 1, appointment_date: appointmentDate, slot_time: preferredSlot, reason: 'Duplicate slot' },
    });
    assert.equal(duplicate.response.status, 409);
    const otherPatientToken = await login('aarav@medicare.in', 'patient123', 'PATIENT');
    const ownAppointments = await request('/appointments/my?q=cardio&page=1&limit=1', { token: patientToken });
    assert.equal(ownAppointments.response.status, 200);
    assert.ok(ownAppointments.data.data.length <= 1);
    assert.equal(ownAppointments.data.pagination.limit, 1);
    const otherPatientAppointments = await request('/appointments/my', { token: otherPatientToken });
    assert.equal(otherPatientAppointments.response.status, 200);
    assert.ok(!otherPatientAppointments.data.data.some((row) => row.id === appointment.data.appointment.id), 'patients cannot read another patient’s appointment');
    assert.equal((await request(`/appointments/${appointment.data.appointment.id}/cancel`, { method: 'PATCH', token: otherPatientToken })).response.status, 403, 'patients cannot mutate another patient’s appointment');
    assert.equal((await request(`/appointments/${appointment.data.appointment.id}/cancel`, { method: 'PATCH', token: doctorToken })).response.status, 403, 'doctors cannot use patient cancellation routes');
    if (preferredSlot === '10:00') {
      const crossDoctorConflict = await request('/appointments', {
        method: 'POST', token: patientToken,
        body: { doctor_id: 2, appointment_date: appointmentDate, slot_time: '10:00', reason: 'Overlapping visit' },
      });
      assert.equal(crossDoctorConflict.response.status, 409);
    }
    const alternateSlot = slots.data.slots.find((time) => time !== preferredSlot);
    if (alternateSlot) {
      const rescheduled = await request(`/appointments/${appointment.data.appointment.id}/reschedule`, {
        method: 'PATCH', token: patientToken,
        body: { appointment_date: appointmentDate, slot_time: alternateSlot },
      });
      assert.equal(rescheduled.response.status, 200);
      appointment = { ...appointment, data: { ...appointment.data, appointment: rescheduled.data.appointment } };
    }

    const completion = await request(`/appointments/${appointment.data.appointment.id}/status`, {
      method: 'PATCH', token: doctorToken, body: { status: 'COMPLETED' },
    });
    assert.equal(completion.response.status, 200);
    assert.equal((await request(`/appointments/${appointment.data.appointment.id}/cancel`, { method: 'PATCH', token: patientToken })).response.status, 400);
    assert.equal((await request(`/appointments/${appointment.data.appointment.id}/reschedule`, {
      method: 'PATCH', token: patientToken,
      body: { appointment_date: appointmentDate, slot_time: preferredSlot },
    })).response.status, 400, 'completed appointments cannot be rescheduled');
    const wrongDoctorQueue = await request(`/appointments/doctor/queue?date=${appointmentDate}`, { token: await login('dr.khan@medicare.in', 'doctor123', 'DOCTOR') });
    assert.equal(wrongDoctorQueue.response.status, 200);
    assert.ok(!wrongDoctorQueue.data.data.some((row) => row.id === appointment.data.appointment.id), 'doctor queues are scoped to the assigned clinician');
    assert.equal((await request('/prescriptions', {
      method: 'POST', token: await login('dr.khan@medicare.in', 'doctor123', 'DOCTOR'),
      body: { appointment_id: appointment.data.appointment.id, items: [{ medicine_id: 1, dose: '1 tablet', frequency: 'Daily', duration: '5 days' }] },
    })).response.status, 404);
    const prescription = await request('/prescriptions', {
      method: 'POST', token: doctorToken,
      body: {
        appointment_id: appointment.data.appointment.id,
        notes: 'Take as directed.',
        items: [{ medicine_id: 1, dose: '1 tablet', frequency: 'Once daily', duration: '5 days', quantity: 5 }],
      },
    });
    assert.equal(prescription.response.status, 201);
    assert.equal((await request('/prescriptions/my', { token: patientToken })).response.status, 200);
    assert.equal((await request(`/prescriptions/${prescription.data.prescription.id}`, { token: await login('aarav@medicare.in', 'patient123', 'PATIENT') })).response.status, 404);
    assert.equal((await request('/prescriptions', {
      method: 'POST', token: doctorToken,
      body: { appointment_id: appointment.data.appointment.id, items: [{ medicine_id: 1, dose: '1 tablet', frequency: 'Daily', duration: '5 days' }] },
    })).response.status, 409);
    assert.equal((await request('/doctors/2/reviews', {
      method: 'POST', token: patientToken, body: { rating: 5, comment: 'Not my visit' },
    })).response.status, 400);
    assert.equal((await request('/doctors/1/reviews', {
      method: 'POST', token: patientToken, body: { rating: 5, comment: 'Thoughtful follow-up.' },
    })).response.status, 201);

    const medicine = await request('/pharmacy/medicines?q=paracetamol', { token: patientToken });
    const inventoryBefore = medicine.data.data[0].stock;
    const order = await request('/pharmacy/orders', {
      method: 'POST', token: patientToken,
      body: { items: [{ medicine_id: medicine.data.data[0].id, qty: 2 }] },
    });
    assert.equal(order.response.status, 201);
    const otherOrders = await request('/pharmacy/orders', { token: otherPatientToken });
    assert.equal(otherOrders.response.status, 200);
    assert.ok(!otherOrders.data.data.some((row) => row.id === order.data.order.id), 'patients cannot read another patient’s medicine orders');
    const expired = await request('/pharmacy/medicines?q=Expired%20Sample', { token: patientToken });
    const expiredOrder = await request('/pharmacy/orders', {
      method: 'POST', token: patientToken,
      body: { items: [{ medicine_id: expired.data.data[0].id, qty: 1 }] },
    });
    assert.equal(expiredOrder.response.status, 400);
    const medicinePage = await request('/pharmacy/medicines?q=PARA&page=1&limit=1', { token: patientToken });
    assert.equal(medicinePage.response.status, 200);
    assert.equal(medicinePage.data.pagination.limit, 1);
    assert.ok(medicinePage.data.data.length <= 1);
    const lowStock = await request('/pharmacy/medicines?lowStock=true', { token: patientToken });
    const lowStockItem = lowStock.data.data.find((item) => item.stock > 0);
    assert.ok(lowStockItem, 'seed includes medicine below the low-stock threshold');
    assert.equal((await request('/pharmacy/orders', {
      method: 'POST', token: patientToken,
      body: { items: [{ medicine_id: lowStockItem.id, qty: lowStockItem.stock + 1 }] },
    })).response.status, 400);
    const cancelOrder = await request(`/pharmacy/orders/${order.data.order.id}/status`, {
      method: 'PATCH', token: pharmacistToken, body: { status: 'CANCELLED' },
    });
    assert.equal(cancelOrder.response.status, 200);
    const inventoryAfter = await request('/pharmacy/medicines?q=paracetamol', { token: patientToken });
    assert.equal(inventoryAfter.data.data[0].stock, inventoryBefore);
    const newMedicine = await request('/pharmacy/medicines', {
      method: 'POST', token: pharmacistToken,
      body: { name: 'Integration Stock Item', category: 'Other', price: 15, stock: 4, expiry_date: '2035-01-01' },
    });
    assert.equal(newMedicine.response.status, 201);
    assert.equal((await request(`/pharmacy/medicines/${newMedicine.data.medicine.id}`, {
      method: 'PUT', token: pharmacistToken, body: { stock: 6 },
    })).response.status, 200);
    assert.equal((await request(`/pharmacy/medicines/${newMedicine.data.medicine.id}`, {
      method: 'DELETE', token: pharmacistToken,
    })).response.status, 200);

    const tests = await request('/labs/tests', { token: patientToken });
    const filteredTests = await request('/labs/tests?q=bLoOd&page=1&limit=1', { token: patientToken });
    assert.equal(filteredTests.response.status, 200);
    assert.equal(filteredTests.data.data[0].name, 'Complete Blood Count');
    assert.equal(filteredTests.data.pagination.limit, 1);
    const booking = await request('/labs/bookings', {
      method: 'POST', token: patientToken,
      body: { lab_test_id: tests.data.data[0].id },
    });
    assert.equal(booking.response.status, 201);
    assert.equal((await request(`/labs/bookings/${booking.data.booking.id}/status`, {
      method: 'PATCH', token: adminToken, body: { status: 'SAMPLE_COLLECTED' },
    })).response.status, 200);
    assert.equal((await request(`/labs/bookings/${booking.data.booking.id}/status`, {
      method: 'PATCH', token: adminToken,
      body: { status: 'REPORT_READY', report_url: '/reports/demo.html' },
    })).response.status, 200);
    const report = await request(`/labs/bookings/${booking.data.booking.id}/report`, { token: patientToken });
    assert.equal(report.response.status, 200);
    assert.match(String(report.data), /MediCare Lab Report/);
    assert.equal((await request(`/labs/bookings/${booking.data.booking.id}/report`, { token: otherPatientToken })).response.status, 404, 'patients cannot download another patient’s lab report');

    for (const route of ['/admin/overview', '/admin/doctors', '/admin/patients', '/admin/appointments', '/admin/prescriptions', '/admin/export']) {
      assert.equal((await request(route, { token: adminToken })).response.status, 200, route);
    }
    const createdDoctor = await request('/admin/doctors', {
      method: 'POST', token: adminToken,
      body: {
        name: 'Integration Doctor', email: 'integration.doctor@example.com', phone: '9123456790', password: 'temporary-pass-123',
        specialization: 'General Physician', qualifications: 'MBBS', consultation_fee: 400,
        timings: { days: [1, 2, 3, 4, 5, 6], offDays: [0], start: '09:00', end: '15:00', slotMinutes: 30, breaks: [] },
      },
    });
    assert.equal(createdDoctor.response.status, 201);
    assert.equal((await request(`/admin/doctors/${createdDoctor.data.doctor.id}`, {
      method: 'PUT', token: adminToken, body: { consultation_fee: 450, name: 'Integration Clinician' },
    })).response.status, 200);
    const registration = await request('/auth/register', {
      method: 'POST', body: { name: 'Integration Patient', email: 'integration.patient@example.com', password: 'integration-password', phone: '9123456789' },
    });
    assert.equal(registration.response.status, 201);
    assert.equal(registration.data.user.role, 'PATIENT');
    assert.equal((await request('/auth/register', {
      method: 'POST', body: { name: 'Duplicate Email', email: 'priya@medicare.in', password: 'strong-pass-987', phone: '9123456782' },
    })).response.status, 409);
    assert.equal((await request('/auth/register', {
      method: 'POST', body: { name: 'Invalid Phone', email: 'invalid.phone@example.com', password: 'strong-pass-987', phone: '123' },
    })).response.status, 400);
    assert.equal((await request('/profile/password', {
      method: 'PUT', token: registration.data.token,
      body: { currentPassword: 'integration-password', newPassword: 'new-integration-password' },
    })).response.status, 200);
    assert.equal((await request('/auth/login', {
      method: 'POST', body: { email: 'integration.patient@example.com', password: 'new-integration-password', role: 'PATIENT' },
    })).response.status, 200);
    await request('/admin/doctors/1/availability', { method: 'PATCH', token: adminToken, body: { is_available: false } });
    assert.equal((await request('/doctors/1/slots?date=' + appointmentDate)).response.status, 404);
    const deactivatedSearch = await request('/doctors?q=Ananya');
    assert.equal(deactivatedSearch.response.status, 200);
    assert.ok(!deactivatedSearch.data.data.some((doctor) => doctor.id === 1), 'deactivated doctors are excluded from search');
    await request('/admin/doctors/1/availability', { method: 'PATCH', token: adminToken, body: { is_available: true } });

    console.log('Public SQL snapshot restore and Stage 1/2/3/4/5 integration checks passed. Repeatable seed counts:', seedCounts.rows[0]);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await database.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
