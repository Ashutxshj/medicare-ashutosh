const express = require('express');
const { body } = require('express-validator');
const pool = require('../config/db');
const authenticate = require('../middleware/authenticate');
const authorizeRoles = require('../middleware/authorizeRoles');
const validateRequest = require('../middleware/validateRequest');
const asyncHandler = require('../utils/asyncHandler');
const AppError = require('../utils/AppError');
const { validateDate, buildSlots } = require('../services/slotService');

const router = express.Router();
router.use(authenticate);

async function getPatientId(client, userId) {
  const { rows } = await client.query('SELECT id FROM patients WHERE user_id=$1', [userId]);
  if (!rows[0]) throw new AppError('Patient profile not found', 404);
  return rows[0].id;
}

async function validateAvailability(client, doctorId, date, time, excludeAppointmentId = null) {
  validateDate(date);
  const doctorResult = await client.query('SELECT timings,is_available FROM doctors WHERE id=$1', [doctorId]);
  if (!doctorResult.rows[0] || !doctorResult.rows[0].is_available) throw new AppError('Doctor is unavailable', 404);
  const bookedResult = await client.query(
    `SELECT slot_time::text AS slot_time FROM appointments
      WHERE doctor_id=$1 AND appointment_date=$2 AND status <> 'CANCELLED'
        AND ($3::int IS NULL OR id <> $3)`,
    [doctorId, date, excludeAppointmentId],
  );
  const normalizedTime = String(time).slice(0, 5);
  const scheduled = buildSlots(doctorResult.rows[0].timings, date, []);
  if (!scheduled.includes(normalizedTime)) throw new AppError('Selected slot is outside the doctor schedule', 400);
  if (bookedResult.rows.some((row) => String(row.slot_time).slice(0, 5) === normalizedTime)) {
    throw new AppError('Slot already booked', 409);
  }
}

router.post('/', authorizeRoles('PATIENT'), [
  body('doctor_id').isInt({ min: 1 }).withMessage('A valid doctor is required'),
  body('appointment_date').isISO8601({ strict: true }).withMessage('Date must use YYYY-MM-DD format'),
  body('slot_time').matches(/^([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/).withMessage('A valid slot time is required'),
  body('reason').trim().isLength({ min: 2, max: 2000 }).withMessage('Reason must be between 2 and 2000 characters'),
  validateRequest,
], asyncHandler(async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const patientId = await getPatientId(client, req.user.id);
    await validateAvailability(client, Number(req.body.doctor_id), req.body.appointment_date, req.body.slot_time);
    const { rows } = await client.query(
      `INSERT INTO appointments (patient_id,doctor_id,appointment_date,slot_time,reason)
       VALUES ($1,$2,$3,$4,$5) RETURNING id,patient_id,doctor_id,appointment_date,slot_time,reason,status,created_at`,
      [patientId, Number(req.body.doctor_id), req.body.appointment_date, req.body.slot_time, req.body.reason.trim()],
    );
    await client.query('COMMIT');
    res.status(201).json({ appointment: rows[0] });
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally { client.release(); }
}));

router.get('/my', authorizeRoles('PATIENT'), asyncHandler(async (req, res) => {
  const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, Number.parseInt(req.query.limit, 10) || 12));
  const offset = (page - 1) * limit;
  const status = req.query.status ? String(req.query.status).toUpperCase() : null;
  const timeframe = req.query.timeframe;
  const q = String(req.query.q || '').trim();
  if (status && !['CONFIRMED','COMPLETED','CANCELLED','NO_SHOW'].includes(status)) throw new AppError('Invalid appointment status filter', 400);
  if (timeframe && !['upcoming','past'].includes(timeframe)) throw new AppError('Invalid timeframe filter', 400);
  const patient = await pool.query('SELECT id FROM patients WHERE user_id=$1', [req.user.id]);
  if (!patient.rows[0]) throw new AppError('Patient profile not found', 404);
  const params = [patient.rows[0].id, status, timeframe, q];
  const where = `a.patient_id=$1 AND ($2::text IS NULL OR a.status=$2)
    AND ($3::text IS NULL OR ($3='upcoming' AND a.appointment_date >= CURRENT_DATE AND a.status='CONFIRMED')
      OR ($3='past' AND (a.appointment_date < CURRENT_DATE OR a.status IN ('COMPLETED','NO_SHOW','CANCELLED'))))
    AND ($4='' OR EXISTS (SELECT 1 FROM doctors dx JOIN users ux ON ux.id=dx.user_id
      WHERE dx.id=a.doctor_id AND (ux.name ILIKE '%'||$4||'%' OR dx.specialization ILIKE '%'||$4||'%')))`;
  const [count, result] = await Promise.all([
    pool.query(`SELECT COUNT(*)::int AS total FROM appointments a WHERE ${where}`, params),
    pool.query(
      `SELECT a.*,u.name AS doctor_name,d.specialization,d.consultation_fee
         FROM appointments a JOIN doctors d ON d.id=a.doctor_id JOIN users u ON u.id=d.user_id
        WHERE ${where} ORDER BY a.appointment_date DESC,a.slot_time DESC LIMIT $5 OFFSET $6`,
      [...params,limit,offset]),
  ]);
  res.json({ data: result.rows, pagination: { page, limit, total: count.rows[0].total, pages: Math.ceil(count.rows[0].total / limit) } });
}));

router.get('/doctor/queue', authorizeRoles('DOCTOR','ADMIN'), asyncHandler(async (req, res) => {
  const date = req.query.date || new Date().toISOString().slice(0,10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(new Date(`${date}T00:00:00Z`).getTime())) {
    throw new AppError('Date must use YYYY-MM-DD format', 400);
  }
  const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 50));
  const offset = (page - 1) * limit;
  const doctorFilter = req.user.role === 'DOCTOR' ? 'd.user_id=$2' : '($2::int IS NULL OR d.id=$2)';
  const doctorId = req.user.role === 'DOCTOR'
    ? req.user.id
    : (req.query.doctor_id ? Number(req.query.doctor_id) : null);
  const q = String(req.query.q || '').trim();
  const params = [date, doctorId, q];
  const result = await pool.query(
    `SELECT a.id,a.appointment_date,a.slot_time,a.reason,a.status,
            p.id AS patient_id,pu.name AS patient_name,pu.phone AS patient_phone,p.age,p.gender
       FROM appointments a JOIN doctors d ON d.id=a.doctor_id
       JOIN patients p ON p.id=a.patient_id JOIN users pu ON pu.id=p.user_id
      WHERE a.appointment_date=$1 AND ${doctorFilter} AND a.status <> 'CANCELLED'
        AND ($3='' OR pu.name ILIKE '%'||$3||'%' OR a.reason ILIKE '%'||$3||'%')
      ORDER BY a.slot_time LIMIT $4 OFFSET $5`,
    [...params,limit,offset],
  );
  res.json({ data: result.rows, pagination: { page, limit } });
}));

router.patch('/:id/cancel', authorizeRoles('PATIENT','ADMIN'), asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) throw new AppError('Invalid appointment id', 400);
  const current = await pool.query(
    'SELECT a.status,p.user_id FROM appointments a JOIN patients p ON p.id=a.patient_id WHERE a.id=$1',
    [id],
  );
  if (!current.rows[0]) throw new AppError('Appointment not found', 404);
  if (req.user.role === 'PATIENT' && current.rows[0].user_id !== req.user.id) {
    throw new AppError('You cannot cancel another patient’s appointment', 403);
  }
  if (current.rows[0].status === 'COMPLETED') throw new AppError('Completed appointments cannot be cancelled', 400);
  if (current.rows[0].status === 'CANCELLED') throw new AppError('Appointment is already cancelled', 400);
  const result = await pool.query(
    `UPDATE appointments SET status='CANCELLED' WHERE id=$1 AND status NOT IN ('COMPLETED','CANCELLED') RETURNING *`,
    [id],
  );
  if (!result.rowCount) throw new AppError('Appointment can no longer be cancelled', 400);
  res.json({ appointment: result.rows[0] });
}));

router.patch('/:id/reschedule', authorizeRoles('PATIENT','ADMIN'), [
  body('appointment_date').isISO8601({ strict: true }).withMessage('Date must use YYYY-MM-DD format'),
  body('slot_time').matches(/^([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/).withMessage('A valid slot time is required'),
  validateRequest,
], asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) throw new AppError('Invalid appointment id', 400);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const ownership = await client.query(
      `SELECT a.* FROM appointments a JOIN patients p ON p.id=a.patient_id
        WHERE a.id=$1 AND ($2::text='ADMIN' OR p.user_id=$3) FOR UPDATE`,
      [id,req.user.role,req.user.id],
    );
    const current = ownership.rows[0];
    if (!current) throw new AppError('Appointment not found', 404);
    if (current.status !== 'CONFIRMED') throw new AppError('Only confirmed appointments can be rescheduled', 400);
    await validateAvailability(client,current.doctor_id,req.body.appointment_date,req.body.slot_time,id);
    await client.query("UPDATE appointments SET status='CANCELLED' WHERE id=$1",[id]);
    const { rows } = await client.query(
      `INSERT INTO appointments (patient_id,doctor_id,appointment_date,slot_time,reason)
       VALUES ($1,$2,$3,$4,$5) RETURNING *`,
      [current.patient_id,current.doctor_id,req.body.appointment_date,req.body.slot_time,current.reason],
    );
    await client.query('COMMIT');
    res.json({ appointment: rows[0] });
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally { client.release(); }
}));

router.patch('/:id/status', authorizeRoles('DOCTOR','ADMIN'), [
  body('status').isIn(['COMPLETED','NO_SHOW']).withMessage('Status must be COMPLETED or NO_SHOW'),
  validateRequest,
], asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) throw new AppError('Invalid appointment id', 400);
  const doctorFilter = req.user.role === 'DOCTOR' ? 'AND d.user_id=$3' : '';
  const result = await pool.query(
    `UPDATE appointments a SET status=$2 FROM doctors d
      WHERE a.id=$1 AND d.id=a.doctor_id ${doctorFilter}
        AND a.status='CONFIRMED' RETURNING a.*`,
    req.user.role === 'DOCTOR' ? [id,req.body.status,req.user.id] : [id,req.body.status],
  );
  if (!result.rowCount) throw new AppError('Appointment not found, not assigned to you, or not confirmable', 404);
  res.json({ appointment: result.rows[0] });
}));

module.exports = router;
