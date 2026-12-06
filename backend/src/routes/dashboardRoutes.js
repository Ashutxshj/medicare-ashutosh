const express=require('express');
const pool=require('../config/db');
const authenticate=require('../middleware/authenticate');
const authorizeRoles=require('../middleware/authorizeRoles');
const asyncHandler=require('../utils/asyncHandler');
const AppError=require('../utils/AppError');

const router=express.Router();
router.get('/patient',authenticate,authorizeRoles('PATIENT'),asyncHandler(async(req,res)=>{
  const patient=await pool.query('SELECT id FROM patients WHERE user_id=$1',[req.user.id]);
  if(!patient.rows[0]) throw new AppError('Patient profile not found',404);
  const id=patient.rows[0].id;
  const [upcoming,rx,labs,spend,next,recent]=await Promise.all([
    pool.query("SELECT COUNT(*)::int AS n FROM appointments WHERE patient_id=$1 AND status='CONFIRMED' AND appointment_date>=CURRENT_DATE",[id]),
    pool.query('SELECT COUNT(*)::int AS n FROM prescriptions WHERE patient_id=$1',[id]),
    pool.query("SELECT COUNT(*)::int AS n FROM lab_bookings WHERE patient_id=$1 AND status='REPORT_READY'",[id]),
    pool.query("SELECT COALESCE(SUM(total_amount),0)::numeric(12,2) AS amount FROM orders WHERE patient_id=$1 AND created_at>=date_trunc('month',CURRENT_DATE)",[id]),
    pool.query(`SELECT a.id,a.appointment_date,a.slot_time,a.status,u.name AS doctor_name,d.specialization
      FROM appointments a JOIN doctors d ON d.id=a.doctor_id JOIN users u ON u.id=d.user_id
      WHERE a.patient_id=$1 AND a.status='CONFIRMED' AND a.appointment_date>=CURRENT_DATE
      ORDER BY a.appointment_date,a.slot_time LIMIT 1`,[id]),
    pool.query(`SELECT a.id,a.appointment_date,a.slot_time,a.status,a.reason,u.name AS doctor_name,d.specialization,rx.id AS prescription_id
      FROM appointments a JOIN doctors d ON d.id=a.doctor_id JOIN users u ON u.id=d.user_id
      LEFT JOIN prescriptions rx ON rx.appointment_id=a.id WHERE a.patient_id=$1
      ORDER BY a.appointment_date DESC,a.slot_time DESC LIMIT 5`,[id]),
  ]);
  res.json({kpis:{upcomingCount:upcoming.rows[0].n,activePrescriptions:rx.rows[0].n,readyLabs:labs.rows[0].n,medicineSpendMonth:spend.rows[0].amount},nextAppointment:next.rows[0]||null,recentVisits:recent.rows});
}));
module.exports=router;
