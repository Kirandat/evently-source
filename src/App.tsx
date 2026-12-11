import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { BrowserRouter, Link, Navigate, Route, Routes, useNavigate, useParams } from 'react-router-dom'
import { CalendarDays, ChevronRight, Download, LayoutDashboard, LogOut, Plus, Search, Ticket, Users } from 'lucide-react'
import './App.css'

type User = { id: number; name: string; email: string } | null
type EventRow = any

async function api(path: string, options: RequestInit = {}) {
  const res = await fetch(path, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...options.headers },
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error || 'Something went wrong')
  return data
}

function Shell({ user, onLogout, children }: { user: User; onLogout: () => void; children: React.ReactNode }) {
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <Link className="brand" to="/dashboard"><span className="brand-mark">E</span><span>Evently</span></Link>
        <nav>
          <Link className="nav-link active" to="/dashboard"><LayoutDashboard size={18}/> Overview</Link>
          <Link className="nav-link" to="/events"><CalendarDays size={18}/> Events</Link>
        </nav>
        <div className="sidebar-user">
          <div className="avatar">{user?.name?.charAt(0) || 'O'}</div>
          <div><strong>{user?.name}</strong><span>{user?.email}</span></div>
          <button className="icon-btn" onClick={onLogout} title="Log out"><LogOut size={17}/></button>
        </div>
      </aside>
      <main className="main">{children}</main>
    </div>
  )
}

function AuthPage({ mode, setUser }: { mode: 'login' | 'signup'; setUser: (u: User) => void }) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const navigate = useNavigate()
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError(''); setBusy(true)
    const form = new FormData(e.currentTarget)
    const body = Object.fromEntries(form.entries())
    try {
      const u = await api(`/api/auth/${mode}`, { method: 'POST', body: JSON.stringify(body) })
      setUser(u); navigate('/dashboard')
    } catch (err: any) { setError(err.message) }
    finally { setBusy(false) }
  }
  return (
    <div className="auth-page">
      <div className="auth-visual">
        <Link className="brand light" to="/"><span className="brand-mark">E</span><span>Evently</span></Link>
        <div className="auth-copy"><span>YOUR EVENTS. YOUR COMMUNITY.</span><h1>Bring people together.</h1><p>Create beautiful event experiences and manage every registration in one place.</p></div>
      </div>
      <div className="auth-form-wrap">
        <form className="auth-form" onSubmit={submit}>
          <p className="eyebrow">{mode === 'login' ? 'WELCOME BACK' : 'GET STARTED'}</p>
          <h2>{mode === 'login' ? 'Sign in to your account' : 'Create organization account'}</h2>
          {mode === 'signup' && <label>Organization name<input name="name" placeholder="AddOn Events" required/></label>}
          <label>Email address<input name="email" type="email" placeholder="you@company.com" required defaultValue={mode === 'login' ? 'demo@evently.app' : ''}/></label>
          {mode === 'signup' && <><label>Phone<input name="phone" placeholder="+91 98765 43210"/></label><label>Description<textarea name="description" placeholder="Tell us about your organization"/></label></>}
          <label>Password<input name="password" type="password" placeholder="At least 6 characters" required defaultValue={mode === 'login' ? 'demo123' : ''}/></label>
          {error && <div className="form-error">{error}</div>}
          <button className="primary-btn full" disabled={busy}>{busy ? 'Please wait...' : mode === 'login' ? 'Sign in' : 'Create account'} <ChevronRight size={17}/></button>
          <p className="auth-switch">{mode === 'login' ? 'New to Evently?' : 'Already have an account?'} <Link to={mode === 'login' ? '/signup' : '/login'}>{mode === 'login' ? 'Create an account' : 'Sign in'}</Link></p>
        </form>
      </div>
    </div>
  )
}

function Dashboard({ user, onLogout }: { user: User; onLogout: () => void }) {
  const [data, setData] = useState<any>(null)
  useEffect(() => { api('/api/dashboard').then(setData).catch(console.error) }, [])
  return (
    <Shell user={user} onLogout={onLogout}>
      <header className="page-header"><div><p className="eyebrow">OVERVIEW</p><h1>Good to see you, {user?.name?.split(' ')[0]}</h1></div><Link className="primary-btn" to="/events/new"><Plus size={17}/> Create event</Link></header>
      {!data ? <div className="loading">Loading dashboard...</div> : <>
        <div className="stats-grid">
          <Stat label="Total events" value={data.totalEvents} icon={<CalendarDays/>}/>
          <Stat label="Active events" value={data.activeEvents} icon={<Ticket/>}/>
          <Stat label="Registrations" value={data.totalRegistrations} icon={<Users/>}/>
        </div>
        <div className="dashboard-grid">
          <section className="panel"><div className="panel-head"><div><p className="eyebrow">CALENDAR</p><h3>Upcoming events</h3></div><Link to="/events">View all</Link></div>
            {data.upcomingEvents.length ? data.upcomingEvents.map((e: EventRow) => <EventListRow key={e.id} event={e}/>) : <Empty text="No upcoming events"/>}
          </section>
          <section className="panel"><div className="panel-head"><div><p className="eyebrow">ACTIVITY</p><h3>Recent registrations</h3></div></div>
            {data.recentRegistrations.length ? data.recentRegistrations.map((r: any) => <div className="registration-row" key={r.id}><div className="avatar small">{r.full_name?.charAt(0) || '?'}</div><div><strong>{r.full_name || r.email}</strong><span>{r.event_name}</span></div><time>{new Date(r.created_at).toLocaleDateString()}</time></div>) : <Empty text="No registrations yet"/>}
          </section>
        </div>
      </>}
    </Shell>
  )
}

function Stat({ label, value, icon }: { label: string; value: number; icon: React.ReactNode }) {
  return <div className="stat-card"><div className="stat-icon">{icon}</div><div><span>{label}</span><strong>{value}</strong></div></div>
}
function Empty({ text }: { text: string }) { return <div className="empty-state"><CalendarDays/><p>{text}</p></div> }
function EventListRow({ event }: { event: EventRow }) {
  const d = event.date ? new Date(`${event.date}T12:00:00`) : null
  return <Link className="event-row" to={`/events/${event.id}`}><div className="date-box"><span>{d?.toLocaleString('en',{month:'short'}).toUpperCase()}</span><strong>{d?.getDate()}</strong></div><div className="event-row-info"><strong>{event.name}</strong><span>{event.location || event.mode}</span></div><span className={`status ${event.status}`}>{event.status}</span><ChevronRight size={17}/></Link>
}

function EventsPage({ user, onLogout }: { user: User; onLogout: () => void }) {
  const [events, setEvents] = useState<EventRow[]>([])
  useEffect(() => { api('/api/events').then(setEvents) }, [])
  return <Shell user={user} onLogout={onLogout}><header className="page-header"><div><p className="eyebrow">MANAGE</p><h1>Events</h1></div><Link className="primary-btn" to="/events/new"><Plus size={17}/> Create event</Link></header>
    <div className="panel event-table">{events.length ? events.map(e => <EventListRow key={e.id} event={e}/>) : <Empty text="Create your first event"/>}</div>
  </Shell>
}

function CreateEvent({ user, onLogout }: { user: User; onLogout: () => void }) {
  const navigate = useNavigate()
  const [error, setError] = useState('')
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); setError('')
    const body = Object.fromEntries(new FormData(e.currentTarget).entries())
    try { const event = await api('/api/events', { method: 'POST', body: JSON.stringify(body) }); navigate(`/events/${event.id}`) } catch (err: any) { setError(err.message) }
  }
  return <Shell user={user} onLogout={onLogout}><header className="page-header"><div><p className="eyebrow">NEW EVENT</p><h1>Create an event</h1></div></header>
    <form className="editor-card" onSubmit={submit}>
      <div className="form-grid">
        <label className="span-2">Event name<input name="name" placeholder="Tech Conference 2027" required/></label>
        <label>Category<select name="category"><option>Technology</option><option>Business</option><option>Education</option><option>Community</option></select></label>
        <label>Event mode<select name="mode"><option value="offline">In person</option><option value="online">Online</option></select></label>
        <label>Date<input name="date" type="date" required/></label>
        <label>Start time<input name="startTime" type="time"/></label>
        <label>End time<input name="endTime" type="time"/></label>
        <label>Venue / Location<input name="location" placeholder="Convention Center"/></label>
        <label className="span-2">Description<textarea name="description" placeholder="What is this event about?" rows={4}/></label>
        <label>Organizer<input name="organizer" placeholder="Organization or team"/></label>
        <label>Contact<input name="contact" placeholder="Email or phone"/></label>
        <label>Maximum registrations<input name="maxRegistrations" type="number" min="1"/></label>
        <label>Registration end<input name="registrationEnd" type="date"/></label>
      </div>
      {error && <div className="form-error">{error}</div>}<button className="primary-btn">Create event <ChevronRight size={17}/></button>
    </form>
  </Shell>
}

function EventEditor({ user, onLogout }: { user: User; onLogout: () => void }) {
  const { id } = useParams()
  const [event, setEvent] = useState<any>(null)
  const [tab, setTab] = useState('details')
  const [message, setMessage] = useState('')
  useEffect(() => { api(`/api/events/${id}`).then(setEvent) }, [id])
  async function save(patch: any) {
    setMessage('')
    try { const updated = await api(`/api/events/${id}`, { method:'PUT', body:JSON.stringify(patch) }); setEvent((old:any) => ({...old,...updated,tickets:old?.tickets})); setMessage('Saved successfully') } catch (err:any) { setMessage(err.message) }
  }
  async function publish(status: string) { await save({ status }); setEvent((e:any) => ({...e,status})) }
  if (!event) return <Shell user={user} onLogout={onLogout}><div className="loading">Loading event...</div></Shell>
  const sections = JSON.parse(event.page_sections || '[]')
  const fields = JSON.parse(event.form_fields || '[]')
  return <Shell user={user} onLogout={onLogout}>
    <header className="page-header editor-header"><div><p className="eyebrow">EVENT WORKSPACE</p><h1>{event.name}</h1></div><div className="header-actions">
      {event.status === 'published' && <a className="secondary-btn" href={`/event/${event.slug}`} target="_blank">Preview</a>}
      <button className={event.status === 'published' ? 'secondary-btn' : 'primary-btn'} onClick={() => publish(event.status === 'published' ? 'draft' : 'published')}>{event.status === 'published' ? 'Unpublish' : 'Publish event'}</button>
    </div></header>
    <div className="tabs">{['details','landing','form','tickets','participants'].map(t => <button key={t} className={tab===t?'active':''} onClick={()=>setTab(t)}>{t}</button>)}</div>
    {message && <div className="toast">{message}</div>}
    {tab === 'details' && <DetailsTab event={event} save={save}/>}
    {tab === 'landing' && <LandingTab event={event} sections={sections} save={save}/>}
    {tab === 'form' && <FormTab fields={fields} save={save}/>}
    {tab === 'tickets' && <TicketsTab event={event} save={save}/>}
    {tab === 'participants' && <ParticipantsTab event={event}/>}
  </Shell>
}

function DetailsTab({ event, save }: { event:any; save:(p:any)=>void }) {
  function submit(e:FormEvent<HTMLFormElement>) { e.preventDefault(); save(Object.fromEntries(new FormData(e.currentTarget).entries())) }
  return <form className="editor-card" onSubmit={submit}><div className="form-grid">
    <label className="span-2">Event name<input name="name" defaultValue={event.name} required/></label>
    <label>Category<input name="category" defaultValue={event.category}/></label>
    <label>Mode<select name="mode" defaultValue={event.mode}><option value="offline">In person</option><option value="online">Online</option></select></label>
    <label>Date<input name="date" type="date" defaultValue={event.date}/></label>
    <label>Venue / Location<input name="location" defaultValue={event.location}/></label>
    <label className="span-2">Description<textarea name="description" defaultValue={event.description} rows={5}/></label>
    <label>Organizer<input name="organizer" defaultValue={event.organizer}/></label>
    <label>Contact<input name="contact" defaultValue={event.contact}/></label>
  </div><button className="primary-btn">Save changes</button></form>
}

function LandingTab({ event, sections, save }: { event:any; sections:any[]; save:(p:any)=>void }) {
  const [items,setItems] = useState(sections.length ? sections : [
    { id:'about', title:'About the Event', body:event.description || 'Share the story of your event.' },
    { id:'venue', title:'Venue Details', body:event.location || 'Location details will appear here.' },
  ])
  const [theme,setTheme]=useState(JSON.parse(event.page_theme||'{}'))
  function add(){ setItems([...items,{id:crypto.randomUUID(),title:'New section',body:'Add your content here.'}]) }
  function move(i:number,d:number){ const n=[...items]; const j=i+d; if(j<0||j>=n.length)return; [n[i],n[j]]=[n[j],n[i]]; setItems(n) }
  return <div className="landing-grid"><section className="editor-card"><div className="panel-head"><div><p className="eyebrow">SECTIONS</p><h3>Page content</h3></div><button className="secondary-btn" onClick={add}><Plus size={16}/> Add section</button></div>
    {items.map((s,i)=><div className="section-editor" key={s.id}><div className="section-tools"><button onClick={()=>move(i,-1)}>↑</button><button onClick={()=>move(i,1)}>↓</button><button onClick={()=>setItems(items.filter((_,j)=>j!==i))}>×</button></div><input value={s.title} onChange={e=>setItems(items.map((x,j)=>j===i?{...x,title:e.target.value}:x))}/><textarea value={s.body} rows={3} onChange={e=>setItems(items.map((x,j)=>j===i?{...x,body:e.target.value}:x))}/></div>)}
    <label>Accent color<input type="color" value={theme.accent||'#6855d9'} onChange={e=>setTheme({...theme,accent:e.target.value})}/></label>
    <button className="primary-btn" onClick={()=>save({pageSections:items,pageTheme:theme})}>Save page</button>
  </section><PublicPreview event={event} sections={items} theme={theme}/></div>
}

function PublicPreview({ event, sections, theme }: { event:any;sections:any[];theme:any }) {
  return <div className="preview-card" style={{'--accent':theme.accent||'#6855d9'} as React.CSSProperties}><div className="preview-hero"><span>{event.category||'EVENT'}</span><h2>{event.name}</h2><p>{event.location||'Event venue'} · {event.date||'Date to be announced'}</p><button>Register now</button></div>{sections.map(s=><div className="preview-section" key={s.id}><h3>{s.title}</h3><p>{s.body}</p></div>)}</div>
}

function FormTab({ fields, save }: { fields:any[];save:(p:any)=>void }) {
  const [items,setItems]=useState(fields.length?fields:[{id:'fullName',label:'Full name',type:'text',required:true},{id:'email',label:'Email address',type:'email',required:true},{id:'phone',label:'Phone number',type:'phone',required:false}])
  function add(){ setItems([...items,{id:`field_${Date.now()}`,label:'Custom field',type:'text',required:false,options:''}]) }
  return <div className="editor-card"><div className="panel-head"><div><p className="eyebrow">REGISTRATION</p><h3>Form fields</h3></div><button className="secondary-btn" onClick={add}><Plus size={16}/> Add field</button></div>
    {items.map((f,i)=><div className="field-editor" key={f.id}><input value={f.label} onChange={e=>setItems(items.map((x,j)=>j===i?{...x,label:e.target.value}:x))}/><select value={f.type} onChange={e=>setItems(items.map((x,j)=>j===i?{...x,type:e.target.value}:x))}><option value="text">Short text</option><option value="textarea">Long text</option><option value="email">Email</option><option value="phone">Phone</option><option value="number">Number</option><option value="dropdown">Dropdown</option><option value="radio">Radio</option><option value="checkbox">Checkbox</option><option value="date">Date</option></select><label className="check"><input type="checkbox" checked={f.required} onChange={e=>setItems(items.map((x,j)=>j===i?{...x,required:e.target.checked}:x))}/> Required</label><button className="remove" onClick={()=>setItems(items.filter((_,j)=>j!==i))}>×</button></div>)}
    <button className="primary-btn" onClick={()=>save({formFields:items})}>Save form</button>
  </div>
}

function TicketsTab({ event,save }: { event:any;save:(p:any)=>void }) {
  const [tickets,setTickets]=useState(event.tickets?.length?event.tickets:[{name:'General',quantity:100},{name:'Student',quantity:50}])
  const [max,setMax]=useState(event.max_registrations||200)
  const [end,setEnd]=useState(event.registration_end||event.date||'')
  async function submit(){ await save({maxRegistrations:max,registrationEnd:end}); await api(`/api/events/${event.id}/tickets`,{method:'PUT',body:JSON.stringify({tickets})}) }
  return <div className="editor-card"><div className="panel-head"><div><p className="eyebrow">CAPACITY</p><h3>Ticket categories</h3></div><button className="secondary-btn" onClick={()=>setTickets([...tickets,{name:'New pass',quantity:25}])}><Plus size={16}/> Add category</button></div>
    {tickets.map((t:any,i:number)=><div className="ticket-editor" key={i}><input value={t.name} onChange={e=>setTickets(tickets.map((x:any,j:number)=>j===i?{...x,name:e.target.value}:x))}/><label>Quantity<input type="number" min="0" value={t.quantity} onChange={e=>setTickets(tickets.map((x:any,j:number)=>j===i?{...x,quantity:Number(e.target.value)}:x))}/></label><button className="remove" onClick={()=>setTickets(tickets.filter((_:any,j:number)=>j!==i))}>×</button></div>)}
    <div className="form-grid"><label>Maximum event registrations<input type="number" value={max} onChange={e=>setMax(Number(e.target.value))}/></label><label>Registration end date<input type="date" value={end} onChange={e=>setEnd(e.target.value)}/></label></div><button className="primary-btn" onClick={submit}>Save tickets</button>
  </div>
}

function ParticipantsTab({ event }: { event:any }) {
  const [rows,setRows]=useState<any[]>([])
  const [q,setQ]=useState('')
  useEffect(()=>{ api(`/api/events/${event.id}/registrations`).then(setRows) },[event.id])
  async function search(value:string){setQ(value);setRows(await api(`/api/events/${event.id}/registrations?q=${encodeURIComponent(value)}`))}
  function download(){const cols=['registration_code','full_name','email','phone','ticket_name','created_at'];const csv=[cols.join(','),...rows.map(r=>cols.map(c=>`"${String(r[c]||'').replaceAll('"','""')}"`).join(','))].join('\n');const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));a.download=`${event.slug}-participants.csv`;a.click()}
  return <div className="editor-card"><div className="panel-head"><div><p className="eyebrow">ATTENDEES</p><h3>{rows.length} participants</h3></div><button className="secondary-btn" onClick={download}><Download size={16}/> Export CSV</button></div><div className="search-box"><Search size={17}/><input value={q} onChange={e=>search(e.target.value)} placeholder="Search name, email or phone"/></div><div className="participants-table"><div className="participant-row head"><span>Participant</span><span>Ticket</span><span>Registered</span></div>{rows.map(r=><div className="participant-row" key={r.id}><div><strong>{r.full_name||'-'}</strong><span>{r.email} · {r.phone}</span></div><span>{r.ticket_name||'-'}</span><time>{new Date(r.created_at).toLocaleDateString()}</time></div>)}{!rows.length&&<Empty text="No participants found"/>}</div></div>
}

function PublicEvent() {
  const { slug } = useParams()
  const [event,setEvent]=useState<any>(null)
  const [error,setError]=useState('')
  const [success,setSuccess]=useState('')
  useEffect(()=>{api(`/api/event/${slug}`).then(setEvent).catch(e=>setError(e.message))},[slug])
  async function submit(e:FormEvent<HTMLFormElement>){
    e.preventDefault();setError('');setSuccess('')
    const form=new FormData(e.currentTarget);const values=Object.fromEntries(form.entries())
    const ticketId=Number(form.get('ticketId'))
    try{const r=await api(`/api/event/${slug}/register`,{method:'POST',body:JSON.stringify({ticketId,values})});setSuccess(r.registrationCode)}catch(err:any){setError(err.message)}
  }
  if(error&&!event)return <div className="public-status"><h1>Event unavailable</h1><p>{error}</p></div>
  if(!event)return <div className="public-status">Loading event...</div>
  const sections=JSON.parse(event.page_sections||'[]')
  const fields=JSON.parse(event.form_fields||'[]')
  const theme=JSON.parse(event.page_theme||'{}')
  return <div className="public-page" style={{'--accent':theme.accent||'#6855d9'} as React.CSSProperties}>
    <nav className="public-nav"><Link className="brand" to="/"><span className="brand-mark">E</span><span>Evently</span></Link><span>{event.organization?.name}</span></nav>
    <header className="public-hero"><div><span className="public-category">{event.category||'COMMUNITY EVENT'}</span><h1>{event.name}</h1><p>{event.description}</p><div className="event-meta"><span>📅 {event.date}</span><span>📍 {event.location||event.mode}</span></div></div></header>
    <main className="public-content"><div className="public-sections">{sections.length?sections.map((s:any)=><section key={s.id}><h2>{s.title}</h2><p>{s.body}</p></section>):<section><h2>About the Event</h2><p>{event.description}</p></section>}</div>
      <aside className="registration-card"><h2>Register for free</h2>{success?<div className="success-state"><div>✓</div><h3>You're registered!</h3><p>Your registration ID</p><strong>{success}</strong></div>:<>
        {event.registrationStopped?<div className="form-error">Registration is closed</div>:<form onSubmit={submit}><label>Ticket category<select name="ticketId" required><option value="">Choose a ticket</option>{event.tickets.map((t:any)=><option key={t.id} value={t.id} disabled={t.remaining<=0}>{t.name} — {t.remaining} remaining</option>)}</select></label>
          {(fields.length?fields:[{id:'fullName',label:'Full name',type:'text',required:true},{id:'email',label:'Email address',type:'email',required:true},{id:'phone',label:'Phone number',type:'phone',required:false}]).map((f:any)=><label key={f.id}>{f.label}{f.type==='textarea'?<textarea name={f.id} required={f.required}/>:<input name={f.id} type={f.type==='phone'?'tel':f.type==='text'?'text':f.type} required={f.required}/>}</label>)}
          {error&&<div className="form-error">{error}</div>}<button className="primary-btn full">Complete registration</button></form>}
      </>}</aside>
    </main>
  </div>
}

function Protected({ user, children }: { user:User; children:React.ReactNode }) { return user ? children : <Navigate to="/login"/> }

export default function App() {
  const [user,setUser]=useState<User>(null)
  const [loading,setLoading]=useState(true)
  useEffect(()=>{api('/api/auth/me').then(setUser).catch(()=>setUser(null)).finally(()=>setLoading(false))},[])
  async function logout(){await api('/api/auth/logout',{method:'POST'});setUser(null)}
  if(loading)return <div className="public-status">Loading...</div>
  return <BrowserRouter><Routes>
    <Route path="/" element={<Navigate to={user?'/dashboard':'/login'}/>}/>
    <Route path="/login" element={user?<Navigate to="/dashboard"/>:<AuthPage mode="login" setUser={setUser}/>}/>
    <Route path="/signup" element={user?<Navigate to="/dashboard"/>:<AuthPage mode="signup" setUser={setUser}/>}/>
    <Route path="/dashboard" element={<Protected user={user}><Dashboard user={user} onLogout={logout}/></Protected>}/>
    <Route path="/events" element={<Protected user={user}><EventsPage user={user} onLogout={logout}/></Protected>}/>
    <Route path="/events/new" element={<Protected user={user}><CreateEvent user={user} onLogout={logout}/></Protected>}/>
    <Route path="/events/:id" element={<Protected user={user}><EventEditor user={user} onLogout={logout}/></Protected>}/>
    <Route path="/event/:slug" element={<PublicEvent/>}/>
  </Routes></BrowserRouter>
}
