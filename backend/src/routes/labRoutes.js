const express = require('express');
const { body } = require('express-validator');
const pool = require('../config/db');
const authenticate = require('../middleware/authenticate');
const authorizeRoles = require('../middleware/authorizeRoles');
const validateRequest = require('../middleware/validateRequest');
const asyncHandler = require('../utils/asyncHandler');
const AppError = require('../utils/AppError');

const router=express.Router();
router.use(authenticate);

router.get('/tests',asyncHandler(async(req,res)=>{
  const page=Math.max(1,Number.parseInt(req.query.page,10)||1);
  const limit=Math.min(100,Math.max(1,Number.parseInt(req.query.limit,10)||24));
  const offset=(page-1)*limit;const q=String(req.query.q||'').trim();
  const params=[q];
  const count=await pool.query("SELECT COUNT(*)::int AS total FROM lab_tests WHERE ($1='' OR name ILIKE '%'||$1||'%' OR COALESCE(description,'') ILIKE '%'||$1||'%')",params);
  const {rows}=await pool.query("SELECT * FROM lab_tests WHERE ($1='' OR name ILIKE '%'||$1||'%' OR COALESCE(description,'') ILIKE '%'||$1||'%') ORDER BY name LIMIT $2 OFFSET $3",[q,limit,offset]);
  res.json({data:rows,pagination:{page,limit,total:count.rows[0].total,pages:Math.ceil(count.rows[0].total/limit)}});
}));

router.post('/bookings',authorizeRoles('PATIENT','DOCTOR'),[
  body('lab_test_id').isInt({min:1}).withMessage('A valid lab test is required'),
  body('appointment_id').optional().isInt({min:1}),
  body('booking_date').optional().isISO8601({strict:true}),
  validateRequest,
],asyncHandler(async(req,res)=>{
  const client=await pool.connect();
  try{
    await client.query('BEGIN');
    let patientId,doctorId=null;
    if(req.user.role==='PATIENT'){
      const patient=await client.query('SELECT id FROM patients WHERE user_id=$1',[req.user.id]);
      if(!patient.rows[0]) throw new AppError('Patient profile not found',404);
      patientId=patient.rows[0].id;
    }else{
      if(!req.body.appointment_id) throw new AppError('Doctor orders must be linked to an appointment',400);
      const appointment=await client.query(
        `SELECT a.patient_id,a.doctor_id FROM appointments a JOIN doctors d ON d.id=a.doctor_id
          WHERE a.id=$1 AND d.user_id=$2 AND a.status IN ('CONFIRMED','COMPLETED') FOR UPDATE`,
        [Number(req.body.appointment_id),req.user.id]);
      if(!appointment.rows[0]) throw new AppError('Active patient visit not found',404);
      patientId=appointment.rows[0].patient_id;doctorId=appointment.rows[0].doctor_id;
    }
    const test=await client.query('SELECT id FROM lab_tests WHERE id=$1',[Number(req.body.lab_test_id)]);
    if(!test.rows[0]) throw new AppError('Lab test not found',404);
    const date=req.body.booking_date||new Date().toISOString().slice(0,10);
    const {rows}=await client.query(
      `INSERT INTO lab_bookings (patient_id,lab_test_id,ordered_by_doctor_id,booking_date)
       VALUES ($1,$2,$3,$4) RETURNING *`,[patientId,Number(req.body.lab_test_id),doctorId,date]);
    await client.query('COMMIT');
    res.status(201).json({booking:rows[0]});
  }catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}
}));

router.get('/bookings',asyncHandler(async(req,res)=>{
  const page=Math.max(1,Number.parseInt(req.query.page,10)||1);
  const limit=Math.min(100,Math.max(1,Number.parseInt(req.query.limit,10)||20));
  const offset=(page-1)*limit;
  let scope='TRUE';const params=[];
  if(req.user.role==='PATIENT'){
    const p=await pool.query('SELECT id FROM patients WHERE user_id=$1',[req.user.id]);
    if(!p.rows[0]) throw new AppError('Patient profile not found',404);
    params.push(p.rows[0].id);scope=`lb.patient_id=$${params.length}`;
  }else if(req.user.role==='DOCTOR'){
    const d=await pool.query('SELECT id FROM doctors WHERE user_id=$1',[req.user.id]);
    if(!d.rows[0]) throw new AppError('Doctor profile not found',404);
    params.push(d.rows[0].id);scope=`lb.ordered_by_doctor_id=$${params.length}`;
  }else if(!['ADMIN','PHARMACIST'].includes(req.user.role)) throw new AppError('You do not have permission to view lab bookings',403);
  const status=req.query.status?String(req.query.status).toUpperCase():null;
  if(status&&!['BOOKED','SAMPLE_COLLECTED','REPORT_READY'].includes(status)) throw new AppError('Invalid lab status filter',400);
  params.push(status);scope+=` AND ($${params.length}::text IS NULL OR lb.status=$${params.length})`;
  params.push(String(req.query.q||'').trim());
  scope+=` AND ($${params.length}='' OR t.name ILIKE '%'||$${params.length}||'%' OR pu.name ILIKE '%'||$${params.length}||'%')`;
  const count=await pool.query(`SELECT COUNT(*)::int AS total FROM lab_bookings lb JOIN lab_tests t ON t.id=lb.lab_test_id JOIN patients p ON p.id=lb.patient_id JOIN users pu ON pu.id=p.user_id WHERE ${scope}`,params);
  const {rows}=await pool.query(
    `SELECT lb.*,t.name AS test_name,t.price,t.turnaround_hours,pu.name AS patient_name,
            du.name AS ordered_by_name
       FROM lab_bookings lb JOIN lab_tests t ON t.id=lb.lab_test_id
       JOIN patients p ON p.id=lb.patient_id JOIN users pu ON pu.id=p.user_id
       LEFT JOIN doctors d ON d.id=lb.ordered_by_doctor_id LEFT JOIN users du ON du.id=d.user_id
      WHERE ${scope} ORDER BY lb.booking_date DESC,lb.created_at DESC LIMIT $${params.length+1} OFFSET $${params.length+2}`,
    [...params,limit,offset]);
  res.json({data:rows,pagination:{page,limit,total:count.rows[0].total,pages:Math.ceil(count.rows[0].total/limit)}});
}));

router.patch('/bookings/:id/status',authorizeRoles('ADMIN'),[
  body('status').isIn(['SAMPLE_COLLECTED','REPORT_READY']).withMessage('Status must be SAMPLE_COLLECTED or REPORT_READY'),
  body('report_url').optional().isString().isLength({max:1000}),validateRequest,
],asyncHandler(async(req,res)=>{
  const id=Number(req.params.id);
  if(!Number.isInteger(id)||id<1) throw new AppError('Invalid booking id',400);
  const {rows}=await pool.query('SELECT status FROM lab_bookings WHERE id=$1',[id]);
  if(!rows[0]) throw new AppError('Lab booking not found',404);
  const expected=rows[0].status==='BOOKED'?'SAMPLE_COLLECTED':rows[0].status==='SAMPLE_COLLECTED'?'REPORT_READY':null;
  if(req.body.status!==expected) throw new AppError(`Invalid lab status transition from ${rows[0].status}`,400);
  if(req.body.status==='REPORT_READY'&&!req.body.report_url) throw new AppError('A report URL is required when the report is ready',400);
  const updated=await pool.query('UPDATE lab_bookings SET status=$1,report_url=$2 WHERE id=$3 AND status=$4 RETURNING *',[req.body.status,req.body.report_url||null,id,rows[0].status]);
  if(!updated.rowCount) throw new AppError('Lab booking status changed; reload and try again',409);
  res.json({booking:updated.rows[0]});
}));

router.get('/bookings/:id/report',asyncHandler(async(req,res)=>{
  const id=Number(req.params.id);
  if(!Number.isInteger(id)||id<1) throw new AppError('Invalid booking id',400);
  const {rows}=await pool.query(
    `SELECT lb.id,lb.status,lb.booking_date,lb.report_url,t.name AS test_name,
            u.name AS patient_name,du.name AS doctor_name
       FROM lab_bookings lb JOIN lab_tests t ON t.id=lb.lab_test_id
       JOIN patients p ON p.id=lb.patient_id JOIN users u ON u.id=p.user_id
       LEFT JOIN doctors d ON d.id=lb.ordered_by_doctor_id LEFT JOIN users du ON du.id=d.user_id
      WHERE lb.id=$1 AND ($2='ADMIN' OR ($2='PATIENT' AND p.user_id=$3) OR ($2='DOCTOR' AND d.user_id=$3))`,
    [id,req.user.role,req.user.id]);
  const booking=rows[0];
  if(!booking) throw new AppError('Lab booking not found',404);
  if(booking.status!=='REPORT_READY') throw new AppError('Lab report is not ready',400);
  const safe=(value)=>String(value||'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const html=`<!doctype html><html><head><meta charset="utf-8"><title>Lab report ${booking.id}</title><style>body{font:16px Arial,sans-serif;max-width:720px;margin:48px auto;color:#0f172a}h1{color:#0f766e}dt{font-weight:bold;margin-top:18px}dd{margin:4px 0}</style></head><body><h1>MediCare Lab Report</h1><dl><dt>Patient</dt><dd>${safe(booking.patient_name)}</dd><dt>Test</dt><dd>${safe(booking.test_name)}</dd><dt>Booking date</dt><dd>${safe(booking.booking_date)}</dd><dt>Status</dt><dd>${safe(booking.status)}</dd><dt>Ordering clinician</dt><dd>${safe(booking.doctor_name||'Self booked')}</dd></dl><p>Result document: ${safe(booking.report_url)}</p><p>This demo report is a booking summary. Attach a clinical result file before production use.</p></body></html>`;
  res.set({'Content-Type':'text/html; charset=utf-8','Content-Disposition':`attachment; filename="medicare-lab-report-${id}.html"`}).send(html);
}));

module.exports=router;
