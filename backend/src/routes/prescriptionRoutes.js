const express = require('express');
const { body } = require('express-validator');
const pool = require('../config/db');
const authenticate = require('../middleware/authenticate');
const authorizeRoles = require('../middleware/authorizeRoles');
const validateRequest = require('../middleware/validateRequest');
const asyncHandler = require('../utils/asyncHandler');
const AppError = require('../utils/AppError');

const router = express.Router();
router.use(authenticate);

router.post('/', authorizeRoles('DOCTOR'), [
  body('appointment_id').isInt({ min: 1 }).withMessage('A valid appointment is required'),
  body('notes').optional({ nullable: true }).isString().isLength({ max: 5000 }).withMessage('Notes are too long'),
  body('items').isArray({ min: 1, max: 30 }).withMessage('Add at least one medicine'),
  body('items.*.medicine_id').isInt({ min: 1 }).withMessage('Each medicine must be valid'),
  body('items.*.dose').trim().isLength({ min: 1, max: 60 }),
  body('items.*.frequency').trim().isLength({ min: 1, max: 80 }),
  body('items.*.duration').trim().isLength({ min: 1, max: 60 }),
  body('items.*.quantity').optional().isInt({ min: 1 }),
  validateRequest,
], asyncHandler(async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const appointment = await client.query(
      `SELECT a.id,a.patient_id,a.doctor_id,a.status FROM appointments a
        JOIN doctors d ON d.id=a.doctor_id
       WHERE a.id=$1 AND d.user_id=$2 FOR UPDATE`,
      [Number(req.body.appointment_id),req.user.id],
    );
    if (!appointment.rows[0]) throw new AppError('Appointment not found or not assigned to you', 404);
    if (!['COMPLETED','CONFIRMED'].includes(appointment.rows[0].status)) throw new AppError('Prescription requires an active or completed visit', 400);
    const inserted = await client.query(
      `INSERT INTO prescriptions (appointment_id,doctor_id,patient_id,notes)
       VALUES ($1,$2,$3,$4) RETURNING *`,
      [appointment.rows[0].id,appointment.rows[0].doctor_id,appointment.rows[0].patient_id,req.body.notes || null],
    );
    const prescription = inserted.rows[0];
    for (const item of req.body.items) {
      await client.query(
        `INSERT INTO prescription_items (prescription_id,medicine_id,dose,frequency,duration,quantity)
         VALUES ($1,$2,$3,$4,$5,$6)`,
        [prescription.id,Number(item.medicine_id),item.dose.trim(),item.frequency.trim(),item.duration.trim(),Number(item.quantity || 1)],
      );
    }
    await client.query('COMMIT');
    res.status(201).json({ prescription: { ...prescription, items: req.body.items } });
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally { client.release(); }
}));

router.get('/my', authorizeRoles('PATIENT'), asyncHandler(async (req, res) => {
  const page = Math.max(1, Number.parseInt(req.query.page,10) || 1);
  const limit = Math.min(50,Math.max(1,Number.parseInt(req.query.limit,10) || 12));
  const offset=(page-1)*limit;
  const q=String(req.query.q||'').trim();
  const patient=await pool.query('SELECT id FROM patients WHERE user_id=$1',[req.user.id]);
  if(!patient.rows[0]) throw new AppError('Patient profile not found',404);
  const filter=`rx.patient_id=$1 AND ($2='' OR du.name ILIKE '%'||$2||'%' OR d.specialization ILIKE '%'||$2||'%' OR COALESCE(rx.notes,'') ILIKE '%'||$2||'%')`;
  const count=await pool.query(`SELECT COUNT(*)::int AS total FROM prescriptions rx JOIN doctors d ON d.id=rx.doctor_id JOIN users du ON du.id=d.user_id WHERE ${filter}`,[patient.rows[0].id,q]);
  const result=await pool.query(
    `SELECT rx.id,rx.appointment_id,rx.notes,rx.created_at,du.name AS doctor_name,d.specialization,
            a.appointment_date,a.slot_time,
            COALESCE(json_agg(json_build_object('medicine_id',m.id,'medicine_name',m.name,'dose',pi.dose,'frequency',pi.frequency,'duration',pi.duration,'quantity',pi.quantity)) FILTER (WHERE pi.id IS NOT NULL),'[]') AS items
       FROM prescriptions rx JOIN doctors d ON d.id=rx.doctor_id JOIN users du ON du.id=d.user_id
       JOIN appointments a ON a.id=rx.appointment_id LEFT JOIN prescription_items pi ON pi.prescription_id=rx.id
       LEFT JOIN medicines m ON m.id=pi.medicine_id WHERE ${filter}
       GROUP BY rx.id,du.name,d.specialization,a.appointment_date,a.slot_time
       ORDER BY rx.created_at DESC LIMIT $3 OFFSET $4`,[patient.rows[0].id,q,limit,offset]);
  res.json({data:result.rows,pagination:{page,limit,total:count.rows[0].total,pages:Math.ceil(count.rows[0].total/limit)}});
}));

router.get('/:id', asyncHandler(async (req,res)=>{
  const id=Number(req.params.id);
  if(!Number.isInteger(id)||id<1) throw new AppError('Invalid prescription id',400);
  const result=await pool.query(
    `SELECT rx.*,du.name AS doctor_name,d.specialization,d.qualifications,
            pu.name AS patient_name,p.age,p.gender,p.blood_group,a.appointment_date,a.slot_time,
            COALESCE(json_agg(json_build_object('medicine_id',m.id,'medicine_name',m.name,'dose',pi.dose,'frequency',pi.frequency,'duration',pi.duration,'quantity',pi.quantity)) FILTER (WHERE pi.id IS NOT NULL),'[]') AS items
       FROM prescriptions rx JOIN doctors d ON d.id=rx.doctor_id JOIN users du ON du.id=d.user_id
       JOIN patients p ON p.id=rx.patient_id JOIN users pu ON pu.id=p.user_id
       JOIN appointments a ON a.id=rx.appointment_id LEFT JOIN prescription_items pi ON pi.prescription_id=rx.id
       LEFT JOIN medicines m ON m.id=pi.medicine_id WHERE rx.id=$1
         AND ($2='ADMIN' OR $2='PHARMACIST' OR ($2='PATIENT' AND pu.id=$3) OR ($2='DOCTOR' AND du.id=$3))
       GROUP BY rx.id,du.name,d.specialization,d.qualifications,pu.name,p.age,p.gender,p.blood_group,a.appointment_date,a.slot_time`,
    [id,req.user.role,req.user.id]);
  if(!result.rows[0]) throw new AppError('Prescription not found',404);
  res.json({prescription:result.rows[0]});
}));

module.exports=router;
