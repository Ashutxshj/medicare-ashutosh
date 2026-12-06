const express=require('express');
const {body}=require('express-validator');
const bcrypt=require('bcryptjs');
const pool=require('../config/db');
const authenticate=require('../middleware/authenticate');
const authorizeRoles=require('../middleware/authorizeRoles');
const validateRequest=require('../middleware/validateRequest');
const asyncHandler=require('../utils/asyncHandler');
const AppError=require('../utils/AppError');

const router=express.Router();
router.use(authenticate,authorizeRoles('ADMIN'));

router.get('/overview',asyncHandler(async(req,res)=>{
  const [patients,doctors,today,revenue,week,depts,latest,stock,registrations]=await Promise.all([
    pool.query("SELECT COUNT(*)::int AS n FROM patients p JOIN users u ON u.id=p.user_id WHERE u.is_active=TRUE"),
    pool.query("SELECT COUNT(*)::int AS n FROM doctors d JOIN users u ON u.id=d.user_id WHERE u.is_active=TRUE AND d.is_available=TRUE"),
    pool.query("SELECT COUNT(*)::int AS n FROM appointments WHERE appointment_date=CURRENT_DATE AND status<>'CANCELLED'"),
    pool.query("SELECT COALESCE(SUM(total_amount),0)::numeric(12,2) AS amount FROM orders WHERE status<>'CANCELLED'"),
    pool.query(`SELECT day::date AS date,COUNT(a.id)::int AS appointments FROM generate_series(CURRENT_DATE-6,CURRENT_DATE,INTERVAL '1 day') day LEFT JOIN appointments a ON a.appointment_date=day::date GROUP BY day ORDER BY day`),
    pool.query('SELECT specialization AS department,COUNT(*)::int AS doctors FROM doctors WHERE is_available=TRUE GROUP BY specialization ORDER BY doctors DESC'),
    pool.query(`SELECT a.id,a.appointment_date,a.slot_time,a.status,pu.name AS patient_name,du.name AS doctor_name,d.specialization
      FROM appointments a JOIN patients p ON p.id=a.patient_id JOIN users pu ON pu.id=p.user_id
      JOIN doctors d ON d.id=a.doctor_id JOIN users du ON du.id=d.user_id
      ORDER BY a.created_at DESC LIMIT 8`),
    pool.query('SELECT id,name,category,stock,expiry_date FROM medicines WHERE is_active=TRUE AND (stock<10 OR expiry_date<CURRENT_DATE) ORDER BY (expiry_date<CURRENT_DATE) DESC,stock ASC LIMIT 8'),
    pool.query('SELECT id,name,email,role,created_at FROM users ORDER BY created_at DESC LIMIT 8'),
  ]);
  res.json({kpis:{totalPatients:patients.rows[0].n,totalDoctors:doctors.rows[0].n,todayAppointments:today.rows[0].n,totalRevenue:revenue.rows[0].amount},appointmentsLast7Days:week.rows,patientsByDepartment:depts.rows,latestAppointments:latest.rows,lowStockMedicines:stock.rows,recentRegistrations:registrations.rows});
}));

router.get('/doctors',asyncHandler(async(req,res)=>{
  const page=Math.max(1,Number.parseInt(req.query.page,10)||1),limit=Math.min(100,Math.max(1,Number.parseInt(req.query.limit,10)||20)),offset=(page-1)*limit,q=String(req.query.q||'').trim();
  const where="($1='' OR u.name ILIKE '%'||$1||'%' OR u.email ILIKE '%'||$1||'%' OR d.specialization ILIKE '%'||$1||'%')";
  const count=await pool.query(`SELECT COUNT(*)::int AS total FROM doctors d JOIN users u ON u.id=d.user_id WHERE ${where}`,[q]);
  const {rows}=await pool.query(`SELECT d.*,u.name,u.email,u.phone,u.is_active FROM doctors d JOIN users u ON u.id=d.user_id WHERE ${where} ORDER BY u.name LIMIT $2 OFFSET $3`,[q,limit,offset]);
  res.json({data:rows,pagination:{page,limit,total:count.rows[0].total,pages:Math.ceil(count.rows[0].total/limit)}});
}));

router.post('/doctors',[
  body('name').trim().isLength({min:2,max:120}),body('email').trim().isEmail().isLength({max:150}),body('phone').matches(/^\d{10}$/),body('password').isLength({min:8,max:72}),
  body('specialization').trim().isLength({min:2,max:100}),body('qualifications').trim().isLength({min:2,max:200}),body('consultation_fee').isFloat({min:0}),body('timings').isObject(),validateRequest,
],asyncHandler(async(req,res)=>{
  const client=await pool.connect();
  try{
    await client.query('BEGIN');
    const user=await client.query("INSERT INTO users(name,email,password_hash,phone,role) VALUES($1,$2,$3,$4,'DOCTOR') RETURNING id",[req.body.name.trim(),req.body.email.trim().toLowerCase(),await bcrypt.hash(req.body.password,12),req.body.phone]);
    const d=await client.query(`INSERT INTO doctors(user_id,specialization,qualifications,experience_years,consultation_fee,bio,symptom_tags,timings)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8::jsonb) RETURNING *`,[user.rows[0].id,req.body.specialization.trim(),req.body.qualifications.trim(),Number(req.body.experience_years||0),Number(req.body.consultation_fee),req.body.bio||null,req.body.symptom_tags||null,JSON.stringify(req.body.timings)]);
    await client.query('COMMIT');res.status(201).json({doctor:d.rows[0]});
  }catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}
}));

router.put('/doctors/:id',asyncHandler(async(req,res)=>{
  const id=Number(req.params.id);if(!Number.isInteger(id)||id<1)throw new AppError('Invalid doctor id',400);
  const fields={specialization:'specialization',qualifications:'qualifications',experience_years:'experience_years',consultation_fee:'consultation_fee',bio:'bio',symptom_tags:'symptom_tags',timings:'timings'};
  const doctorUpdates=[],doctorValues=[];
  for(const [key,val] of Object.entries(req.body))if(fields[key]){doctorValues.push(key==='timings'?JSON.stringify(val):val);doctorUpdates.push(`${fields[key]}=$${doctorValues.length}${key==='timings'?'::jsonb':''}`);}
  if(req.body.experience_years!==undefined&&(!Number.isInteger(Number(req.body.experience_years))||Number(req.body.experience_years)<0))throw new AppError('Experience must be a nonnegative integer',400);
  if(req.body.consultation_fee!==undefined&&(!Number.isFinite(Number(req.body.consultation_fee))||Number(req.body.consultation_fee)<0))throw new AppError('Consultation fee must be nonnegative',400);
  if(req.body.name!==undefined&&String(req.body.name).trim().length<2)throw new AppError('Doctor name is too short',400);
  if(req.body.phone!==undefined&&!/^\d{10}$/.test(String(req.body.phone)))throw new AppError('Phone number must contain exactly 10 digits',400);
  if(!doctorUpdates.length&&req.body.name===undefined&&req.body.phone===undefined)throw new AppError('No editable doctor fields provided',400);
  const client=await pool.connect();
  try{
    await client.query('BEGIN');
    const doctor=await client.query('SELECT id,user_id FROM doctors WHERE id=$1 FOR UPDATE',[id]);
    if(!doctor.rows[0])throw new AppError('Doctor not found',404);
    if(doctorUpdates.length){doctorValues.push(id);await client.query(`UPDATE doctors SET ${doctorUpdates.join(',')} WHERE id=$${doctorValues.length}`,doctorValues);}
    const userUpdates=[],userValues=[];
    if(req.body.name!==undefined){userValues.push(String(req.body.name).trim());userUpdates.push(`name=$${userValues.length}`);}
    if(req.body.phone!==undefined){userValues.push(req.body.phone);userUpdates.push(`phone=$${userValues.length}`);}
    if(userUpdates.length){userValues.push(doctor.rows[0].user_id);await client.query(`UPDATE users SET ${userUpdates.join(',')},updated_at=NOW() WHERE id=$${userValues.length}`,userValues);}
    const {rows}=await client.query('SELECT d.*,u.name,u.email,u.phone FROM doctors d JOIN users u ON u.id=d.user_id WHERE d.id=$1',[id]);
    await client.query('COMMIT');res.json({doctor:rows[0]});
  }catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}
}));

router.patch('/doctors/:id/availability',asyncHandler(async(req,res)=>{
  const id=Number(req.params.id);if(!Number.isInteger(id)||id<1||typeof req.body.is_available!=='boolean')throw new AppError('Doctor id and boolean is_available are required',400);
  const {rows}=await pool.query('UPDATE doctors SET is_available=$1 WHERE id=$2 RETURNING id,is_available',[req.body.is_available,id]);
  if(!rows[0])throw new AppError('Doctor not found',404);res.json({doctor:rows[0]});
}));

router.get('/patients',asyncHandler(async(req,res)=>{
  const page=Math.max(1,Number.parseInt(req.query.page,10)||1),limit=Math.min(100,Math.max(1,Number.parseInt(req.query.limit,10)||20)),offset=(page-1)*limit,q=String(req.query.q||'').trim();
  const where="($1='' OR u.name ILIKE '%'||$1||'%' OR u.email ILIKE '%'||$1||'%')";
  const count=await pool.query(`SELECT COUNT(*)::int AS total FROM patients p JOIN users u ON u.id=p.user_id WHERE ${where}`,[q]);
  const {rows}=await pool.query(`SELECT p.*,u.name,u.email,u.phone,u.is_active,u.created_at FROM patients p JOIN users u ON u.id=p.user_id WHERE ${where} ORDER BY u.name LIMIT $2 OFFSET $3`,[q,limit,offset]);
  res.json({data:rows,pagination:{page,limit,total:count.rows[0].total,pages:Math.ceil(count.rows[0].total/limit)}});
}));

router.put('/patients/:id',asyncHandler(async(req,res)=>{
  const id=Number(req.params.id);if(!Number.isInteger(id)||id<1)throw new AppError('Invalid patient id',400);
  const profile={age:'age',gender:'gender',blood_group:'blood_group',address:'address',allergies:'allergies',emergency_contact:'emergency_contact'};
  const fields=[],values=[];for(const [key,val] of Object.entries(req.body))if(profile[key]){values.push(val);fields.push(`${profile[key]}=$${values.length}`);}
  if(!fields.length)throw new AppError('No editable patient fields provided',400);values.push(id);
  const {rows}=await pool.query(`UPDATE patients SET ${fields.join(',')} WHERE id=$${values.length} RETURNING *`,values);
  if(!rows[0])throw new AppError('Patient not found',404);res.json({patient:rows[0]});
}));

router.patch('/patients/:id/active',asyncHandler(async(req,res)=>{
  const id=Number(req.params.id);if(!Number.isInteger(id)||id<1||typeof req.body.is_active!=='boolean')throw new AppError('Patient id and boolean is_active are required',400);
  const {rows}=await pool.query('UPDATE users SET is_active=$1,updated_at=NOW() WHERE id=(SELECT user_id FROM patients WHERE id=$2) RETURNING id,is_active',[req.body.is_active,id]);
  if(!rows[0])throw new AppError('Patient not found',404);res.json({patient:rows[0]});
}));

router.get('/appointments',asyncHandler(async(req,res)=>{
  const page=Math.max(1,Number.parseInt(req.query.page,10)||1),limit=Math.min(100,Math.max(1,Number.parseInt(req.query.limit,10)||25)),offset=(page-1)*limit;
  const q=String(req.query.q||'').trim(),status=req.query.status?String(req.query.status).toUpperCase():null;
  const where="($1='' OR pu.name ILIKE '%'||$1||'%' OR du.name ILIKE '%'||$1||'%') AND ($2::text IS NULL OR a.status=$2)";
  const count=await pool.query(`SELECT COUNT(*)::int AS total FROM appointments a JOIN patients p ON p.id=a.patient_id JOIN users pu ON pu.id=p.user_id JOIN doctors d ON d.id=a.doctor_id JOIN users du ON du.id=d.user_id WHERE ${where}`,[q,status]);
  const {rows}=await pool.query(`SELECT a.*,pu.name AS patient_name,du.name AS doctor_name,d.specialization FROM appointments a JOIN patients p ON p.id=a.patient_id JOIN users pu ON pu.id=p.user_id JOIN doctors d ON d.id=a.doctor_id JOIN users du ON du.id=d.user_id WHERE ${where} ORDER BY a.appointment_date DESC,a.slot_time DESC LIMIT $3 OFFSET $4`,[q,status,limit,offset]);
  res.json({data:rows,pagination:{page,limit,total:count.rows[0].total,pages:Math.ceil(count.rows[0].total/limit)}});
}));

router.get('/prescriptions',asyncHandler(async(req,res)=>{
  const page=Math.max(1,Number.parseInt(req.query.page,10)||1),limit=Math.min(100,Math.max(1,Number.parseInt(req.query.limit,10)||25)),offset=(page-1)*limit,q=String(req.query.q||'').trim();
  const where="pu.name ILIKE '%'||$1||'%' OR du.name ILIKE '%'||$1||'%' OR COALESCE(rx.notes,'') ILIKE '%'||$1||'%'";
  const count=await pool.query(`SELECT COUNT(*)::int AS total FROM prescriptions rx JOIN patients p ON p.id=rx.patient_id JOIN users pu ON pu.id=p.user_id JOIN doctors d ON d.id=rx.doctor_id JOIN users du ON du.id=d.user_id WHERE ${where}`,[q]);
  const {rows}=await pool.query(`SELECT rx.id,rx.appointment_id,rx.notes,rx.created_at,pu.name AS patient_name,du.name AS doctor_name,d.specialization,
    COUNT(pi.id)::int AS medicine_count FROM prescriptions rx JOIN patients p ON p.id=rx.patient_id JOIN users pu ON pu.id=p.user_id
    JOIN doctors d ON d.id=rx.doctor_id JOIN users du ON du.id=d.user_id LEFT JOIN prescription_items pi ON pi.prescription_id=rx.id
    WHERE ${where} GROUP BY rx.id,pu.name,du.name,d.specialization ORDER BY rx.created_at DESC LIMIT $2 OFFSET $3`,[q,limit,offset]);
  res.json({data:rows,pagination:{page,limit,total:count.rows[0].total,pages:Math.ceil(count.rows[0].total/limit)}});
}));

router.get('/export',asyncHandler(async(req,res)=>{
  const {rows}=await pool.query(`SELECT a.id,pu.name AS patient,du.name AS doctor,d.specialization,a.appointment_date,a.slot_time,a.status
    FROM appointments a JOIN patients p ON p.id=a.patient_id JOIN users pu ON pu.id=p.user_id JOIN doctors d ON d.id=a.doctor_id JOIN users du ON du.id=d.user_id
    ORDER BY a.appointment_date DESC,a.slot_time DESC`);
  const csvCell=(v)=>`"${String(v??'').replace(/"/g,'""')}"`;
  const lines=[['Appointment ID','Patient','Doctor','Specialization','Date','Time','Status'],...rows.map(r=>[r.id,r.patient,r.doctor,r.specialization,r.appointment_date,r.slot_time,r.status])].map(row=>row.map(csvCell).join(','));
  res.set({'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="medicare-appointments.csv"'}).send(lines.join('\r\n'));
}));

module.exports=router;
