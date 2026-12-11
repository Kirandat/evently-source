# Evently - Event Management & Registration Platform

A full-stack event platform for organizations to create, publish, and manage free event registrations.

## Tech stack

- React 19 + TypeScript + Vite for a responsive single-page UI
- Express + TypeScript for REST APIs
- SQLite via sql.js for a portable, dependency-free relational database
- JWT authentication stored in an HTTP-only cookie
- bcrypt for password hashing

SQLite was chosen because it is zero-configuration, relational, and suitable for a focused demo or small deployment.

## Local setup

```bash
npm install
cp .env.example .env
npm run dev:all
```

Open http://localhost:5173. The API runs at http://localhost:3001.

For a production-style build:

```bash
npm run build
npm run dev:server
```

The Express server serves the built `dist` directory when `dist` exists.

## Demo account

- Email: `demo@evently.app`
- Password: `demo123`

## Core features

- Organization signup, login, logout, and session authentication
- Organization-owned event CRUD and dashboard statistics
- Event details and landing-page section editor with live preview
- Dynamic registration fields
- Ticket categories, capacity, and registration date limits
- Published public event URLs
- Public registration and unique registration IDs
- Participant search and CSV export

## Database schema

- `organizations`: organization accounts
- `events`: event details, publishing state, landing page JSON, form JSON, and limits
- `tickets`: event ticket categories and quantities
- `registrations`: participant submissions and selected ticket

Relationships:

```text
organizations 1 ─── * events 1 ─── * tickets
                         │
                         └─── * registrations * ─── 1 tickets
```

The SQLite database is created automatically at `data/event-platform.db`.

## Assumptions

- Registrations are free and do not require payment.
- Email confirmation is represented as a confirmation state; no external email provider is configured.
- Landing-page media URLs can be supplied in the event details, while local upload storage is not included.
- One demo organization account is seeded automatically.

## Completed and skipped

Completed: organization auth, dashboard, event CRUD, page builder, dynamic form, tickets/capacity, publishing, public registration, participant management, search, CSV export, responsive UI.

Not included: platform admin, QR tickets, drag-and-drop, external email provider, file uploads, and analytics charts.
