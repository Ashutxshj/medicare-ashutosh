import { useEffect, useMemo, useState } from 'react';
import { Link, Navigate, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { Activity, CalendarDays, ClipboardList, FlaskConical, HeartPulse, LayoutDashboard, LogOut, Menu, Pill, Search, Settings, ShieldCheck, Stethoscope, Users, X } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import api, { downloadFile, messageFromError } from './api/client';
import { AuthProvider, useAuth } from './context/AuthContext';
import { CartProvider, useCart } from './context/CartContext';

const roles = ['PATIENT', 'DOCTOR', 'PHARMACIST', 'ADMIN'];
const navByRole = {
  PATIENT: [['/app','Overview',LayoutDashboard],['/app/doctors','Find doctors',Stethoscope],['/app/appointments','Appointments',CalendarDays],['/app/prescriptions','Prescriptions',ClipboardList],['/app/pharmacy','Pharmacy',Pill],['/app/orders','Medicine orders',ClipboardList],['/app/labs','Lab tests',FlaskConical],['/app/profile','Profile & settings',Settings]],
  DOCTOR: [['/app','Overview',LayoutDashboard],['/app/queue','Today’s queue',CalendarDays],['/app/labs','Order a lab test',FlaskConical],['/app/profile','Profile & timings',Settings]],
  PHARMACIST: [['/app','Overview',LayoutDashboard],['/app/inventory','Inventory',Pill],['/app/orders','Orders',ClipboardList],['/app/profile','Profile',Settings]],
  ADMIN: [['/app','Overview',LayoutDashboard],['/app/manage-doctors','Doctors',Stethoscope],['/app/manage-patients','Patients',Users],['/app/manage-appointments','Appointments',CalendarDays],['/app/manage-prescriptions','Prescriptions',ClipboardList],['/app/inventory','Inventory',Pill],['/app/orders','Orders',ClipboardList],['/app/labs','Lab bookings',FlaskConical],['/app/profile','Profile',Settings]],
};
const roleTitle = { PATIENT: 'Patient portal', DOCTOR: 'Doctor portal', PHARMACIST: 'Pharmacy portal', ADMIN: 'Administration' };

function Toast({ toast, onClose }) {
  useEffect(() => { if (!toast) return undefined; const timer = setTimeout(onClose, 4200); return () => clearTimeout(timer); }, [toast, onClose]);
  return toast ? <div className={`toast ${toast.type}`} role="status"><span>{toast.text}</span><button onClick={onClose} aria-label="Dismiss notification"><X size={17}/></button></div> : null;
}
function useToast() {
  const [toast, setToast] = useState(null);
  const notify = (text, type='success') => setToast({ text, type, key: Date.now() });
  return [toast, notify, () => setToast(null)];
}
function Loading({ label='Loading your information…' }) { return <div className="loading-state" role="status" aria-label={label}><div className="skeleton-row"><i/><i/><i/></div><div className="skeleton-card"><i/><i/><i/></div><span className="loading-caption"><span className="spinner"/>{label}</span></div>; }
function Empty({ title='Nothing here yet', detail='When there is something to show, it will appear here.' }) { return <div className="empty"><div className="empty-icon"><Activity size={21}/></div><strong>{title}</strong><p>{detail}</p></div>; }
function ErrorNote({ error }) { return error ? <div className="error-note" role="alert">{error}</div> : null; }
function PageTitle({ eyebrow, title, detail, action }) { return <div className="page-title"><div><span className="eyebrow">{eyebrow}</span><h1>{title}</h1>{detail&&<p>{detail}</p>}</div>{action}</div>; }
function StatCard({ label, value, hint, icon: Icon=Activity }) { return <article className="stat-card"><div className="stat-head"><span>{label}</span><span className="stat-icon"><Icon size={18}/></span></div><strong>{value ?? '—'}</strong>{hint&&<small>{hint}</small>}</article>; }
function Card({ title, action, children, className='' }) { return <section className={`card ${className}`}><div className="card-heading"><h2>{title}</h2>{action}</div>{children}</section>; }
function Table({ columns, rows, empty='No records found' }) {
  if (!rows?.length) return <Empty title={empty}/>;
  return <div className="table-wrap"><table><thead><tr>{columns.map(c=><th key={c.key}>{c.label}</th>)}</tr></thead><tbody>{rows.map((row,i)=><tr key={row.id||i}>{columns.map(c=><td key={c.key}>{c.render?c.render(row):row[c.key] ?? '—'}</td>)}</tr>)}</tbody></table></div>;
}
function Status({ value }) { return <span className={`status status-${String(value||'').toLowerCase().replaceAll('_','-').replaceAll(' ','-')}`}>{String(value||'—').replaceAll('_',' ')}</span>; }
function LabProgress({ value }) { const steps = ['BOOKED', 'SAMPLE_COLLECTED', 'REPORT_READY']; const active = steps.indexOf(value); return <ol className="lab-progress" aria-label={`Lab status: ${String(value).replaceAll('_', ' ').toLowerCase()}`}>{steps.map((step, index) => <li key={step} className={index <= active ? 'done' : ''}><span>{index < active ? '✓' : index + 1}</span><small>{['Booked', 'Sample', 'Ready'][index]}</small></li>)}</ol>; }
function Field({ label, ...props }) { return <label className="field"><span>{label}</span><input {...props}/></label>; }
function SelectField({ label, children, ...props }) { return <label className="field"><span>{label}</span><select {...props}>{children}</select></label>; }

function AuthScreen({ mode='login' }) {
  const register=mode==='register';const navigate=useNavigate();const {signIn}=useAuth();const [busy,setBusy]=useState(false);const [error,setError]=useState('');
  const [form,setForm]=useState({name:'',email:'',password:'',phone:'',role:'PATIENT'});
  const change=(key)=>(event)=>setForm(current=>({...current,[key]:event.target.value}));
  async function submit(event){event.preventDefault();setBusy(true);setError('');try{const {data}=await api.post(`/auth/${register?'register':'login'}`,register?{...form,patient:{}}:{email:form.email,password:form.password,role:form.role});signIn(data);navigate('/app');}catch(e){setError(messageFromError(e));}finally{setBusy(false);}}
  return <main className="auth-page"><section className="auth-brand"><div className="brand"><span className="brand-mark"><HeartPulse size={21}/></span><span>MediCare</span></div><div className="auth-message"><span className="eyebrow light">CARE, COORDINATED</span><h1>Better care starts with a clearer view.</h1><p>Appointments, prescriptions, pharmacy and labs in one connected place.</p><div className="auth-proof"><ShieldCheck size={17}/>Private, role-based access for every care team</div></div><div className="auth-bottom">Thoughtful tools for better care.</div></section><section className="auth-form-side"><div className="auth-form-wrap"><div className="auth-mobile-brand brand"><span className="brand-mark"><HeartPulse size={20}/></span>MediCare</div><span className="eyebrow">WELCOME TO MEDICARE</span><h2>{register?'Create your account':'Sign in to your account'}</h2><p className="muted">{register?'Your care journey, all in one place.':'Enter your details to continue to your portal.'}</p><ErrorNote error={error}/><form onSubmit={submit} className="stack-form">{register&&<Field label="Full name" value={form.name} onChange={change('name')} required minLength="2" autoComplete="name"/>}<Field label="Email address" type="email" value={form.email} onChange={change('email')} required autoComplete="email"/>{register&&<Field label="Phone number" type="tel" value={form.phone} onChange={change('phone')} required pattern="[0-9]{10}" maxLength="10" placeholder="10 digit number"/>}{!register&&<SelectField label="I am a" value={form.role} onChange={change('role')}>{roles.map(role=><option key={role} value={role}>{role[0]+role.slice(1).toLowerCase()}</option>)}</SelectField>}<Field label="Password" type="password" value={form.password} onChange={change('password')} required minLength="6" autoComplete={register?'new-password':'current-password'}/><button className="button primary full" disabled={busy}>{busy?'Please wait…':register?'Create account':'Sign in'} <span aria-hidden="true">→</span></button></form><p className="auth-switch">{register?'Already have an account?':'New to MediCare?'} <Link to={register?'/login':'/register'}>{register?'Sign in':'Create an account'}</Link></p><div className="demo-hint"><strong>Demo access</strong><span>Use the seeded accounts from README.md for each role.</span></div></div></section></main>;
}

function Guard({ children }) { const {token,user}=useAuth();const location=useLocation();return token&&user?children:<Navigate to="/login" replace state={{from:location.pathname}}/>; }
function Shell({ children, notify }) {
  const {user,signOut}=useAuth();const [open,setOpen]=useState(false);const navigate=useNavigate();const nav=navByRole[user?.role]||[];
  function logout(){signOut();navigate('/login');}
  return <div className="app-shell"><button className="mobile-menu button icon-only" onClick={()=>setOpen(v=>!v)} aria-label="Toggle navigation">{open?<X size={20}/>:<Menu size={20}/>}</button>{open&&<button className="drawer-scrim" onClick={()=>setOpen(false)} aria-label="Close navigation"/>}<aside className={`sidebar ${open?'open':''}`}><Link className="brand sidebar-brand" to="/app"><span className="brand-mark"><HeartPulse size={21}/></span><span>MediCare<small>{roleTitle[user?.role]}</small></span></Link><span className="nav-label">WORKSPACE</span><nav>{nav.map(([to,label,Icon])=><NavLink key={to} end={to==='/app'} onClick={()=>setOpen(false)} className={({isActive})=>`nav-link ${isActive?'active':''}`} to={to}><Icon size={18}/><span>{label}</span></NavLink>)}</nav><div className="sidebar-bottom"><div className="user-chip"><span className="avatar">{user?.name?.split(' ').map(n=>n[0]).slice(0,2).join('')}</span><span><strong>{user?.name}</strong><small>{user?.role?.toLowerCase()}</small></span><button className="icon-button" onClick={logout} aria-label="Sign out"><LogOut size={17}/></button></div></div></aside><div className="app-main"><header className="topbar"><div><span className="crumb">MediCare <span>/</span> {roleTitle[user?.role]}</span></div><div className="topbar-right"><span className="online-dot"/> Secure workspace <span className="top-avatar">{user?.name?.slice(0,1)}</span></div></header><main className="content">{children}</main></div></div>;
}

function PatientHome(){const [data,setData]=useState(null),[error,setError]=useState('');useEffect(()=>{api.get('/dashboard/patient').then(r=>setData(r.data)).catch(e=>setError(messageFromError(e)));},[]);if(error)return <><PageTitle eyebrow="YOUR HEALTH, IN VIEW" title="Good to see you"/><ErrorNote error={error}/></>;if(!data)return <Loading/>;return <><PageTitle eyebrow="YOUR HEALTH, IN VIEW" title="Good to see you" detail="Here’s what’s happening with your care." action={<Link className="button primary" to="/app/doctors">Find a doctor <span>→</span></Link>}/><div className="stat-grid"><StatCard label="Upcoming visits" value={data.kpis.upcomingCount} hint="Confirmed appointments" icon={CalendarDays}/><StatCard label="Prescriptions" value={data.kpis.activePrescriptions} hint="Available in your records" icon={ClipboardList}/><StatCard label="Lab reports ready" value={data.kpis.readyLabs} hint="Results available" icon={FlaskConical}/><StatCard label="Medicine spend" value={`₹${Number(data.kpis.medicineSpendMonth).toLocaleString('en-IN')}`} hint="This month" icon={Pill}/></div><div className="dashboard-grid"><Card title="Your next appointment" className="next-card">{data.nextAppointment?<><div className="appointment-doctor"><span className="doctor-avatar"><Stethoscope/></span><div><strong>{data.nextAppointment.doctor_name}</strong><small>{data.nextAppointment.specialization}</small></div></div><div className="appointment-time"><CalendarDays size={17}/>{new Date(`${data.nextAppointment.appointment_date}T00:00:00`).toLocaleDateString('en-IN',{dateStyle:'long'})}<span>{String(data.nextAppointment.slot_time).slice(0,5)}</span></div><Link to="/app/appointments" className="text-link">View appointment details →</Link></>:<Empty title="No upcoming appointments" detail="Book a visit whenever you need care."/>}</Card><Card title="Quick actions" className="quick-card"><div className="quick-grid"><Link to="/app/doctors"><Stethoscope/>Find a doctor<small>Browse care specialists</small></Link><Link to="/app/pharmacy"><Pill/>Order medicine<small>View the pharmacy</small></Link><Link to="/app/labs"><FlaskConical/>Book a lab test<small>Browse available tests</small></Link><Link to="/app/prescriptions"><ClipboardList/>My prescriptions<small>Review your care plan</small></Link></div></Card></div><Card title="Recent visits" action={<Link className="text-link" to="/app/appointments">All appointments →</Link>}><Table rows={data.recentVisits} empty="Your visit history will appear here" columns={[{key:'doctor_name',label:'Doctor'},{key:'specialization',label:'Department'},{key:'appointment_date',label:'Date',render:r=>new Date(`${r.appointment_date}T00:00:00`).toLocaleDateString('en-IN')},{key:'status',label:'Status',render:r=><Status value={r.status}/>},{key:'prescription_id',label:'Prescription',render:r=>r.prescription_id?'Available':'—'}]}/></Card></>;}

function DoctorSearch({notify}){
 const [q,setQ]=useState(''),[doctors,setDoctors]=useState([]),[loading,setLoading]=useState(true),[error,setError]=useState(''),[selected,setSelected]=useState(null),[date,setDate]=useState(''),[slots,setSlots]=useState([]),[slot,setSlot]=useState(''),[reason,setReason]=useState(''),[busy,setBusy]=useState(false);
 async function load(){setLoading(true);setError('');try{const r=await api.get('/doctors',{params:{q,limit:24}});setDoctors(r.data.data);}catch(e){setError(messageFromError(e));}finally{setLoading(false);}}
 useEffect(()=>{load();},[]);
 async function chooseDoctor(doctor){setSelected(doctor);setSlot('');setSlots([]);}
 async function loadSlots(value){setDate(value);setSlot('');if(!selected||!value)return;try{const r=await api.get(`/doctors/${selected.id}/slots`,{params:{date:value}});setSlots(r.data.slots);}catch(e){notify(messageFromError(e),'error');}}
 async function book(event){event.preventDefault();setBusy(true);try{await api.post('/appointments',{doctor_id:selected.id,appointment_date:date,slot_time:slot,reason});notify('Appointment confirmed.');setSelected(null);load();}catch(e){notify(messageFromError(e),'error');}finally{setBusy(false);}}
 return <><PageTitle eyebrow="CARE THAT FITS YOU" title="Find a doctor" detail="Search by name, specialty, or a symptom."/><form className="search-bar" onSubmit={e=>{e.preventDefault();load();}}><Search size={19}/><input value={q} onChange={e=>setQ(e.target.value)} placeholder="Search doctors, specialties, or symptoms"/><button className="button primary">Search</button></form><ErrorNote error={error}/>{loading?<Loading/>:doctors.length===0?<Empty title="No doctors found" detail="Try another name, specialty, or symptom."/>:<div className="doctor-grid">{doctors.map(d=><article className="doctor-card" key={d.id}><div className="doctor-card-top"><span className="doctor-avatar"><Stethoscope/></span><span className="rating">★ {Number(d.rating).toFixed(1)}</span></div><h2>{d.name}</h2><span className="specialty">{d.specialization}</span><div className="doctor-meta"><span>{d.experience_years} years experience</span><strong>₹{Number(d.consultation_fee).toLocaleString('en-IN')}</strong></div><p>{d.bio}</p><button className="button primary full" onClick={()=>chooseDoctor(d)}>Book appointment</button></article>)}</div>}{selected&&<div className="modal-backdrop" onClick={()=>setSelected(null)}><section className="modal" onClick={e=>e.stopPropagation()}><button className="modal-close icon-button" onClick={()=>setSelected(null)} aria-label="Close"><X/></button><span className="eyebrow">APPOINTMENT</span><h2>Book with {selected.name}</h2><p className="muted">{selected.specialization} · ₹{selected.consultation_fee}</p><form className="stack-form" onSubmit={book}><Field label="Choose a date" type="date" min={new Date().toISOString().slice(0,10)} value={date} onChange={e=>loadSlots(e.target.value)} required/><div><span className="field-label">Available times</span><div className="slot-grid">{slots.map(time=><button type="button" className={`slot ${time===slot?'selected':''}`} key={time} onClick={()=>setSlot(time)}>{time}</button>)}</div>{date&&slots.length===0&&<small className="muted">No available times on this date.</small>}</div><label className="field"><span>Reason for visit</span><textarea rows="3" value={reason} onChange={e=>setReason(e.target.value)} maxLength="2000" required/></label><button className="button primary full" disabled={!slot||busy}>{busy?'Confirming…':'Confirm appointment'}</button></form></section></div>}</>;
}

function DoctorDirectory({notify}) {
  const [rows, setRows] = useState([]);
  const [specialties, setSpecialties] = useState([]);
  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState({ specialization: '', minExp: '', minRating: '', maxFee: '', sort: 'rating' });
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0 });
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState(null);
  const [booking, setBooking] = useState(null);
  const [error, setError] = useState('');

  async function search(event, requestedPage = page) {
    event?.preventDefault();
    setLoading(true);
    setError('');
    try {
      const params = { q: query.trim(), page: requestedPage, limit: 9, sort: filters.sort };
      if (filters.specialization) params.specialization = filters.specialization;
      if (filters.minExp !== '') params.minExp = filters.minExp;
      if (filters.minRating !== '') params.minRating = filters.minRating;
      if (filters.maxFee !== '') params.maxFee = filters.maxFee;
      const result = await api.get('/doctors', { params });
      setRows(result.data.data);
      setPagination(result.data.pagination);
    } catch (e) {
      setError(messageFromError(e));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    api.get('/doctors', { params: { page: 1, limit: 50, sort: 'name' } })
      .then(result => setSpecialties([...new Set(result.data.data.map(doctor => doctor.specialization))].sort()))
      .catch(() => {});
  }, []);
  useEffect(() => { search(); }, [page, filters]);

  function updateFilter(name, value) {
    setPage(1);
    setFilters(current => ({ ...current, [name]: value }));
  }
  async function view(doctor) {
    try {
      const result = await api.get(`/doctors/${doctor.id}`);
      setProfile(result.data);
    } catch (e) {
      notify(messageFromError(e), 'error');
    }
  }

  return <>
    <PageTitle eyebrow="CARE THAT FITS YOU" title="Find a doctor" detail="Search by clinician, specialty, or symptom." />
    <form className="search-bar" onSubmit={event => { event.preventDefault(); setPage(1); search(event, 1); }}>
      <Search aria-hidden="true" />
      <input aria-label="Search doctors" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search name, specialty, or symptoms" />
      <button className="button primary">Search</button>
    </form>
    <div className="filter-chips" aria-label="Filter by specialty">
      <button type="button" className={`chip ${filters.specialization === '' ? 'selected' : ''}`} onClick={() => updateFilter('specialization', '')}>All specialties</button>
      {specialties.map(specialty => <button type="button" key={specialty} className={`chip ${filters.specialization === specialty ? 'selected' : ''}`} onClick={() => updateFilter('specialization', filters.specialization === specialty ? '' : specialty)}>{specialty}</button>)}
    </div>
    <div className="doctor-filters">
      <label className="field"><span>Sort by</span><select value={filters.sort} onChange={event => updateFilter('sort', event.target.value)}><option value="rating">Top rated</option><option value="fee_asc">Lowest fee</option><option value="experience">Most experience</option><option value="name">Name</option></select></label>
      <label className="field"><span>Minimum experience</span><input type="number" min="0" value={filters.minExp} onChange={event => updateFilter('minExp', event.target.value)} placeholder="Any" /></label>
      <label className="field"><span>Minimum rating</span><select value={filters.minRating} onChange={event => updateFilter('minRating', event.target.value)}><option value="">Any rating</option><option value="3">3+ stars</option><option value="4">4+ stars</option><option value="4.5">4.5+ stars</option></select></label>
      <label className="field"><span>Maximum fee (₹)</span><input type="number" min="0" value={filters.maxFee} onChange={event => updateFilter('maxFee', event.target.value)} placeholder="Any" /></label>
    </div>
    <ErrorNote error={error} />
    {loading ? <Loading label="Finding available doctors…" /> : rows.length === 0 ? <Empty title="No doctors found" detail="Try a wider search or clear one of the filters." /> : <>
      <p className="muted results-count">{pagination.total} {pagination.total === 1 ? 'doctor' : 'doctors'} found</p>
      <div className="doctor-grid">{rows.map(doctor => <article className="doctor-card" key={doctor.id}>
        <div className="doctor-card-top"><span className="doctor-avatar"><Stethoscope /></span><span className="rating">★ {Number(doctor.rating).toFixed(1)}</span></div>
        <h2>{doctor.name}</h2><span className="specialty">{doctor.specialization}</span>
        <div className="doctor-meta"><span>{doctor.experience_years} years experience</span><strong>₹{Number(doctor.consultation_fee).toLocaleString('en-IN')}</strong></div>
        <p>{doctor.bio}</p><div className="table-actions"><button className="button secondary small" onClick={() => view(doctor)}>View profile</button><button className="button primary small" onClick={() => setBooking(doctor)}>Book now</button></div>
      </article>)}</div>
      {pagination.pages > 1 && <nav className="pagination" aria-label="Doctor result pages"><button className="button secondary small" disabled={page <= 1} onClick={() => setPage(value => value - 1)}>Previous</button><span>Page {page} of {pagination.pages}</span><button className="button secondary small" disabled={page >= pagination.pages} onClick={() => setPage(value => value + 1)}>Next</button></nav>}
    </>}
    {profile && <div className="modal-backdrop" onClick={() => setProfile(null)}><section className="modal" onClick={event => event.stopPropagation()}><button className="modal-close icon-button" onClick={() => setProfile(null)} aria-label="Close"><X /></button><span className="eyebrow">CLINICIAN PROFILE</span><h2>{profile.doctor.name}</h2><p className="specialty">{profile.doctor.specialization} · {profile.doctor.experience_years} years</p><p>{profile.doctor.bio}</p><p className="muted">{profile.doctor.qualifications} · Consultation ₹{Number(profile.doctor.consultation_fee).toLocaleString('en-IN')}</p><Card title={`Patient reviews · ${Number(profile.doctor.rating).toFixed(1)} ★`}><div className="review-list">{profile.reviews.map((review, index) => <p key={index}><strong>{review.patient_name}</strong> · {review.rating} ★<br /><span className="muted">{review.comment || 'Shared after a completed visit'}</span></p>)}{!profile.reviews.length && <Empty title="No reviews yet" />}</div></Card></section></div>}
    {booking && <BookingDialog doctor={booking} onClose={() => setBooking(null)} notify={notify} />}
  </>;
}

function BookingDialog({ doctor, onClose, notify }) {
  const [date, setDate] = useState('');
  const [slots, setSlots] = useState([]);
  const [slot, setSlot] = useState('');
  const [busy, setBusy] = useState(false);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [confirmation, setConfirmation] = useState(null);
  const [error, setError] = useState('');
  const offDays = doctor.timings?.offDays || [];
  const selectedDay = date ? new Date(`${date}T00:00:00`).getDay() : null;
  const isOffDay = selectedDay !== null && offDays.includes(selectedDay);

  async function selectDate(value) {
    setDate(value);
    setSlot('');
    setError('');
    if (!value || offDays.includes(new Date(`${value}T00:00:00`).getDay())) {
      setSlots([]);
      return;
    }
    setLoadingSlots(true);
    try {
      const result = await api.get(`/doctors/${doctor.id}/slots`, { params: { date: value } });
      setSlots(result.data.slots);
    } catch (e) {
      setError(messageFromError(e));
    } finally {
      setLoadingSlots(false);
    }
  }
  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    const reason = new FormData(event.currentTarget).get('reason');
    try {
      const result = await api.post('/appointments', { doctor_id: doctor.id, appointment_date: date, slot_time: slot, reason });
      setConfirmation(result.data.appointment);
      notify(`Appointment confirmed · #${result.data.appointment.id}`);
    } catch (e) {
      setError(messageFromError(e));
    } finally {
      setBusy(false);
    }
  }

  return <div className="modal-backdrop"><section className="modal" aria-labelledby="booking-title">
    <button className="modal-close icon-button" onClick={onClose} aria-label="Close"><X /></button>
    {confirmation ? <div className="booking-confirmation"><span className="confirmation-mark"><CalendarDays size={23} /></span><span className="eyebrow">VISIT CONFIRMED</span><h2 id="booking-title">Your appointment is booked</h2><p>We’ve saved your visit with {doctor.name}.</p><div className="confirmation-details"><span>Confirmation ID</span><strong>MC-{confirmation.id}</strong><span>Date and time</span><strong>{new Date(`${confirmation.appointment_date}T00:00:00`).toLocaleDateString('en-IN', { dateStyle: 'long' })} · {String(confirmation.slot_time).slice(0, 5)}</strong></div><button className="button primary full" onClick={onClose}>Done</button></div> : <>
      <span className="eyebrow">APPOINTMENT</span><h2 id="booking-title">Book with {doctor.name}</h2><p className="muted">{doctor.specialization} · ₹{Number(doctor.consultation_fee).toLocaleString('en-IN')}</p>
      <ErrorNote error={error} />
      <form className="stack-form" onSubmit={submit}>
        <Field label="Choose a date" type="date" min={new Date().toISOString().slice(0, 10)} value={date} onChange={event => selectDate(event.target.value)} required />
        {isOffDay && <small className="field-hint">This doctor is unavailable on the selected day. Choose another date.</small>}
        <div><span className="field-label">Available times</span>{loadingSlots ? <div className="loading-caption"><span className="spinner" />Checking live availability…</div> : <div className="slot-grid">{slots.map(time => <button key={time} type="button" className={`slot ${time === slot ? 'selected' : ''}`} onClick={() => setSlot(time)}>{time}</button>)}</div>}{date && !loadingSlots && !isOffDay && !slots.length && <small className="muted">No times are available on this date.</small>}</div>
        <label className="field"><span>Reason for visit</span><textarea name="reason" rows="3" required maxLength="2000" /></label>
        {date && slot && <div className="booking-summary"><span>{doctor.name} · {new Date(`${date}T00:00:00`).toLocaleDateString('en-IN', { dateStyle: 'medium' })} at {slot}</span><strong>₹{Number(doctor.consultation_fee).toLocaleString('en-IN')}</strong></div>}
        <button className="button primary full" disabled={!slot || busy || isOffDay}>{busy ? 'Confirming…' : 'Confirm appointment'}</button>
      </form>
    </>}
  </section></div>;
}

function AppointmentsPage({ admin = false, notify }) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  async function load() {
    setLoading(true);
    try {
      const result = await api.get(admin ? '/admin/appointments' : '/appointments/my');
      setRows(result.data.data);
      setError('');
    } catch (e) { setError(messageFromError(e)); }
    finally { setLoading(false); }
  }
  useEffect(() => { load(); }, [admin]);
  async function changeStatus(row, status) {
    try {
      if (status === 'CANCELLED') await api.patch(`/appointments/${row.id}/cancel`);
      else await api.patch(`/appointments/${row.id}/status`, { status });
      notify(`Appointment marked ${status.toLowerCase().replace('_', ' ')}.`);
      load();
    } catch (e) { notify(messageFromError(e), 'error'); }
  }
  return <>
    <PageTitle eyebrow="VISIT PLANNING" title={admin ? 'All appointments' : 'My appointments'} detail={admin ? 'Review scheduled and completed visits.' : 'Keep track of upcoming visits and your care history.'} />
    <ErrorNote error={error} />
    {loading ? <Loading /> : <Card title="Appointments"><Table rows={rows} empty="No appointments to show" columns={[
      ...(admin ? [{ key: 'patient_name', label: 'Patient' }] : []),
      { key: 'doctor_name', label: 'Doctor' }, { key: 'specialization', label: 'Department' },
      { key: 'appointment_date', label: 'Date', render: row => new Date(`${row.appointment_date}T00:00:00`).toLocaleDateString('en-IN') },
      { key: 'slot_time', label: 'Time', render: row => String(row.slot_time).slice(0, 5) },
      { key: 'status', label: 'Status', render: row => <Status value={row.status} /> },
      { key: 'actions', label: 'Actions', render: row => row.status === 'CONFIRMED' ? <div className="table-actions">{admin && <><button className="button secondary small" onClick={() => changeStatus(row, 'COMPLETED')}>Complete</button><button className="button quiet small" onClick={() => changeStatus(row, 'NO_SHOW')}>No show</button></>}<button className="button quiet small" onClick={() => changeStatus(row, 'CANCELLED')}>Cancel</button></div> : null },
    ]} /></Card>}
  </>;
}

function MyAppointmentsPage({notify}){const [rows,setRows]=useState([]),[loading,setLoading]=useState(true),[error,setError]=useState(''),[current,setCurrent]=useState(null),[date,setDate]=useState(''),[slots,setSlots]=useState([]),[slot,setSlot]=useState('');async function load(){setLoading(true);try{const r=await api.get('/appointments/my');setRows(r.data.data);}catch(e){setError(messageFromError(e));}finally{setLoading(false);}}useEffect(()=>{load();},[]);async function cancel(id){try{await api.patch(`/appointments/${id}/cancel`);notify('Appointment cancelled.');load();}catch(e){notify(messageFromError(e),'error');}}async function setNewDate(value){setDate(value);setSlot('');if(!value||!current)return;try{const r=await api.get(`/doctors/${current.doctor_id}/slots`,{params:{date:value}});setSlots(r.data.slots);}catch(e){notify(messageFromError(e),'error');}}async function reschedule(){try{await api.patch(`/appointments/${current.id}/reschedule`,{appointment_date:date,slot_time:slot});notify('Appointment rescheduled.');setCurrent(null);load();}catch(e){notify(messageFromError(e),'error');}}return <><PageTitle eyebrow="VISIT PLANNING" title="My appointments" detail="Keep track of upcoming visits and your care history."/><ErrorNote error={error}/>{loading?<Loading/>:<Card title="Appointments"><Table rows={rows} empty="No appointments to show" columns={[{key:'doctor_name',label:'Doctor'},{key:'specialization',label:'Department'},{key:'appointment_date',label:'Date',render:r=>new Date(`${r.appointment_date}T00:00:00`).toLocaleDateString('en-IN')},{key:'slot_time',label:'Time',render:r=>String(r.slot_time).slice(0,5)},{key:'status',label:'Status',render:r=><Status value={r.status}/>},{key:'actions',label:'Actions',render:r=>r.status==='CONFIRMED'?<div className="table-actions"><button className="button quiet small" onClick={()=>cancel(r.id)}>Cancel</button><button className="button secondary small" onClick={()=>{setCurrent(r);setDate('');setSlots([]);}}>Reschedule</button></div>:null}]}/></Card>}{current&&<div className="modal-backdrop"><section className="modal"><button className="modal-close icon-button" onClick={()=>setCurrent(null)} aria-label="Close"><X/></button><span className="eyebrow">CHANGE YOUR VISIT</span><h2>Reschedule appointment</h2><p className="muted">{current.doctor_name} · {current.specialization}</p><div className="stack-form"><Field label="New date" type="date" min={new Date().toISOString().slice(0,10)} value={date} onChange={e=>setNewDate(e.target.value)} required/><div><span className="field-label">Available times</span><div className="slot-grid">{slots.map(t=><button className={`slot ${slot===t?'selected':''}`} type="button" key={t} onClick={()=>setSlot(t)}>{t}</button>)}</div>{date&&!slots.length&&<p className="muted">No slots available on that day.</p>}</div><button className="button primary full" disabled={!date||!slot} onClick={reschedule}>Confirm new time</button></div></section></div>}</>}

function PrescriptionsPage(){const [rows,setRows]=useState([]),[error,setError]=useState('');useEffect(()=>{api.get('/prescriptions/my').then(r=>setRows(r.data.data)).catch(e=>setError(messageFromError(e)));},[]);return <><PageTitle eyebrow="YOUR CARE PLAN" title="Prescriptions" detail="Review instructions from your clinicians."/><ErrorNote error={error}/>{error?null:rows.length===0?<Empty title="No prescriptions yet" detail="After a visit, your prescriptions will appear here."/>:rows.map(rx=><Card key={rx.id} title={`Dr. ${rx.doctor_name} · ${rx.specialization}`} action={<span className="muted">{new Date(rx.created_at).toLocaleDateString('en-IN')}</span>}><p>{rx.notes}</p><Table rows={rx.items} columns={[{key:'medicine_name',label:'Medicine'},{key:'dose',label:'Dose'},{key:'frequency',label:'Frequency'},{key:'duration',label:'Duration'},{key:'quantity',label:'Quantity'}]}/><button className="button secondary" onClick={()=>window.print()}>Print prescription</button></Card>)}</>}

function PharmacyPage({notify}){const [rows,setRows]=useState([]),[q,setQ]=useState(''),[cart,setCart]=useState({}),[busy,setBusy]=useState(false),[error,setError]=useState('');async function load(){try{const r=await api.get('/pharmacy/medicines',{params:{q,limit:40}});setRows(r.data.data);}catch(e){setError(messageFromError(e));}}useEffect(()=>{load();},[]);async function order(){setBusy(true);try{await api.post('/pharmacy/orders',{items:Object.entries(cart).filter(([,qty])=>qty>0).map(([medicine_id,qty])=>({medicine_id:Number(medicine_id),qty}))});setCart({});notify('Order placed.');load();}catch(e){notify(messageFromError(e),'error');}finally{setBusy(false);}}const count=Object.values(cart).reduce((a,b)=>a+b,0);return <><PageTitle eyebrow="MEDICINES, MADE SIMPLE" title="Pharmacy" detail="Browse available medicines and place an order."/><form className="search-bar" onSubmit={e=>{e.preventDefault();load();}}><Search/><input value={q} onChange={e=>setQ(e.target.value)} placeholder="Search medicines"/><button className="button primary">Search</button></form><ErrorNote error={error}/>{rows.length===0?<Empty title="No medicines found"/>:<div className="medicine-grid">{rows.map(m=><article className="medicine-card" key={m.id}><div className="medicine-card-head"><span className="medicine-icon"><Pill/></span><Status value={m.stock===0?'OUT OF STOCK':m.stock<10?'LOW STOCK':'IN STOCK'}/></div><h2>{m.name}</h2><span className="specialty">{m.category}</span><p>{m.description}</p><div className="medicine-buy"><strong>₹{Number(m.price).toFixed(2)}</strong><div className="quantity"><button disabled={!cart[m.id]} onClick={()=>setCart(c=>({...c,[m.id]:Math.max(0,(c[m.id]||0)-1)}))} aria-label="Decrease quantity">−</button><span>{cart[m.id]||0}</span><button disabled={m.stock===0||m.is_expired||cart[m.id]>=m.stock} onClick={()=>setCart(c=>({...c,[m.id]:(c[m.id]||0)+1}))} aria-label="Increase quantity">+</button></div></div></article>)}</div>}{count>0&&<div className="cart-bar"><span><strong>{count} items</strong><small>Order total ₹{Object.entries(cart).reduce((sum,[id,n])=>sum+(rows.find(m=>m.id===Number(id))?.price||0)*n,0).toFixed(2)}</small></span><button className="button primary" disabled={busy} onClick={order}>{busy?'Placing order…':'Place order'}</button></div>}</>}

function LabsPage({notify,admin=false}){const [tests,setTests]=useState([]),[bookings,setBookings]=useState([]),[error,setError]=useState('');async function load(){try{const path=admin?'/labs/bookings':'/labs/tests';const r=await api.get(path);if(admin)setBookings(r.data.data);else setTests(r.data.data);}catch(e){setError(messageFromError(e));}}useEffect(()=>{load();},[admin]);async function book(id){try{await api.post('/labs/bookings',{lab_test_id:id});notify('Lab test booked.');}catch(e){notify(messageFromError(e),'error');}}async function advance(row){const status=row.status==='BOOKED'?'SAMPLE_COLLECTED':'REPORT_READY';try{await api.patch(`/labs/bookings/${row.id}/status`,{status,report_url:status==='REPORT_READY'?`/api/labs/bookings/${row.id}/report`:undefined});notify('Booking status updated.');load();}catch(e){notify(messageFromError(e),'error');}}return <><PageTitle eyebrow="TESTING & RESULTS" title={admin?'Lab bookings':'Lab tests'} detail={admin?'Track samples and publish report summaries.':'Choose a test and follow its progress.'}/><ErrorNote error={error}/>{admin?<Card title="Bookings"><Table rows={bookings} empty="No lab bookings" columns={[{key:'patient_name',label:'Patient'},{key:'test_name',label:'Test'},{key:'booking_date',label:'Date'},{key:'status',label:'Status',render:r=><Status value={r.status}/>},{key:'action',label:'Action',render:r=>r.status!=='REPORT_READY'?<button className="button secondary small" onClick={()=>advance(r)}>Advance status</button>:<a className="text-link" href={`${import.meta.env.VITE_API_URL||'http://localhost:5000/api'}/labs/bookings/${r.id}/report`}>Report</a>}]}/></Card>:<div className="doctor-grid">{tests.map(t=><article className="doctor-card" key={t.id}><span className="doctor-avatar"><FlaskConical/></span><h2>{t.name}</h2><p>{t.description}</p><div className="doctor-meta"><strong>₹{Number(t.price).toLocaleString('en-IN')}</strong><span>{t.turnaround_hours}h turnaround</span></div><button className="button primary full" onClick={()=>book(t.id)}>Book this test</button></article>)}</div>}</>}

function DoctorHome() {
  const [rows, setRows] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [appointment, setAppointment] = useState(null);
  const [medicines, setMedicines] = useState([]);
  const [items, setItems] = useState([{ medicine_id: '', dose: '', frequency: '', duration: '', quantity: 1 }]);

  async function load() {
    setLoading(true);
    try {
      const result = await api.get('/appointments/doctor/queue');
      setRows(result.data.data);
      setError('');
    } catch (e) {
      setError(messageFromError(e));
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    load();
    api.get('/pharmacy/medicines', { params: { limit: 100 } }).then(result => setMedicines(result.data.data)).catch(() => {});
  }, []);

  async function update(row, status) {
    try {
      await api.patch(`/appointments/${row.id}/status`, { status });
      load();
    } catch (e) {
      setError(messageFromError(e));
    }
  }
  function openPrescription(row) {
    setItems([{ medicine_id: '', dose: '', frequency: '', duration: '', quantity: 1 }]);
    setAppointment(row);
  }
  function updateItem(index, field, value) {
    setItems(current => current.map((item, i) => i === index ? { ...item, [field]: value } : item));
  }
  async function prescribe(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    try {
      await api.post('/prescriptions', {
        appointment_id: appointment.id,
        notes: form.get('notes'),
        items: items.map(item => ({ ...item, medicine_id: Number(item.medicine_id), quantity: Number(item.quantity) })),
      });
      setAppointment(null);
      await load();
    } catch (e) {
      setError(messageFromError(e));
    }
  }

  return <>
    <PageTitle eyebrow="YOUR CLINIC" title="Today’s queue" detail="Your appointments, in schedule order." />
    <ErrorNote error={error} />
    <Card title="Appointments">{loading ? <Loading label="Loading today’s queue…" /> : <Table rows={rows} empty="Your queue is clear" columns={[
      { key: 'slot_time', label: 'Time', render: row => String(row.slot_time).slice(0, 5) },
      { key: 'patient_name', label: 'Patient' },
      { key: 'age', label: 'Age' },
      { key: 'reason', label: 'Reason' },
      { key: 'status', label: 'Status', render: row => <Status value={row.status} /> },
      { key: 'action', label: 'Actions', render: row => row.status === 'CONFIRMED' ? <div className="table-actions"><button className="button quiet small" onClick={() => update(row, 'NO_SHOW')}>No show</button><button className="button secondary small" onClick={() => update(row, 'COMPLETED')}>Complete</button><button className="button primary small" onClick={() => openPrescription(row)}>Write Rx</button></div> : null },
    ]} />}</Card>
    {appointment && <div className="modal-backdrop"><section className="modal" aria-labelledby="prescription-title"><button className="modal-close icon-button" onClick={() => setAppointment(null)} aria-label="Close"><X /></button><span className="eyebrow">VISIT #{appointment.id}</span><h2 id="prescription-title">Write prescription</h2><p className="muted">For {appointment.patient_name}</p><form className="stack-form" onSubmit={prescribe}>
      {items.map((item, index) => <fieldset className="prescription-item" key={index}><legend>Medicine {index + 1}</legend><SelectField label="Medicine" value={item.medicine_id} onChange={event => updateItem(index, 'medicine_id', event.target.value)} required><option value="">Choose a medicine</option>{medicines.map(medicine => <option value={medicine.id} key={medicine.id}>{medicine.name}</option>)}</SelectField><Field label="Dose" value={item.dose} onChange={event => updateItem(index, 'dose', event.target.value)} placeholder="1 tablet" required /><Field label="Frequency" value={item.frequency} onChange={event => updateItem(index, 'frequency', event.target.value)} placeholder="Twice daily" required /><Field label="Duration" value={item.duration} onChange={event => updateItem(index, 'duration', event.target.value)} placeholder="5 days" required /><Field label="Quantity" type="number" min="1" value={item.quantity} onChange={event => updateItem(index, 'quantity', event.target.value)} required />{items.length > 1 && <button type="button" className="button quiet small" onClick={() => setItems(current => current.filter((_, i) => i !== index))}>Remove medicine</button>}</fieldset>)}
      <button type="button" className="button secondary" onClick={() => setItems(current => [...current, { medicine_id: '', dose: '', frequency: '', duration: '', quantity: 1 }])}>+ Add medicine</button>
      <label className="field"><span>Clinical notes</span><textarea name="notes" rows="3" /></label><button className="button primary full">Save prescription</button>
    </form></section></div>}
  </>;
}

function OrdersPage({notify}){const [rows,setRows]=useState([]),[error,setError]=useState('');async function load(){try{const r=await api.get('/pharmacy/orders');setRows(r.data.data);}catch(e){setError(messageFromError(e));}}useEffect(()=>{load();},[]);async function status(id,next){try{await api.patch(`/pharmacy/orders/${id}/status`,{status:next});notify(next==='CANCELLED'?'Order cancelled and stock restored.':'Order marked delivered.');load();}catch(e){notify(messageFromError(e),'error');}}return <><PageTitle eyebrow="FULFILMENT" title="Medicine orders" detail="Review orders and keep patients updated."/><ErrorNote error={error}/><Card title="Orders"><Table rows={rows} empty="No orders to fulfil" columns={[...(rows.length&&rows[0].patient_name?[{key:'patient_name',label:'Patient'}]:[]),{key:'id',label:'Order'},{key:'created_at',label:'Placed',render:r=>new Date(r.created_at).toLocaleDateString('en-IN')},{key:'total_amount',label:'Total',render:r=>`₹${Number(r.total_amount).toFixed(2)}`},{key:'status',label:'Status',render:r=><Status value={r.status}/>},{key:'actions',label:'Actions',render:r=>r.status==='PENDING'?<div className="table-actions"><button className="button secondary small" onClick={()=>status(r.id,'DELIVERED')}>Fulfil</button><button className="button quiet small" onClick={()=>status(r.id,'CANCELLED')}>Cancel</button></div>:null}]}/></Card></>}

function PatientOrders(){const [rows,setRows]=useState([]),[error,setError]=useState('');useEffect(()=>{api.get('/pharmacy/orders').then(r=>setRows(r.data.data)).catch(e=>setError(messageFromError(e)));},[]);return <><PageTitle eyebrow="PHARMACY" title="Medicine orders" detail="Track orders placed through the MediCare pharmacy."/><ErrorNote error={error}/><Card title="Order history"><Table rows={rows} empty="You have not placed an order yet" columns={[{key:'id',label:'Order'},{key:'created_at',label:'Placed',render:r=>new Date(r.created_at).toLocaleDateString('en-IN')},{key:'items',label:'Items',render:r=>(r.items||[]).map(i=>`${i.medicine_name} × ${i.qty}`).join(', ')},{key:'total_amount',label:'Total',render:r=>`₹${Number(r.total_amount).toFixed(2)}`},{key:'status',label:'Status',render:r=><Status value={r.status}/>}]} /></Card></>}

function DoctorLabs({notify}){const [queue,setQueue]=useState([]),[tests,setTests]=useState([]),[error,setError]=useState('');useEffect(()=>{Promise.all([api.get('/appointments/doctor/queue'),api.get('/labs/tests')]).then(([a,t])=>{setQueue(a.data.data.filter(row=>['CONFIRMED','COMPLETED'].includes(row.status)));setTests(t.data.data);}).catch(e=>setError(messageFromError(e)));},[]);async function order(event){event.preventDefault();const form=new FormData(event.currentTarget);try{await api.post('/labs/bookings',{appointment_id:Number(form.get('appointment_id')),lab_test_id:Number(form.get('lab_test_id'))});notify('Lab test ordered for this patient.');}catch(e){notify(messageFromError(e),'error');}}return <><PageTitle eyebrow="CLINICAL WORKFLOW" title="Order a lab test" detail="Link a test to one of your active or completed visits."/><ErrorNote error={error}/><Card title="New lab order"><form className="stack-form" onSubmit={order}><SelectField label="Patient visit" name="appointment_id" required><option value="">Choose a visit</option>{queue.map(row=><option key={row.id} value={row.id}>{row.patient_name} · visit #{row.id} · {String(row.slot_time).slice(0,5)}</option>)}</SelectField><SelectField label="Test" name="lab_test_id" required><option value="">Choose a test</option>{tests.map(test=><option key={test.id} value={test.id}>{test.name} · ₹{test.price}</option>)}</SelectField><button className="button primary">Place lab order</button></form></Card></>}

function InventoryPage({ notify }) {
  const [rows, setRows] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [show, setShow] = useState(false);
  const [editing, setEditing] = useState(null);

  async function load() {
    setLoading(true);
    try {
      const result = await api.get('/pharmacy/medicines', { params: { limit: 100, includeInactive: true } });
      setRows(result.data.data);
      setError('');
    } catch (e) {
      setError(messageFromError(e));
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => { load(); }, []);

  async function save(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const payload = {
      name: form.get('name'),
      category: form.get('category'),
      price: Number(form.get('price')),
      stock: Number(form.get('stock')),
      expiry_date: form.get('expiry_date'),
      description: form.get('description'),
    };
    try {
      if (editing) await api.put(`/pharmacy/medicines/${editing.id}`, payload);
      else await api.post('/pharmacy/medicines', payload);
      notify(editing ? 'Medicine details updated.' : 'Medicine added to inventory.');
      setEditing(null);
      setShow(false);
      await load();
    } catch (e) {
      notify(messageFromError(e), 'error');
    }
  }
  async function toggle(row) {
    try {
      await api.put(`/pharmacy/medicines/${row.id}`, { is_active: !row.is_active });
      notify(row.is_active ? 'Medicine hidden from the catalog.' : 'Medicine restored to the catalog.');
      load();
    } catch (e) {
      notify(messageFromError(e), 'error');
    }
  }
  function openEdit(row) { setEditing(row); setShow(false); }
  function closeForm() { setEditing(null); setShow(false); }

  const formCard = (title, initial = {}) => <Card title={title} action={<button type="button" className="icon-button" aria-label="Close medicine form" onClick={closeForm}><X size={18} /></button>}>
    <form className="form-grid" onSubmit={save}>
      <Field label="Medicine name" name="name" defaultValue={initial.name || ''} required />
      <Field label="Category" name="category" defaultValue={initial.category || ''} required />
      <Field label="Price (₹)" name="price" type="number" min="0" step="0.01" defaultValue={initial.price ?? ''} required />
      <Field label="Stock quantity" name="stock" type="number" min="0" step="1" defaultValue={initial.stock ?? ''} required />
      <Field label="Expiry date" name="expiry_date" type="date" defaultValue={String(initial.expiry_date || '').slice(0, 10)} required />
      <Field label="Description" name="description" defaultValue={initial.description || ''} />
      <button className="button primary">{editing ? 'Save changes' : 'Add medicine'}</button>
    </form>
  </Card>;

  return <>
    <PageTitle eyebrow="STOCK & CATALOG" title="Medicine inventory" detail="Keep stock, pricing, and expiry information current." action={<button className="button primary" onClick={() => { setEditing(null); setShow(value => !value); }}>{show ? 'Close' : '+ Add medicine'}</button>} />
    <ErrorNote error={error} />
    {show && formCard('New medicine')}
    {editing && formCard(`Edit ${editing.name}`, editing)}
    <Card title="Catalog">
      {loading ? <Loading label="Loading inventory…" /> : <Table rows={rows} empty="No medicines in inventory" columns={[
        { key: 'name', label: 'Medicine' },
        { key: 'category', label: 'Category' },
        { key: 'stock', label: 'Stock', render: row => <span className={row.stock < 10 ? 'warning-text' : ''}>{row.stock}</span> },
        { key: 'price', label: 'Price', render: row => `₹${Number(row.price).toFixed(2)}` },
        { key: 'expiry_date', label: 'Expiry', render: row => <span className={row.is_expired ? 'danger-text' : ''}>{new Date(`${row.expiry_date}T00:00:00`).toLocaleDateString('en-IN')}</span> },
        { key: 'status', label: 'Status', render: row => <Status value={row.is_active ? (row.is_expired ? 'EXPIRED' : row.stock < 10 ? 'LOW STOCK' : 'ACTIVE') : 'INACTIVE'} /> },
        { key: 'actions', label: 'Actions', render: row => <div className="table-actions"><button className="button secondary small" onClick={() => openEdit(row)}>Edit</button><button className="button quiet small" onClick={() => toggle(row)}>{row.is_active ? 'Deactivate' : 'Reactivate'}</button></div> },
      ]} />}
    </Card>
  </>;
}

function AdminHome(){const [data,setData]=useState(null),[error,setError]=useState('');useEffect(()=>{api.get('/admin/overview').then(r=>setData(r.data)).catch(e=>setError(messageFromError(e)));},[]);if(error)return <><PageTitle eyebrow="OPERATIONS AT A GLANCE" title="Admin overview"/><ErrorNote error={error}/></>;if(!data)return <Loading/>;const colors=['#0f766e','#14b8a6','#5eead4','#99f6e4','#2dd4bf'];return <><PageTitle eyebrow="OPERATIONS AT A GLANCE" title="Admin overview" detail="A live view of care delivery across MediCare." action={<a className="button secondary" href={`${import.meta.env.VITE_API_URL||'http://localhost:5000/api'}/admin/export`}>Export report ↓</a>}/><div className="stat-grid"><StatCard label="Patients" value={data.kpis.totalPatients} icon={Users}/><StatCard label="Available doctors" value={data.kpis.totalDoctors} icon={Stethoscope}/><StatCard label="Today’s appointments" value={data.kpis.todayAppointments} icon={CalendarDays}/><StatCard label="Order revenue" value={`₹${Number(data.kpis.totalRevenue).toLocaleString('en-IN')}`} icon={Activity}/></div><div className="dashboard-grid"><Card title="Appointments · last 7 days"><div className="chart"><ResponsiveContainer width="100%" height="100%"><BarChart data={data.appointmentsLast7Days}><CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e8eef2"/><XAxis dataKey="date" tickFormatter={v=>new Date(`${v}T00:00:00`).toLocaleDateString('en-IN',{weekday:'short'})} axisLine={false} tickLine={false}/><YAxis allowDecimals={false} axisLine={false} tickLine={false}/><Tooltip/><Bar dataKey="appointments" fill="#0f766e" radius={[5,5,0,0]}/></BarChart></ResponsiveContainer></div></Card><Card title="Doctors by department"><div className="chart"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={data.patientsByDepartment} nameKey="department" dataKey="doctors" innerRadius={56} outerRadius={86} paddingAngle={3}>{data.patientsByDepartment.map((_,i)=><Cell key={i} fill={colors[i%colors.length]}/>)}</Pie><Tooltip/></PieChart></ResponsiveContainer></div><div className="legend">{data.patientsByDepartment.map((d,i)=><span key={d.department}><i style={{background:colors[i%colors.length]}}/>{d.department} · {d.doctors}</span>)}</div></Card></div><div className="dashboard-grid"><Card title="Latest appointments"><Table rows={data.latestAppointments.slice(0,5)} columns={[{key:'patient_name',label:'Patient'},{key:'doctor_name',label:'Doctor'},{key:'appointment_date',label:'Date'},{key:'status',label:'Status',render:r=><Status value={r.status}/>}]} /></Card><Card title="Stock & expiry alerts"><Table rows={data.lowStockMedicines} empty="No stock alerts" columns={[{key:'name',label:'Medicine'},{key:'stock',label:'Units'},{key:'expiry_date',label:'Expiry'}]}/></Card></div></>}

function ManagePeople({ type, notify }) {
  const [rows, setRows] = useState([]);
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(null);
  async function load() {
    setLoading(true);
    try {
      const result = await api.get('/admin/patients', { params: { q: query, limit: 100 } });
      setRows(result.data.data);
      setError('');
    } catch (e) { setError(messageFromError(e)); }
    finally { setLoading(false); }
  }
  useEffect(() => { load(); }, [type]);
  async function active(row) {
    try {
      await api.patch(`/admin/patients/${row.id}/active`, { is_active: !row.is_active });
      notify(`Patient account ${row.is_active ? 'deactivated' : 'reactivated'}.`);
      load();
    } catch (e) { notify(messageFromError(e), 'error'); }
  }
  async function save(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const age = form.get('age');
    try {
      await api.put(`/admin/patients/${editing.id}`, {
        age: age === '' ? null : Number(age), gender: form.get('gender') || null,
        blood_group: form.get('blood_group'), address: form.get('address'),
        allergies: form.get('allergies'), emergency_contact: form.get('emergency_contact'),
      });
      notify('Patient profile updated.');
      setEditing(null);
      load();
    } catch (e) { notify(messageFromError(e), 'error'); }
  }
  return <>
    <PageTitle eyebrow="PEOPLE & ACCESS" title="Manage patients" detail="Search patient records, update health details, and manage account access." />
    <form className="search-bar" onSubmit={event => { event.preventDefault(); load(); }}><Search /><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search by patient name or email" /><button className="button primary">Search</button></form>
    <ErrorNote error={error} />
    {editing && <Card title={`Update ${editing.name}’s health details`} action={<button className="icon-button" aria-label="Close patient editor" onClick={() => setEditing(null)}><X size={18} /></button>}><form className="form-grid" onSubmit={save}>
      <Field label="Age" name="age" type="number" min="0" max="130" defaultValue={editing.age ?? ''} />
      <SelectField label="Gender" name="gender" defaultValue={editing.gender || ''}><option value="">Not specified</option><option>Female</option><option>Male</option><option>Other</option></SelectField>
      <Field label="Blood group" name="blood_group" defaultValue={editing.blood_group || ''} />
      <Field label="Address" name="address" defaultValue={editing.address || ''} />
      <Field label="Allergies" name="allergies" defaultValue={editing.allergies || ''} />
      <Field label="Emergency contact" name="emergency_contact" defaultValue={editing.emergency_contact || ''} />
      <button className="button primary">Save patient profile</button>
    </form></Card>}
    <Card title={`Patients (${rows.length})`}>{loading ? <Loading label="Loading patient records…" /> : <Table rows={rows} empty="No patients found" columns={[
      { key: 'name', label: 'Name' }, { key: 'email', label: 'Email' }, { key: 'phone', label: 'Phone' },
      { key: 'age', label: 'Age' }, { key: 'blood_group', label: 'Blood group' },
      { key: 'created_at', label: 'Joined', render: row => new Date(row.created_at).toLocaleDateString('en-IN') },
      { key: 'status', label: 'Status', render: row => <Status value={row.is_active ? 'ACTIVE' : 'INACTIVE'} /> },
      { key: 'action', label: 'Actions', render: row => <div className="table-actions"><button className="button secondary small" onClick={() => setEditing(row)}>Edit health details</button><button className="button quiet small" onClick={() => active(row)}>{row.is_active ? 'Deactivate' : 'Reactivate'}</button></div> },
    ]} />}</Card>
  </>;
}

function ManageDoctors({ notify }) {
  const [rows, setRows] = useState([]);
  const [query, setQuery] = useState('');
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  async function load() {
    setLoading(true);
    try {
      const result = await api.get('/admin/doctors', { params: { q: query, limit: 100 } });
      setRows(result.data.data);
      setError('');
    } catch (e) { setError(messageFromError(e)); }
    finally { setLoading(false); }
  }
  useEffect(() => { load(); }, []);
  async function create(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const payload = {
      name: form.get('name'), email: form.get('email'), phone: form.get('phone'), password: form.get('password'),
      specialization: form.get('specialization'), qualifications: form.get('qualifications'),
      consultation_fee: Number(form.get('consultation_fee')), experience_years: Number(form.get('experience_years') || 0),
      bio: form.get('bio'),
      timings: { days: [1, 2, 3, 4, 5, 6], offDays: [0], start: '09:00', end: '15:00', slotMinutes: 30, breaks: ['12:00', '12:30'] },
    };
    try {
      await api.post('/admin/doctors', payload);
      notify('Doctor account created.');
      setAdding(false);
      load();
    } catch (e) { setError(messageFromError(e)); }
  }
  async function saveEdit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const timings = editing.timings || {};
    const payload = {
      name: form.get('name'), phone: form.get('phone'), specialization: form.get('specialization'),
      qualifications: form.get('qualifications'), consultation_fee: Number(form.get('consultation_fee')),
      experience_years: Number(form.get('experience_years')), bio: form.get('bio'), symptom_tags: form.get('symptom_tags'),
      timings: { ...timings, start: form.get('start'), end: form.get('end'), slotMinutes: Number(form.get('slotMinutes')) },
    };
    try {
      await api.put(`/admin/doctors/${editing.id}`, payload);
      notify('Doctor profile updated.');
      setEditing(null);
      load();
    } catch (e) { notify(messageFromError(e), 'error'); }
  }
  async function toggle(row) {
    try {
      await api.patch(`/admin/doctors/${row.id}/availability`, { is_available: !row.is_available });
      notify('Doctor availability updated.');
      load();
    } catch (e) { notify(messageFromError(e), 'error'); }
  }
  const editForm = editing && <Card title={`Edit ${editing.name}`} action={<button className="icon-button" aria-label="Close edit form" onClick={() => setEditing(null)}><X size={18} /></button>}><form className="form-grid" onSubmit={saveEdit}>
    <Field label="Full name" name="name" defaultValue={editing.name} required />
    <Field label="Email address" value={editing.email} readOnly />
    <Field label="Phone" name="phone" defaultValue={editing.phone} pattern="[0-9]{10}" required />
    <Field label="Specialization" name="specialization" defaultValue={editing.specialization} required />
    <Field label="Qualifications" name="qualifications" defaultValue={editing.qualifications} required />
    <Field label="Experience (years)" name="experience_years" type="number" min="0" defaultValue={editing.experience_years} required />
    <Field label="Consultation fee (₹)" name="consultation_fee" type="number" min="0" defaultValue={editing.consultation_fee} required />
    <Field label="Clinic opens" name="start" type="time" defaultValue={editing.timings?.start || '09:00'} required />
    <Field label="Clinic closes" name="end" type="time" defaultValue={editing.timings?.end || '15:00'} required />
    <Field label="Slot length (minutes)" name="slotMinutes" type="number" min="5" step="5" defaultValue={editing.timings?.slotMinutes || 30} required />
    <Field label="Symptoms (comma separated)" name="symptom_tags" defaultValue={editing.symptom_tags || ''} />
    <Field label="Short bio" name="bio" defaultValue={editing.bio || ''} />
    <button className="button primary">Save doctor</button>
  </form></Card>;
  return <>
    <PageTitle eyebrow="PEOPLE & ACCESS" title="Manage doctors" detail="Create clinician access, edit profiles, and manage appointment availability." action={<button className="button primary" onClick={() => { setEditing(null); setAdding(value => !value); }}>{adding ? 'Close' : '+ Add doctor'}</button>} />
    <ErrorNote error={error} />
    {adding && <Card title="Create doctor account"><form className="form-grid" onSubmit={create}><Field label="Full name" name="name" required /><Field label="Email address" name="email" type="email" required /><Field label="Phone" name="phone" pattern="[0-9]{10}" required /><Field label="Temporary password" name="password" type="password" minLength="8" required /><Field label="Specialization" name="specialization" required /><Field label="Qualifications" name="qualifications" required /><Field label="Experience (years)" name="experience_years" type="number" min="0" defaultValue="0" /><Field label="Consultation fee (₹)" name="consultation_fee" type="number" min="0" required /><Field label="Short bio" name="bio" /><button className="button primary">Create account</button></form></Card>}
    {editForm}
    <form className="search-bar" onSubmit={event => { event.preventDefault(); load(); }}><Search /><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search name, email, or specialty" /><button className="button primary">Search</button></form>
    <Card title={`Clinicians (${rows.length})`}>{loading ? <Loading label="Loading clinicians…" /> : <Table rows={rows} empty="No doctors found" columns={[
      { key: 'name', label: 'Name' }, { key: 'email', label: 'Email' }, { key: 'specialization', label: 'Department' },
      { key: 'experience_years', label: 'Experience', render: row => `${row.experience_years} years` },
      { key: 'consultation_fee', label: 'Fee', render: row => `₹${Number(row.consultation_fee).toLocaleString('en-IN')}` },
      { key: 'availability', label: 'Availability', render: row => <Status value={row.is_available ? 'AVAILABLE' : 'UNAVAILABLE'} /> },
      { key: 'action', label: 'Actions', render: row => <div className="table-actions"><button className="button secondary small" onClick={() => { setAdding(false); setEditing(row); }}>Edit</button><button className="button quiet small" onClick={() => toggle(row)}>{row.is_available ? 'Pause bookings' : 'Enable bookings'}</button></div> },
    ]} />}</Card>
  </>;
}

function AdminPrescriptions(){const [rows,setRows]=useState([]),[error,setError]=useState('');useEffect(()=>{api.get('/admin/prescriptions').then(r=>setRows(r.data.data)).catch(e=>setError(messageFromError(e)));},[]);return <><PageTitle eyebrow="CLINICAL RECORDS" title="Prescriptions" detail="Review prescription records across the organization."/><ErrorNote error={error}/><Card title="All prescriptions"><Table rows={rows} empty="No prescriptions recorded" columns={[{key:'patient_name',label:'Patient'},{key:'doctor_name',label:'Prescribing doctor'},{key:'specialization',label:'Department'},{key:'medicine_count',label:'Items'},{key:'created_at',label:'Created',render:r=>new Date(r.created_at).toLocaleDateString('en-IN')}]}/></Card></>}

function PatientLabs({notify}){const [tests,setTests]=useState([]),[bookings,setBookings]=useState([]),[error,setError]=useState('');async function load(){try{const [testResult,bookingResult]=await Promise.all([api.get('/labs/tests'),api.get('/labs/bookings')]);setTests(testResult.data.data);setBookings(bookingResult.data.data);}catch(e){setError(messageFromError(e));}}useEffect(()=>{load();},[]);async function book(id){try{await api.post('/labs/bookings',{lab_test_id:id});notify('Lab test booked.');load();}catch(e){notify(messageFromError(e),'error');}}async function report(id){try{await downloadFile(`/labs/bookings/${id}/report`,`medicare-lab-report-${id}.html`);}catch(e){notify(messageFromError(e),'error');}}return <><PageTitle eyebrow="TESTING & RESULTS" title="Lab tests" detail="Browse available tests and follow your results."/><ErrorNote error={error}/><Card title="My bookings"><Table rows={bookings} empty="Your booked tests will appear here" columns={[{key:'test_name',label:'Test'},{key:'booking_date',label:'Date'},{key:'status',label:'Progress',render:r=><LabProgress value={r.status}/>},{key:'report',label:'Result',render:r=>r.status==='REPORT_READY'?<button className="button secondary small" onClick={()=>report(r.id)}>Download</button>:'In progress'}]}/></Card><PageTitle eyebrow="AVAILABLE AT MEDICARE" title="Choose a test"/><div className="doctor-grid">{tests.map(t=><article className="doctor-card" key={t.id}><span className="doctor-avatar"><FlaskConical/></span><h2>{t.name}</h2><p>{t.description}</p><div className="doctor-meta"><strong>₹{Number(t.price).toLocaleString('en-IN')}</strong><span>{t.turnaround_hours}h turnaround</span></div><button className="button primary full" onClick={()=>book(t.id)}>Book this test</button></article>)}</div></>}

function PharmacyWithCart({notify}){const {cart,setCart,clearCart}=useCart();const [rows,setRows]=useState([]),[q,setQ]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');async function load(){try{const result=await api.get('/pharmacy/medicines',{params:{q,limit:40}});setRows(result.data.data);}catch(e){setError(messageFromError(e));}}useEffect(()=>{load();},[]);async function order(){setBusy(true);try{await api.post('/pharmacy/orders',{items:Object.entries(cart).filter(([,qty])=>qty>0).map(([medicine_id,qty])=>({medicine_id:Number(medicine_id),qty}))});clearCart();notify('Order placed.');load();}catch(e){notify(messageFromError(e),'error');}finally{setBusy(false);}}const count=Object.values(cart).reduce((sum,qty)=>sum+qty,0);return <><PageTitle eyebrow="MEDICINES, MADE SIMPLE" title="Pharmacy" detail="Browse available medicines and place an order."/><form className="search-bar" onSubmit={e=>{e.preventDefault();load();}}><Search/><input value={q} onChange={e=>setQ(e.target.value)} placeholder="Search medicines"/><button className="button primary">Search</button></form><ErrorNote error={error}/><div className="medicine-grid">{rows.map(m=><article className="medicine-card" key={m.id}><div className="medicine-card-head"><span className="medicine-icon"><Pill/></span><Status value={m.is_expired?'EXPIRED':m.stock===0?'OUT OF STOCK':m.stock<10?'LOW STOCK':'IN STOCK'}/></div><h2>{m.name}</h2><span className="specialty">{m.category}</span><p>{m.description}</p><div className="medicine-buy"><strong>₹{Number(m.price).toFixed(2)}</strong><div className="quantity"><button disabled={!cart[m.id]} onClick={()=>setCart(c=>({...c,[m.id]:Math.max(0,(c[m.id]||0)-1)}))} aria-label="Decrease quantity">−</button><span>{cart[m.id]||0}</span><button disabled={m.stock===0||m.is_expired||cart[m.id]>=m.stock} onClick={()=>setCart(c=>({...c,[m.id]:(c[m.id]||0)+1}))} aria-label="Increase quantity">+</button></div></div></article>)}</div>{!rows.length&&!error&&<Empty title="No medicines found"/>}{count>0&&<div className="cart-bar"><span><strong>{count} items</strong><small>Order total ₹{Object.entries(cart).reduce((sum,[id,qty])=>sum+(rows.find(m=>m.id===Number(id))?.price||0)*qty,0).toFixed(2)}</small></span><button className="button primary" disabled={busy} onClick={order}>{busy?'Placing order…':'Place order'}</button></div>}</>}

function AuthenticatedDownloads(){useEffect(()=>{const onClick=(event)=>{const anchor=event.target.closest('a');if(!anchor)return;const base=import.meta.env.VITE_API_URL||'http://localhost:5000/api';if(!anchor.href.startsWith(base+'/'))return;const relative=anchor.href.slice(base.length);if(!relative.startsWith('/admin/export')&&!relative.includes('/report'))return;event.preventDefault();const filename=relative.includes('admin/export')?'medicare-appointments.csv':`medicare-lab-report-${relative.match(/bookings\/(\d+)/)?.[1]||'result'}.html`;downloadFile(relative,filename).catch(()=>{});};document.addEventListener('click',onClick);return()=>document.removeEventListener('click',onClick);},[]);return null;}

function ProfilePage({notify}){const {user,updateUser}=useAuth();const [busy,setBusy]=useState(false);const patient=user.patient||{},doctor=user.doctor||{};async function save(event){event.preventDefault();setBusy(true);const f=new FormData(event.currentTarget);const payload={name:f.get('name'),phone:f.get('phone')};if(user.role==='PATIENT')payload.patient={age:f.get('age')?Number(f.get('age')):null,gender:f.get('gender')||null,blood_group:f.get('blood_group'),address:f.get('address'),allergies:f.get('allergies'),emergency_contact:f.get('emergency_contact')};if(user.role==='DOCTOR')payload.doctor={specialization:f.get('specialization'),qualifications:f.get('qualifications'),experience_years:Number(f.get('experience_years')||0),consultation_fee:Number(f.get('consultation_fee')||0),bio:f.get('bio'),symptom_tags:f.get('symptom_tags'),timings:doctor.timings};try{const r=await api.put('/profile',payload);updateUser(r.data.user);notify('Profile saved.');}catch(e){notify(messageFromError(e),'error');}finally{setBusy(false);}}async function password(event){event.preventDefault();const f=new FormData(event.currentTarget);try{await api.put('/profile/password',{currentPassword:f.get('currentPassword'),newPassword:f.get('newPassword')});event.currentTarget.reset();notify('Password updated.');}catch(e){notify(messageFromError(e),'error');}}return <><PageTitle eyebrow="YOUR ACCOUNT" title="Profile & settings" detail="Keep your account details up to date."/><div className="profile-grid"><Card title="Personal information"><form className="stack-form" onSubmit={save}><Field label="Full name" name="name" defaultValue={user.name} required/><Field label="Email address" value={user.email} readOnly/><Field label="Phone" name="phone" defaultValue={user.phone} pattern="[0-9]{10}" required/>{user.role==='PATIENT'&&<><Field label="Age" name="age" type="number" min="0" max="130" defaultValue={patient.age||''}/><SelectField label="Gender" name="gender" defaultValue={patient.gender||''}><option value="">Choose</option><option>Female</option><option>Male</option><option>Other</option></SelectField><Field label="Blood group" name="blood_group" defaultValue={patient.bloodGroup||''}/><Field label="Address" name="address" defaultValue={patient.address||''}/><Field label="Allergies" name="allergies" defaultValue={patient.allergies||''}/><Field label="Emergency contact" name="emergency_contact" defaultValue={patient.emergencyContact||''}/></>}{user.role==='DOCTOR'&&<><Field label="Specialization" name="specialization" defaultValue={doctor.specialization}/><Field label="Qualifications" name="qualifications" defaultValue={doctor.qualifications}/><Field label="Experience (years)" name="experience_years" type="number" min="0" defaultValue={doctor.experienceYears}/><Field label="Consultation fee (₹)" name="consultation_fee" type="number" min="0" defaultValue={doctor.consultationFee}/><Field label="About" name="bio" defaultValue={doctor.bio}/><Field label="Symptoms (comma separated)" name="symptom_tags" defaultValue={doctor.symptomTags}/></>}<button className="button primary" disabled={busy}>{busy?'Saving…':'Save changes'}</button></form></Card><Card title="Change password"><form className="stack-form" onSubmit={password}><Field label="Current password" name="currentPassword" type="password" required/><Field label="New password" name="newPassword" type="password" minLength="6" required/><button className="button secondary">Update password</button></form><div className="security-note"><ShieldCheck size={18}/><span>Your role permissions are enforced by the server.</span></div></Card></div></>}

function ProfileSettings({notify}){const {user,updateUser}=useAuth();const [busy,setBusy]=useState(false);const patient=user.patient||{},doctor=user.doctor||{},timings=doctor.timings||{};async function save(event){event.preventDefault();setBusy(true);const form=new FormData(event.currentTarget);const payload={name:form.get('name'),phone:form.get('phone')};if(user.role==='PATIENT')payload.patient={age:form.get('age')?Number(form.get('age')):null,gender:form.get('gender')||null,blood_group:form.get('blood_group'),address:form.get('address'),allergies:form.get('allergies'),emergency_contact:form.get('emergency_contact')};if(user.role==='DOCTOR')payload.doctor={specialization:form.get('specialization'),qualifications:form.get('qualifications'),experience_years:Number(form.get('experience_years')||0),consultation_fee:Number(form.get('consultation_fee')||0),bio:form.get('bio'),symptom_tags:form.get('symptom_tags'),timings:{...timings,start:form.get('start'),end:form.get('end'),slotMinutes:Number(form.get('slotMinutes')||30)}};try{const result=await api.put('/profile',payload);updateUser(result.data.user);notify('Profile saved.');}catch(error){notify(messageFromError(error),'error');}finally{setBusy(false);}}async function changePassword(event){event.preventDefault();const form=new FormData(event.currentTarget);try{await api.put('/profile/password',{currentPassword:form.get('currentPassword'),newPassword:form.get('newPassword')});event.currentTarget.reset();notify('Password updated.');}catch(error){notify(messageFromError(error),'error');}}return <><PageTitle eyebrow="YOUR ACCOUNT" title="Profile & settings" detail="Keep account details and care preferences up to date."/><div className="profile-grid"><Card title="Personal information"><form className="stack-form" onSubmit={save}><Field label="Full name" name="name" defaultValue={user.name} required/><Field label="Email address" value={user.email} readOnly/><Field label="Phone" name="phone" defaultValue={user.phone} pattern="[0-9]{10}" required/>{user.role==='PATIENT'&&<><Field label="Age" name="age" type="number" min="0" max="130" defaultValue={patient.age||''}/><SelectField label="Gender" name="gender" defaultValue={patient.gender||''}><option value="">Choose</option><option>Female</option><option>Male</option><option>Other</option></SelectField><Field label="Blood group" name="blood_group" defaultValue={patient.bloodGroup||''}/><Field label="Address" name="address" defaultValue={patient.address||''}/><Field label="Allergies" name="allergies" defaultValue={patient.allergies||''}/><Field label="Emergency contact" name="emergency_contact" defaultValue={patient.emergencyContact||''}/></>}{user.role==='DOCTOR'&&<><Field label="Specialization" name="specialization" defaultValue={doctor.specialization}/><Field label="Qualifications" name="qualifications" defaultValue={doctor.qualifications}/><Field label="Experience (years)" name="experience_years" type="number" min="0" defaultValue={doctor.experienceYears}/><Field label="Consultation fee (₹)" name="consultation_fee" type="number" min="0" defaultValue={doctor.consultationFee}/><Field label="Clinic opens" name="start" type="time" defaultValue={timings.start||'09:00'}/><Field label="Clinic closes" name="end" type="time" defaultValue={timings.end||'15:00'}/><Field label="Slot length (minutes)" name="slotMinutes" type="number" min="5" step="5" defaultValue={timings.slotMinutes||30}/><Field label="About" name="bio" defaultValue={doctor.bio}/><Field label="Symptoms (comma separated)" name="symptom_tags" defaultValue={doctor.symptomTags}/></>}<button className="button primary" disabled={busy}>{busy?'Saving…':'Save changes'}</button></form></Card><Card title="Change password"><form className="stack-form" onSubmit={changePassword}><Field label="Current password" name="currentPassword" type="password" required/><Field label="New password" name="newPassword" type="password" minLength="6" required/><button className="button secondary">Update password</button></form><div className="security-note"><ShieldCheck size={18}/><span>Your role permissions are enforced by the server.</span></div></Card></div></>}

function NotFound(){return <div className="not-found"><div className="empty-icon">404</div><h1>We couldn’t find that page</h1><p className="muted">The address may have changed or the page may not exist.</p><Link className="button primary" to="/app">Back to overview</Link></div>}
 function Workspace(){const {user}=useAuth();const [toast,notify,clear]=useToast();const roleRoutes=user?.role==='PATIENT'?<><Route path="doctors" element={<DoctorDirectory notify={notify}/>}/><Route path="appointments" element={<MyAppointmentsPage notify={notify}/>}/><Route path="prescriptions" element={<PrescriptionsPage/>}/><Route path="pharmacy" element={<PharmacyWithCart notify={notify}/>}/><Route path="orders" element={<PatientOrders/>}/><Route path="labs" element={<PatientLabs notify={notify}/>}/></>:user?.role==='DOCTOR'?<><Route path="queue" element={<DoctorHome/>}/><Route path="labs" element={<DoctorLabs notify={notify}/>}/></>:user?.role==='PHARMACIST'?<><Route path="inventory" element={<InventoryPage notify={notify}/>}/><Route path="orders" element={<OrdersPage notify={notify}/>}/></>:<><Route path="manage-doctors" element={<ManageDoctors notify={notify}/>}/><Route path="manage-patients" element={<ManagePeople type="patients" notify={notify}/>}/><Route path="manage-appointments" element={<AppointmentsPage admin notify={notify}/>}/><Route path="manage-prescriptions" element={<AdminPrescriptions/>}/><Route path="inventory" element={<InventoryPage notify={notify}/>}/><Route path="orders" element={<OrdersPage notify={notify}/>}/><Route path="labs" element={<LabsPage admin notify={notify}/>}/></>;return <Shell><AuthenticatedDownloads/><Routes><Route index element={user?.role==='PATIENT'?<PatientHome/>:user?.role==='ADMIN'?<AdminHome/>:user?.role==='DOCTOR'?<DoctorHome/>:<><PageTitle eyebrow="PHARMACY OPERATIONS" title="Welcome back" detail="Your inventory and orders at a glance."/><div className="quick-grid"><Link to="/app/inventory"><Pill/>Manage inventory</Link><Link to="/app/orders"><ClipboardList/>Fulfil orders</Link></div></>}/>{roleRoutes}<Route path="profile" element={<ProfileSettings notify={notify}/>}/><Route path="*" element={<NotFound/>}/></Routes><Toast toast={toast} onClose={clear}/></Shell>}

function AppRoutes(){const {token}=useAuth();return <Routes><Route path="/login" element={token?<Navigate to="/app" replace/>:<AuthScreen/>}/><Route path="/register" element={token?<Navigate to="/app" replace/>:<AuthScreen mode="register"/>}/><Route path="/" element={<Navigate to={token?'/app':'/login'} replace/>}/><Route path="/app/*" element={<Guard><Workspace/></Guard>}/><Route path="*" element={token?<NotFound/>:<Navigate to="/login" replace/>}/></Routes>;}
export default function App(){return <AuthProvider><CartProvider><AppRoutes/></CartProvider></AuthProvider>;}

