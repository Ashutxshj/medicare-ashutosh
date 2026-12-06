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

router.get('/medicines', asyncHandler(async (req,res)=>{
  const page=Math.max(1,Number.parseInt(req.query.page,10)||1);
  const limit=Math.min(100,Math.max(1,Number.parseInt(req.query.limit,10)||24));
  const offset=(page-1)*limit;
  const q=String(req.query.q||'').trim();
  const category=String(req.query.category||'').trim();
  const staff=['ADMIN','PHARMACIST'].includes(req.user.role);
  const includeInactive=staff && req.query.includeInactive==='true';
  const lowStock=req.query.lowStock==='true';
  const expired=req.query.expired==='true';
  const where=`($1='' OR name ILIKE '%'||$1||'%' OR category ILIKE '%'||$1||'%')
    AND ($2='' OR category ILIKE $2) AND ($3 OR is_active=TRUE)
    AND (NOT $4 OR stock < 10) AND (NOT $5 OR expiry_date < CURRENT_DATE)`;
  const values=[q,category,includeInactive,lowStock,expired];
  const [count,result]=await Promise.all([
    pool.query(`SELECT COUNT(*)::int AS total FROM medicines WHERE ${where}`,values),
    pool.query(`SELECT id,name,category,description,price,stock,expiry_date,is_active,
          (stock < 10) AS low_stock,(expiry_date < CURRENT_DATE) AS is_expired
      FROM medicines WHERE ${where} ORDER BY name LIMIT $6 OFFSET $7`,[...values,limit,offset]),
  ]);
  res.json({data:result.rows,pagination:{page,limit,total:count.rows[0].total,pages:Math.ceil(count.rows[0].total/limit)}});
}));

router.post('/medicines',authorizeRoles('ADMIN','PHARMACIST'),[
  body('name').trim().isLength({min:2,max:150}),body('category').trim().isLength({min:2,max:80}),
  body('description').optional({nullable:true}).isString(),body('price').isFloat({min:0}),
  body('stock').isInt({min:0}),body('expiry_date').isISO8601({strict:true}),validateRequest,
],asyncHandler(async(req,res)=>{
  const {rows}=await pool.query(
    `INSERT INTO medicines (name,category,description,price,stock,expiry_date)
     VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
    [req.body.name.trim(),req.body.category.trim(),req.body.description||null,Number(req.body.price),Number(req.body.stock),req.body.expiry_date]);
  res.status(201).json({medicine:rows[0]});
}));

router.put('/medicines/:id',authorizeRoles('ADMIN','PHARMACIST'),asyncHandler(async(req,res)=>{
  const id=Number(req.params.id);
  if(!Number.isInteger(id)||id<1) throw new AppError('Invalid medicine id',400);
  const editable={name:'name',category:'category',description:'description',price:'price',stock:'stock',expiry_date:'expiry_date',is_active:'is_active'};
  const fields=[];const values=[];
  for(const [key,value] of Object.entries(req.body)){
    if(!editable[key]) continue;
    if(key==='name'&&(!String(value).trim()||String(value).length>150)) throw new AppError('Medicine name is invalid',400);
    if(key==='category'&&(!String(value).trim()||String(value).length>80)) throw new AppError('Medicine category is invalid',400);
    if(['price','stock'].includes(key)&&(!Number.isFinite(Number(value))||Number(value)<0||(key==='stock'&&!Number.isInteger(Number(value))))) throw new AppError(`${key} is invalid`,400);
    if(key==='expiry_date'&&!/^\d{4}-\d{2}-\d{2}$/.test(String(value))) throw new AppError('Expiry date must use YYYY-MM-DD format',400);
    if(key==='is_active'&&typeof value!=='boolean') throw new AppError('is_active must be boolean',400);
    values.push(key==='name'||key==='category'?String(value).trim():value);fields.push(`${editable[key]}=$${values.length}`);
  }
  if(!fields.length) throw new AppError('No editable medicine fields provided',400);
  values.push(id);
  const {rows}=await pool.query(`UPDATE medicines SET ${fields.join(',')} WHERE id=$${values.length} RETURNING *`,values);
  if(!rows[0]) throw new AppError('Medicine not found',404);
  res.json({medicine:rows[0]});
}));

router.delete('/medicines/:id',authorizeRoles('ADMIN','PHARMACIST'),asyncHandler(async(req,res)=>{
  const id=Number(req.params.id);
  if(!Number.isInteger(id)||id<1) throw new AppError('Invalid medicine id',400);
  const {rows}=await pool.query('UPDATE medicines SET is_active=FALSE WHERE id=$1 RETURNING id',[id]);
  if(!rows[0]) throw new AppError('Medicine not found',404);
  res.json({message:'Medicine deactivated'});
}));

router.post('/orders',authorizeRoles('PATIENT'),[
  body('prescription_id').optional({nullable:true}).isInt({min:1}),
  body('items').isArray({min:1,max:50}),body('items.*.medicine_id').isInt({min:1}),
  body('items.*.qty').isInt({min:1,max:100}),validateRequest,
],asyncHandler(async(req,res)=>{
  const quantities=new Map();
  for(const item of req.body.items) quantities.set(Number(item.medicine_id),(quantities.get(Number(item.medicine_id))||0)+Number(item.qty));
  const client=await pool.connect();
  try{
    await client.query('BEGIN');
    const patient=await client.query('SELECT id FROM patients WHERE user_id=$1',[req.user.id]);
    if(!patient.rows[0]) throw new AppError('Patient profile not found',404);
    let prescriptionId=req.body.prescription_id||null;
    if(prescriptionId){
      const rx=await client.query('SELECT id FROM prescriptions WHERE id=$1 AND patient_id=$2',[prescriptionId,patient.rows[0].id]);
      if(!rx.rows[0]) throw new AppError('Prescription not found for this patient',404);
    }
    const ids=[...quantities.keys()].sort((a,b)=>a-b);
    const inventory=await client.query('SELECT id,name,price,stock,expiry_date,is_active,(expiry_date < CURRENT_DATE) AS is_expired FROM medicines WHERE id=ANY($1::int[]) ORDER BY id FOR UPDATE',[ids]);
    if(inventory.rowCount!==ids.length) throw new AppError('One or more medicines were not found',404);
    const byId=new Map(inventory.rows.map(row=>[row.id,row]));
    let total=0;
    for(const [id,qty] of quantities){
      const medicine=byId.get(id);
      if(!medicine.is_active) throw new AppError(`${medicine.name} is unavailable`,400);
      if(medicine.is_expired) throw new AppError(`${medicine.name} is expired and cannot be ordered`,400);
      if(medicine.stock<qty) throw new AppError(`Only ${medicine.stock} of ${medicine.name} left in stock`,400);
      total+=Number(medicine.price)*qty;
    }
    const order=await client.query(
      `INSERT INTO orders (patient_id,prescription_id,total_amount) VALUES ($1,$2,$3) RETURNING *`,
      [patient.rows[0].id,prescriptionId,total]);
    for(const [id,qty] of quantities){
      const medicine=byId.get(id);
      await client.query('INSERT INTO order_items (order_id,medicine_id,qty,price) VALUES ($1,$2,$3,$4)',[order.rows[0].id,id,qty,medicine.price]);
      await client.query('UPDATE medicines SET stock=stock-$1 WHERE id=$2',[qty,id]);
    }
    await client.query('COMMIT');
    res.status(201).json({order:order.rows[0]});
  }catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}
}));

router.get('/orders',asyncHandler(async(req,res)=>{
  const page=Math.max(1,Number.parseInt(req.query.page,10)||1);
  const limit=Math.min(50,Math.max(1,Number.parseInt(req.query.limit,10)||12));
  const offset=(page-1)*limit;
  const status=req.query.status?String(req.query.status).toUpperCase():null;
  if(status&&!['PENDING','DELIVERED','CANCELLED'].includes(status)) throw new AppError('Invalid order status filter',400);
  const q=String(req.query.q||'').trim();
  const patient= req.user.role==='PATIENT' ? await pool.query('SELECT id FROM patients WHERE user_id=$1',[req.user.id]) : null;
  if(patient&&!patient.rows[0]) throw new AppError('Patient profile not found',404);
  const patientId=patient?patient.rows[0].id:null;
  const where=`($1::int IS NULL OR o.patient_id=$1) AND ($2::text IS NULL OR o.status=$2)
    AND ($3='' OR u.name ILIKE '%'||$3||'%' OR EXISTS (SELECT 1 FROM order_items search_item JOIN medicines search_medicine ON search_medicine.id=search_item.medicine_id WHERE search_item.order_id=o.id AND search_medicine.name ILIKE '%'||$3||'%'))`;
  const params=[patientId,status,q];
  const count=await pool.query(`SELECT COUNT(*)::int AS total FROM orders o JOIN patients p ON p.id=o.patient_id JOIN users u ON u.id=p.user_id WHERE ${where}`,params);
  const {rows}=await pool.query(
    `SELECT o.*,u.name AS patient_name,
       COALESCE(json_agg(json_build_object('medicine_id',m.id,'medicine_name',m.name,'qty',oi.qty,'price',oi.price)) FILTER (WHERE oi.id IS NOT NULL),'[]') AS items
       FROM orders o JOIN patients p ON p.id=o.patient_id JOIN users u ON u.id=p.user_id
       LEFT JOIN order_items oi ON oi.order_id=o.id LEFT JOIN medicines m ON m.id=oi.medicine_id
       WHERE ${where} GROUP BY o.id,u.name ORDER BY o.created_at DESC LIMIT $4 OFFSET $5`,[...params,limit,offset]);
  res.json({data:rows,pagination:{page,limit,total:count.rows[0].total,pages:Math.ceil(count.rows[0].total/limit)}});
}));

router.patch('/orders/:id/status',authorizeRoles('ADMIN','PHARMACIST'),[
  body('status').isIn(['DELIVERED','CANCELLED']).withMessage('Status must be DELIVERED or CANCELLED'),validateRequest,
],asyncHandler(async(req,res)=>{
  const id=Number(req.params.id);
  if(!Number.isInteger(id)||id<1) throw new AppError('Invalid order id',400);
  const client=await pool.connect();
  try{
    await client.query('BEGIN');
    const order=await client.query('SELECT * FROM orders WHERE id=$1 FOR UPDATE',[id]);
    if(!order.rows[0]) throw new AppError('Order not found',404);
    if(order.rows[0].status!=='PENDING') throw new AppError('Only pending orders can be updated',400);
    if(req.body.status==='CANCELLED'){
      const items=await client.query('SELECT medicine_id,qty FROM order_items WHERE order_id=$1',[id]);
      for(const item of items.rows) await client.query('UPDATE medicines SET stock=stock+$1 WHERE id=$2',[item.qty,item.medicine_id]);
    }
    const {rows}=await client.query('UPDATE orders SET status=$1 WHERE id=$2 RETURNING *',[req.body.status,id]);
    await client.query('COMMIT');
    res.json({order:rows[0]});
  }catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}
}));

module.exports=router;
