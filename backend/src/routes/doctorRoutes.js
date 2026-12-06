const express = require('express');
const pool = require('../config/db');
const asyncHandler = require('../utils/asyncHandler');
const AppError = require('../utils/AppError');
const { buildSlots } = require('../services/slotService');

const router = express.Router();

router.get('/', asyncHandler(async (req, res) => {
  const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, Number.parseInt(req.query.limit, 10) || 12));
  const offset = (page - 1) * limit;
  const q = String(req.query.q || '').trim();
  const specialization = String(req.query.specialization || '').trim();
  const minExp = req.query.minExp === undefined ? null : Number(req.query.minExp);
  const minRating = req.query.minRating === undefined ? null : Number(req.query.minRating);
  const maxFee = req.query.maxFee === undefined ? null : Number(req.query.maxFee);
  if ([minExp, minRating, maxFee].some((value) => value !== null && !Number.isFinite(value))) {
    throw new AppError('Numeric filters must be valid numbers', 400);
  }
  const where = `d.is_available = TRUE
    AND ($1 = '' OR u.name ILIKE '%' || $1 || '%' OR d.specialization ILIKE '%' || $1 || '%' OR COALESCE(d.symptom_tags,'') ILIKE '%' || $1 || '%')
    AND ($2 = '' OR d.specialization ILIKE $2)
    AND ($3::numeric IS NULL OR d.experience_years >= $3)
    AND ($4::numeric IS NULL OR d.rating >= $4)
    AND ($5::numeric IS NULL OR d.consultation_fee <= $5)`;
  const sortMap = {
    rating: 'd.rating DESC, u.name ASC',
    fee_asc: 'd.consultation_fee ASC, u.name ASC',
    experience: 'd.experience_years DESC, u.name ASC',
    name: 'u.name ASC',
  };
  const sort = Object.prototype.hasOwnProperty.call(sortMap, req.query.sort)
    ? sortMap[req.query.sort]
    : sortMap.rating;
  const values = [q, specialization, minExp, minRating, maxFee];
  const [countResult, result] = await Promise.all([
    pool.query(`SELECT COUNT(*)::int AS total FROM doctors d JOIN users u ON u.id=d.user_id WHERE ${where}`, values),
    pool.query(
      `SELECT d.id, u.name, d.specialization, d.qualifications, d.experience_years,
              d.consultation_fee, d.rating, d.bio, d.symptom_tags, d.timings
         FROM doctors d JOIN users u ON u.id=d.user_id WHERE ${where}
        ORDER BY ${sort} LIMIT $6 OFFSET $7`,
      [...values, limit, offset],
    ),
  ]);
  res.json({ data: result.rows, pagination: { page, limit, total: countResult.rows[0].total, pages: Math.ceil(countResult.rows[0].total / limit) } });
}));

router.get('/:id/slots', asyncHandler(async (req, res) => {
  const doctorId = Number(req.params.id);
  const date = String(req.query.date || '');
  if (!Number.isInteger(doctorId) || doctorId < 1) throw new AppError('Invalid doctor id', 400);
  const { rows } = await pool.query('SELECT timings, is_available FROM doctors WHERE id=$1', [doctorId]);
  if (!rows[0] || !rows[0].is_available) throw new AppError('Doctor is unavailable', 404);
  const booked = await pool.query(
    `SELECT slot_time::text AS slot_time FROM appointments
      WHERE doctor_id=$1 AND appointment_date=$2 AND status <> 'CANCELLED'`,
    [doctorId, date],
  );
  res.json({ date, slots: buildSlots(rows[0].timings, date, booked.rows.map((row) => row.slot_time)) });
}));

router.get('/:id', asyncHandler(async (req, res) => {
  const doctorId = Number(req.params.id);
  if (!Number.isInteger(doctorId) || doctorId < 1) throw new AppError('Invalid doctor id', 400);
  const { rows } = await pool.query(
    `SELECT d.id,u.name,d.specialization,d.qualifications,d.experience_years,
            d.consultation_fee,d.rating,d.bio,d.symptom_tags,d.timings,d.is_available
       FROM doctors d JOIN users u ON u.id=d.user_id WHERE d.id=$1 AND d.is_available=TRUE`,
    [doctorId],
  );
  if (!rows[0]) throw new AppError('Doctor not found', 404);
  const [reviews, next] = await Promise.all([
    pool.query(
      `SELECT r.rating,r.comment,r.created_at,u.name AS patient_name
         FROM reviews r JOIN patients p ON p.id=r.patient_id JOIN users u ON u.id=p.user_id
        WHERE r.doctor_id=$1 ORDER BY r.created_at DESC LIMIT 20`, [doctorId]),
    pool.query(
      `SELECT appointment_date,slot_time FROM appointments
        WHERE doctor_id=$1 AND appointment_date >= CURRENT_DATE AND status <> 'CANCELLED'
        ORDER BY appointment_date,slot_time LIMIT 1`, [doctorId]),
  ]);
  res.json({ doctor: rows[0], reviews: reviews.rows, nextAppointment: next.rows[0] || null });
}));

router.post('/:id/reviews', require('../middleware/authenticate'), require('../middleware/authorizeRoles')('PATIENT'), asyncHandler(async (req, res) => {
  const doctorId = Number(req.params.id);
  const rating = Number(req.body.rating);
  const comment = req.body.comment == null ? null : String(req.body.comment).trim();
  if (!Number.isInteger(doctorId) || doctorId < 1 || !Number.isInteger(rating) || rating < 1 || rating > 5) {
    throw new AppError('Doctor and rating (1–5) are required', 400);
  }
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await client.query(
      `INSERT INTO reviews (doctor_id,patient_id,appointment_id,rating,comment)
       SELECT a.doctor_id,a.patient_id,a.id,$3,$4 FROM appointments a
        WHERE a.doctor_id=$1 AND a.status='COMPLETED'
          AND a.patient_id=(SELECT id FROM patients WHERE user_id=$2)
          AND NOT EXISTS (SELECT 1 FROM reviews r WHERE r.appointment_id=a.id)
       ORDER BY a.appointment_date DESC LIMIT 1 RETURNING *`,
      [doctorId, req.user.id, rating, comment],
    );
    if (!result.rowCount) throw new AppError('A completed visit is required to review this doctor', 400);
    await client.query(
      `UPDATE doctors SET rating=(SELECT ROUND(AVG(rating)::numeric,2) FROM reviews WHERE doctor_id=$1) WHERE id=$1`,
      [doctorId],
    );
    await client.query('COMMIT');
    res.status(201).json({ review: result.rows[0] });
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally { client.release(); }
}));

module.exports = router;
