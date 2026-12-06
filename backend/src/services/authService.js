const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const pool = require('../config/db');
const AppError = require('../utils/AppError');

function signToken(user) {
  return jwt.sign(
    { id: user.id, email: user.email, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '1d' },
  );
}

async function getUserProfile(userId) {
  const { rows } = await pool.query(
    `SELECT u.id, u.name, u.email, u.phone, u.role, u.is_active,
            u.created_at, u.updated_at,
            p.id AS patient_id, p.age, p.gender, p.blood_group, p.address,
            p.allergies, p.emergency_contact,
            d.id AS doctor_id, d.specialization, d.qualifications,
            d.experience_years, d.consultation_fee, d.rating, d.bio,
            d.symptom_tags, d.timings, d.is_available
       FROM users u
       LEFT JOIN patients p ON p.user_id = u.id
       LEFT JOIN doctors d ON d.user_id = u.id
      WHERE u.id = $1`,
    [userId],
  );
  if (!rows[0]) throw new AppError('User not found', 404);
  const row = rows[0];
  const user = {
    id: row.id, name: row.name, email: row.email, phone: row.phone,
    role: row.role, isActive: row.is_active, createdAt: row.created_at, updatedAt: row.updated_at,
  };
  if (row.patient_id) {
    user.patient = {
      id: row.patient_id, age: row.age, gender: row.gender, bloodGroup: row.blood_group,
      address: row.address, allergies: row.allergies, emergencyContact: row.emergency_contact,
    };
  }
  if (row.doctor_id) {
    user.doctor = {
      id: row.doctor_id, specialization: row.specialization, qualifications: row.qualifications,
      experienceYears: row.experience_years, consultationFee: row.consultation_fee,
      rating: row.rating, bio: row.bio, symptomTags: row.symptom_tags,
      timings: row.timings, isAvailable: row.is_available,
    };
  }
  return user;
}

async function register(input) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const email = input.email.trim().toLowerCase();
    const passwordHash = await bcrypt.hash(input.password, 12);
    const inserted = await client.query(
      `INSERT INTO users (name, email, password_hash, phone, role)
       VALUES ($1, $2, $3, $4, 'PATIENT') RETURNING id, email, role`,
      [input.name.trim(), email, passwordHash, input.phone],
    );
    const user = inserted.rows[0];
    const patient = input.patient || {};
    await client.query(
      `INSERT INTO patients (user_id, age, gender, blood_group, address, allergies, emergency_contact)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [user.id, patient.age ?? null, patient.gender ?? null, patient.blood_group ?? null,
        patient.address ?? null, patient.allergies ?? null, patient.emergency_contact ?? null],
    );
    await client.query('COMMIT');
    return { token: signToken(user), user: await getUserProfile(user.id) };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

async function login({ email, password, role }) {
  const normalizedEmail = email.trim().toLowerCase();
  const { rows } = await pool.query(
    `SELECT id, name, email, phone, password_hash, role, is_active
       FROM users WHERE LOWER(email) = $1`,
    [normalizedEmail],
  );
  const user = rows[0];
  if (!user || !user.is_active || !(await bcrypt.compare(password, user.password_hash))) {
    throw new AppError('Invalid email or password', 401);
  }
  if (role && user.role !== role) throw new AppError('Selected role does not match this account', 403);
  return { token: signToken(user), user: await getUserProfile(user.id) };
}

module.exports = { register, login, getUserProfile };
