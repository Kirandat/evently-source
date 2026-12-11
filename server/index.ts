import express from 'express'
import cookieParser from 'cookie-parser'
import cors from 'cors'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import initSqlJs from 'sql.js'
import crypto from 'node:crypto'
import path from 'node:path'
import fs from 'node:fs'

const app = express()
const port = Number(process.env.PORT || 3001)
const jwtSecret = process.env.JWT_SECRET || 'development-only-secret-change-me'
const dataDir = path.resolve(process.env.DATA_DIR || 'data')
fs.mkdirSync(dataDir, { recursive: true })
const dbFile = path.join(dataDir, 'event-platform.db')
const SQL = await initSqlJs({
  locateFile: (file: string) => path.resolve('node_modules/sql.js/dist', file),
})
const sqlDb = fs.existsSync(dbFile)
  ? new SQL.Database(fs.readFileSync(dbFile))
  : new SQL.Database()

const persist = () => fs.writeFileSync(dbFile, Buffer.from(sqlDb.export()))
const database = {
  pragma: (_value: string) => undefined,
  exec(sql: string) { sqlDb.run(sql); persist() },
  prepare(sql: string) {
    return {
      get(...params: unknown[]) {
        const stmt = sqlDb.prepare(sql)
        if (params.length) stmt.bind(params)
        const row = stmt.step() ? stmt.getAsObject() : undefined
        stmt.free()
        return row
      },
      all(...params: unknown[]) {
        const stmt = sqlDb.prepare(sql)
        if (params.length) stmt.bind(params)
        const rows: Record<string, unknown>[] = []
        while (stmt.step()) rows.push(stmt.getAsObject())
        stmt.free()
        return rows
      },
      run(...params: unknown[]) {
        sqlDb.run(sql, params)
        persist()
        const idResult = sqlDb.exec('SELECT last_insert_rowid() as id')
        return {
          changes: sqlDb.getRowsModified(),
          lastInsertRowid: idResult[0]?.values[0]?.[0] ?? 0,
        }
      },
    }
  },
}
const db = database

db.exec(`
  CREATE TABLE IF NOT EXISTS organizations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    phone TEXT,
    password_hash TEXT NOT NULL,
    logo TEXT,
    description TEXT,
    active INTEGER DEFAULT 1,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organization_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    slug TEXT UNIQUE NOT NULL,
    category TEXT,
    description TEXT,
    date TEXT,
    start_time TEXT,
    end_time TEXT,
    location TEXT,
    mode TEXT DEFAULT 'offline',
    organizer TEXT,
    contact TEXT,
    banner TEXT,
    logo TEXT,
    status TEXT DEFAULT 'draft',
    page_sections TEXT DEFAULT '[]',
    form_fields TEXT DEFAULT '[]',
    page_theme TEXT DEFAULT '{}',
    max_registrations INTEGER,
    registration_start TEXT,
    registration_end TEXT,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (organization_id) REFERENCES organizations(id)
  );
  CREATE TABLE IF NOT EXISTS tickets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    event_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    quantity INTEGER NOT NULL DEFAULT 0,
    price INTEGER DEFAULT 0,
    FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE
  );
  CREATE TABLE IF NOT EXISTS registrations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    event_id INTEGER NOT NULL,
    ticket_id INTEGER,
    registration_code TEXT UNIQUE NOT NULL,
    full_name TEXT,
    email TEXT,
    phone TEXT,
    fields TEXT DEFAULT '{}',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (event_id) REFERENCES events(id),
    FOREIGN KEY (ticket_id) REFERENCES tickets(id)
  );
`)

const demoPassword = bcrypt.hashSync('demo123', 10)
const demo = db.prepare('SELECT id FROM organizations WHERE email = ?').get('demo@evently.app') as { id: number } | undefined
if (!demo) {
  db.prepare(`INSERT INTO organizations (name,email,phone,password_hash,description)
    VALUES (?,?,?,?,?)`).run('AddOn Events', 'demo@evently.app', '+91 9876543210', demoPassword, 'Building memorable technology and community experiences.')
}

app.use(cors({ origin: true, credentials: true }))
app.use(express.json({ limit: '5mb' }))
app.use(cookieParser())

type AuthRequest = express.Request & { organizationId?: number }

function auth(req: AuthRequest, res: express.Response, next: express.NextFunction) {
  const token = req.cookies?.token
  if (!token) return res.status(401).json({ error: 'Please sign in' })
  try {
    const payload = jwt.verify(token, jwtSecret) as { id: number }
    req.organizationId = payload.id
    next()
  } catch {
    res.status(401).json({ error: 'Session expired' })
  }
}

function setToken(res: express.Response, id: number) {
  const token = jwt.sign({ id }, jwtSecret, { expiresIn: '7d' })
  res.cookie('token', token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  })
}

function slugify(value: string) {
  const base = value.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'event'
  let slug = base
  let n = 2
  while (db.prepare('SELECT id FROM events WHERE slug = ?').get(slug)) {
    slug = `${base}-${n++}`
  }
  return slug
}

app.post('/api/auth/signup', (req, res) => {
  const { name, email, phone, password, logo, description } = req.body
  if (!name || !email || !password || password.length < 6) {
    return res.status(400).json({ error: 'Name, email and a 6-character password are required' })
  }
  try {
    const result = db.prepare(`INSERT INTO organizations (name,email,phone,password_hash,logo,description)
      VALUES (?,?,?,?,?,?)`).run(name, email.toLowerCase().trim(), phone || '', bcrypt.hashSync(password, 10), logo || '', description || '')
    setToken(res, Number(result.lastInsertRowid))
    res.status(201).json({ id: result.lastInsertRowid, name, email })
  } catch (error: any) {
    res.status(409).json({ error: error.code === 'SQLITE_CONSTRAINT_UNIQUE' ? 'An account with this email already exists' : 'Could not create account' })
  }
})

app.post('/api/auth/login', (req, res) => {
  const { email, password } = req.body
  const org = db.prepare('SELECT * FROM organizations WHERE email = ?').get(String(email || '').trim().toLowerCase()) as any
  if (!org || !bcrypt.compareSync(String(password || ''), org.password_hash) || !org.active) {
    return res.status(401).json({ error: 'Invalid email or password' })
  }
  setToken(res, org.id)
  res.json({ id: org.id, name: org.name, email: org.email })
})

app.post('/api/auth/logout', (_req, res) => {
  res.clearCookie('token')
  res.json({ ok: true })
})

app.get('/api/auth/me', auth, (req: AuthRequest, res) => {
  const org = db.prepare('SELECT id,name,email,phone,logo,description FROM organizations WHERE id = ?').get(req.organizationId)
  res.json(org)
})

app.get('/api/dashboard', auth, (req: AuthRequest, res) => {
  const orgId = req.organizationId!
  const events = db.prepare('SELECT * FROM events WHERE organization_id = ? ORDER BY date DESC').all(orgId) as any[]
  const registrations = db.prepare(`SELECT r.*, e.name as event_name FROM registrations r
    JOIN events e ON e.id=r.event_id WHERE e.organization_id=? ORDER BY r.created_at DESC LIMIT 8`).all(orgId)
  const eventIds = events.map(e => e.id)
  const totalRegistrations = eventIds.length ? db.prepare(`SELECT COUNT(*) as count FROM registrations WHERE event_id IN (${eventIds.map(() => '?').join(',')})`).get(...eventIds) as any : { count: 0 }
  const today = new Date().toISOString().slice(0, 10)
  res.json({
    totalEvents: events.length,
    activeEvents: events.filter(e => e.status === 'published' && (!e.date || e.date >= today)).length,
    totalRegistrations: totalRegistrations.count,
    upcomingEvents: events.filter(e => e.date >= today).slice(0, 5),
    pastEvents: events.filter(e => e.date < today).slice(0, 5),
    recentRegistrations: registrations,
  })
})

app.get('/api/events', auth, (req: AuthRequest, res) => {
  res.json(db.prepare('SELECT * FROM events WHERE organization_id=? ORDER BY created_at DESC').all(req.organizationId))
})

app.post('/api/events', auth, (req: AuthRequest, res) => {
  const e = req.body
  const slug = slugify(e.name)
  const result = db.prepare(`INSERT INTO events
    (organization_id,name,slug,category,description,date,start_time,end_time,location,mode,organizer,contact,banner,logo,status,max_registrations,registration_start,registration_end)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(req.organizationId, e.name, slug, e.category || '', e.description || '', e.date || '', e.startTime || '', e.endTime || '', e.location || '', e.mode || 'offline', e.organizer || '', e.contact || '', e.banner || '', e.logo || '', 'draft', e.maxRegistrations || null, e.registrationStart || '', e.registrationEnd || '')
  const id = Number(result.lastInsertRowid)
  res.status(201).json(db.prepare('SELECT * FROM events WHERE id=?').get(id))
})

app.get('/api/events/:id', auth, (req: AuthRequest, res) => {
  const event = db.prepare('SELECT * FROM events WHERE id=? AND organization_id=?').get(req.params.id, req.organizationId)
  if (!event) return res.status(404).json({ error: 'Event not found' })
  const tickets = db.prepare('SELECT * FROM tickets WHERE event_id=? ORDER BY id').all(req.params.id)
  res.json({ ...event, tickets })
})

app.put('/api/events/:id', auth, (req: AuthRequest, res) => {
  const existing = db.prepare('SELECT * FROM events WHERE id=? AND organization_id=?').get(req.params.id, req.organizationId)
  if (!existing) return res.status(404).json({ error: 'Event not found' })
  const e = req.body
  db.prepare(`UPDATE events SET name=COALESCE(?,name),category=COALESCE(?,category),description=COALESCE(?,description),
    date=COALESCE(?,date),start_time=COALESCE(?,start_time),end_time=COALESCE(?,end_time),location=COALESCE(?,location),
    mode=COALESCE(?,mode),organizer=COALESCE(?,organizer),contact=COALESCE(?,contact),banner=COALESCE(?,banner),logo=COALESCE(?,logo),
    page_sections=COALESCE(?,page_sections),form_fields=COALESCE(?,form_fields),page_theme=COALESCE(?,page_theme),
    max_registrations=COALESCE(?,max_registrations),registration_start=COALESCE(?,registration_start),
    registration_end=COALESCE(?,registration_end),status=COALESCE(?,status) WHERE id=?`).run(
      e.name ?? null, e.category ?? null, e.description ?? null, e.date ?? null, e.startTime ?? null, e.endTime ?? null,
      e.location ?? null, e.mode ?? null, e.organizer ?? null, e.contact ?? null, e.banner ?? null, e.logo ?? null,
      e.pageSections ? JSON.stringify(e.pageSections) : null, e.formFields ? JSON.stringify(e.formFields) : null,
      e.pageTheme ? JSON.stringify(e.pageTheme) : null, e.maxRegistrations ?? null, e.registrationStart ?? null,
      e.registrationEnd ?? null, e.status ?? null, req.params.id)
  res.json(db.prepare('SELECT * FROM events WHERE id=?').get(req.params.id))
})

app.delete('/api/events/:id', auth, (req: AuthRequest, res) => {
  const result = db.prepare('DELETE FROM events WHERE id=? AND organization_id=?').run(req.params.id, req.organizationId)
  if (!result.changes) return res.status(404).json({ error: 'Event not found' })
  res.json({ ok: true })
})

app.put('/api/events/:id/tickets', auth, (req: AuthRequest, res) => {
  const existing = db.prepare('SELECT id FROM events WHERE id=? AND organization_id=?').get(req.params.id, req.organizationId)
  if (!existing) return res.status(404).json({ error: 'Event not found' })
  db.prepare('DELETE FROM tickets WHERE event_id=?').run(req.params.id)
  const insert = db.prepare('INSERT INTO tickets (event_id,name,quantity,price) VALUES (?,?,?,0)')
  for (const ticket of req.body.tickets || []) insert.run(req.params.id, ticket.name, Number(ticket.quantity || 0))
  res.json(db.prepare('SELECT * FROM tickets WHERE event_id=? ORDER BY id').all(req.params.id))
})

app.get('/api/events/:id/registrations', auth, (req: AuthRequest, res) => {
  const owned = db.prepare('SELECT id FROM events WHERE id=? AND organization_id=?').get(req.params.id, req.organizationId)
  if (!owned) return res.status(404).json({ error: 'Event not found' })
  const q = String(req.query.q || '').toLowerCase()
  const ticket = req.query.ticket ? Number(req.query.ticket) : null
  let rows = db.prepare(`SELECT r.*, t.name as ticket_name FROM registrations r
    LEFT JOIN tickets t ON t.id=r.ticket_id WHERE r.event_id=? ORDER BY r.created_at DESC`).all(req.params.id) as any[]
  if (q) rows = rows.filter(r => [r.full_name, r.email, r.phone].some(v => String(v || '').toLowerCase().includes(q)))
  if (ticket) rows = rows.filter(r => r.ticket_id === ticket)
  res.json(rows)
})

app.get('/api/event/:slug', (req, res) => {
  const event = db.prepare('SELECT * FROM events WHERE slug=? AND status=?').get(req.params.slug, 'published') as any
  if (!event) return res.status(404).json({ error: 'Event not found or unpublished' })
  const tickets = db.prepare('SELECT * FROM tickets WHERE event_id=?').all(event.id) as any[]
  const org = db.prepare('SELECT name,logo FROM organizations WHERE id=?').get(event.organization_id)
  const now = new Date()
  const total = (db.prepare('SELECT COUNT(*) as count FROM registrations WHERE event_id=?').get(event.id) as any).count
  const ticketData = tickets.map(t => ({
    ...t,
    remaining: Math.max(0, t.quantity - ((db.prepare('SELECT COUNT(*) as count FROM registrations WHERE ticket_id=?').get(t.id) as any).count)),
  }))
  const stopped = event.registration_end && now > new Date(`${event.registration_end}T23:59:59`)
  res.json({ ...event, organization: org, tickets: ticketData, totalRegistrations: total, registrationStopped: stopped })
})

app.post('/api/event/:slug/register', (req, res) => {
  const event = db.prepare('SELECT * FROM events WHERE slug=? AND status=?').get(req.params.slug, 'published') as any
  if (!event) return res.status(404).json({ error: 'Event not found or unpublished' })
  const now = new Date()
  if (event.registration_end && now > new Date(`${event.registration_end}T23:59:59`)) return res.status(400).json({ error: 'Registration has ended' })
  if (event.registration_start && now < new Date(`${event.registration_start}T00:00:00`)) return res.status(400).json({ error: 'Registration has not started yet' })
  const ticket = db.prepare('SELECT * FROM tickets WHERE id=? AND event_id=?').get(req.body.ticketId, event.id) as any
  if (!ticket) return res.status(400).json({ error: 'Please select a ticket category' })
  const ticketCount = (db.prepare('SELECT COUNT(*) as count FROM registrations WHERE ticket_id=?').get(ticket.id) as any).count
  if (ticketCount >= ticket.quantity) return res.status(400).json({ error: 'This ticket category is sold out' })
  const total = (db.prepare('SELECT COUNT(*) as count FROM registrations WHERE event_id=?').get(event.id) as any).count
  if (event.max_registrations && total >= event.max_registrations) return res.status(400).json({ error: 'Event capacity has been reached' })

  const fields = JSON.parse(event.form_fields || '[]')
  for (const field of fields) {
    if (field.required && (!req.body.values || req.body.values[field.id] === '' || req.body.values[field.id] == null)) {
      return res.status(400).json({ error: `${field.label} is required` })
    }
  }
  const code = `EVT-${crypto.randomBytes(4).toString('hex').toUpperCase()}`
  const values = req.body.values || {}
  const fullName = values.fullName || values.full_name || values.name || ''
  const email = values.email || ''
  const phone = values.phone || ''
  const result = db.prepare(`INSERT INTO registrations (event_id,ticket_id,registration_code,full_name,email,phone,fields)
    VALUES (?,?,?,?,?,?,?)`).run(event.id, ticket.id, code, fullName, email, phone, JSON.stringify(values))
  res.status(201).json({ id: result.lastInsertRowid, registrationCode: code })
})

const distDir = path.resolve('dist')
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir))
  app.use((req, res, next) => {
    if (req.method === 'GET' && req.accepts('html')) return res.sendFile(path.join(distDir, 'index.html'))
    next()
  })
}

app.listen(port, () => console.log(`Event platform server listening on http://localhost:${port}`))
