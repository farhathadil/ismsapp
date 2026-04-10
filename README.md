# ISMS Implementation Tracker

Production-ready ISMS tracker built for the April 2026 application design document.

## Stack

- Frontend: React 18, TypeScript, Vite, Tailwind CSS, Recharts
- Backend: Node.js 20, Express, TypeScript, PostgreSQL, node-cron
- Auth: JWT access + refresh tokens, bcrypt password hashing
- Storage: Local evidence files under `/opt/isms-tracker/uploads`
- Runtime: PM2 + Nginx

## Workspace Layout

- `frontend/` React application, built output in `frontend/dist`
- `backend/` Express API, migrations, seeds, and `.env`
- `data.json` source task seed input
- `ecosystem.config.cjs` PM2 process definition

## Key Features

- Role-based access for Admin, IS Officer, Team Member, and Auditor
- 119 seeded implementation tasks across 23 policy areas and 5 phases
- Dashboard KPIs, phase progress bars, policy area summary, overdue panel, and my tasks widget
- Task list filtering and inline status updates
- Two-panel task detail view with comments, evidence uploads, evidence review, and full change history
- Evidence explorer and report export endpoints for XLSX and PDF
- Nightly overdue scheduler, 14-day due reminders, and weekly digest email jobs

## Default Accounts

- `admin`
- `ummu`
- `shahu`
- `farzad`
- `aleef`
- `auditor`

All seeded accounts start with `ISMSteam2026!` and must change password on first login.
