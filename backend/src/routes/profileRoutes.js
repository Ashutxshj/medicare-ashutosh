const express = require('express');
const { body } = require('express-validator');
const bcrypt = require('bcryptjs');
const pool = require('../config/db');
const authenticate = require('../middleware/authenticate');
const validateRequest = require('../middleware/validateRequest');
const asyncHandler = require('../utils/asyncHandler');
const AppError = require('../utils/AppError');
const { getUserProfile } = require('../services/authService');

const router = express.Router();
router.use(authenticate);

router.put('/', [
  body('name').optional().trim().isLength({ min: 2, max: 120 }).withMessage('Name must be between 2 and 120 characters'),
  body('phone').optional().matches(/^\d{10}$/).withMessage('Phone number must contain exactly 10 digits'),
  body('patient.age').optional({ nullable: true }).isInt({ min: 0, max: 130 }).withMessage('Age must be between 0 and 130'),
  body('patient.gender').optional({ nullable: true }).isIn(['Male', 'Female', 'Other']).withMessage('Gender is invalid'),
  body('doctor.consultation_fee').optional().isFloat({ min: 0 }).withMessage('Consultation fee must be zero or more'),
  body('doctor.experience_years').optional().isInt({ min: 0 }).withMessage('Experience must be zero or more years'),
  body('doctor.timings').optional().isObject().withMessage('Timings must be an object'),
  validateRequest,
], asyncHandler(async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const userFields = [];
    const userValues = [];
    const addUser = (column, value) => { userValues.push(value); userFields.push(`${column} = $${userValues.length}`); };
    if (req.body.name !== undefined) addUser('name', req.body.name.trim());
    if (req.body.phone !== undefined) addUser('phone', req.body.phone);
    if (userFields.length) {
      userValues.push(req.user.id);
      await client.query(`UPDATE users SET ${userFields.join(', ')}, updated_at = NOW() WHERE id = $${userValues.length}`, userValues);
    }

    const profile = req.user.role === 'PATIENT' ? req.body.patient : req.user.role === 'DOCTOR' ? req.body.doctor : null;
    const table = req.user.role === 'PATIENT' ? 'patients' : req.user.role === 'DOCTOR' ? 'doctors' : null;
    const allowed = req.user.role === 'PATIENT'
      ? { age: 'age', gender: 'gender', blood_group: 'blood_group', address: 'address', allergies: 'allergies', emergency_contact: 'emergency_contact' }
      : { specialization: 'specialization', qualifications: 'qualifications', experience_years: 'experience_years', consultation_fee: 'consultation_fee', bio: 'bio', symptom_tags: 'symptom_tags', timings: 'timings' };

    if (profile && typeof profile === 'object' && table) {
      const updates = [];
      const values = [];
      for (const [key, value] of Object.entries(profile)) {
        const column = allowed[key];
        if (!column) continue;
        values.push(key === 'timings' ? JSON.stringify(value) : value);
        updates.push(`${column} = $${values.length}${key === 'timings' ? '::jsonb' : ''}`);
      }
      if (updates.length) {
        values.push(req.user.id);
        const result = await client.query(
          `UPDATE ${table} SET ${updates.join(', ')} WHERE user_id = $${values.length}`,
          values,
        );
        if (!result.rowCount) throw new AppError('Role profile not found', 404);
      }
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
  res.json({ user: await getUserProfile(req.user.id) });
}));

router.put('/password', [
  body('currentPassword').isString().notEmpty().withMessage('Current password is required'),
  body('newPassword').isString().isLength({ min: 6, max: 72 }).withMessage('New password must be between 6 and 72 characters'),
  validateRequest,
], asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  const { rows } = await pool.query('SELECT password_hash FROM users WHERE id = $1 AND is_active = TRUE', [req.user.id]);
  if (!rows[0] || !(await bcrypt.compare(currentPassword, rows[0].password_hash))) {
    throw new AppError('Current password is incorrect', 400);
  }
  const passwordHash = await bcrypt.hash(newPassword, 12);
  await pool.query('UPDATE users SET password_hash = $1, updated_at = NOW() WHERE id = $2', [passwordHash, req.user.id]);
  res.json({ message: 'Password updated successfully' });
}));

module.exports = router;
