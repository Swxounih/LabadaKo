# 11 — Deployment Guide

## 11.1 Current state

**Implemented:** local development setup, database init/seed scripts, a production build, and an Express mode that serves the built SPA.

**Not implemented:** authentication, HTTPS termination, process management, database backups, monitoring, CI/CD, and any hosting configuration. The application should be treated as **local/staging only** until Phase 3 of [MVP-CHECKLIST.md](MVP-CHECKLIST.md) is complete.

> **Do not expose this application to the public internet.** There is no login, no authorization, and no rate limiting. Anyone who can reach the API can create, read, and modify orders.

## 11.2 Prerequisites

| Requirement | Notes |
|---|---|
| Node.js | 20 or newer (developed with Node 22) |
| npm | 10 or newer |
| MySQL | 8.0 or newer, `utf8mb4` |
| Git | To clone the repository |
| OS | Developed on Windows with PowerShell; Linux works for production |

## 11.3 Local setup (implemented)

```powershell
# 1. Install dependencies for both apps
npm run install:all

# 2. Create the backend environment file
Copy-Item backend/.env.example backend/.env
# Edit backend/.env with your MySQL credentials

# 3. Create the schema (runs database/schema.sql)
npm run db:init

# 4. Optional: insert five sample orders (development only)
npm run db:seed

# 5. Start API and Vite dev server together
npm run dev
```

| Service | URL |
|---|---|
| Frontend (Vite) | <http://localhost:5173> |
| API | <http://localhost:3000/api> |
| Health | <http://localhost:3000/health> |

Vite proxies `/api` to `http://localhost:3000`, so the frontend needs no environment file in development.

### Backend environment variables

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `3000` | API port |
| `NODE_ENV` | `development` | Enables static serving and error hiding in `production` |
| `DB_HOST` | `localhost` | MySQL host |
| `DB_PORT` | `3306` | MySQL port |
| `DB_USER` | `root` | MySQL user |
| `DB_PASSWORD` | *(empty)* | MySQL password |
| `DB_NAME` | `labadako` | Database name |
| `TZ_OFFSET_HOURS` | `8` | Shop timezone offset for daily reports and “today” |
| `FRONTEND_URL` | `http://localhost:5173` | CORS origin allowed to call the API |

### Frontend environment variables

| Variable | Default | Purpose |
|---|---|---|
| `VITE_API_BASE` | `/api` | API base path; only set this when the API is not proxied |

Never commit `backend/.env` or any real credentials. Only `backend/.env.example` belongs in the repository.

## 11.4 Database initialization

| Script | Command | What it does |
|---|---|---|
| Init | `npm run db:init` | Executes `database/schema.sql`; creates the database, tables, and indexes |
| Seed | `npm run db:seed` | Executes `database/seeds.sql`; inserts five sample orders |

Both scripts read the same environment variables as the API. `schema.sql` is written for fresh installs; there is **no migration tool**, so schema changes to an existing database require a reviewed `ALTER TABLE` script. See [05-database-design.md](05-database-design.md).

## 11.5 Production build (implemented locally)

```powershell
npm run build
```

This runs `vite build` in `frontend/` and writes static assets to `frontend/dist`.

To serve the SPA and API from one Express process:

```powershell
$env:NODE_ENV = "production"
npm start
```

When `NODE_ENV=production`, Express:

- Serves `frontend/dist` as static files.
- Returns `index.html` for any non-`/api` route (SPA fallback).
- Hides internal error messages in `500` responses.

Set `FRONTEND_URL` to the real public origin in production so CORS matches the browser’s `Origin`.

## 11.6 Recommended production topology (PLANNED)

```mermaid
flowchart LR
  U["Users"] -->|"HTTPS 443"| P["Reverse proxy<br/>(Nginx / Caddy)"]
  P -->|"static + /api"| A["Node/Express process<br/>(PM2 or systemd)"]
  P -->|"static files (optional)"| S["frontend/dist"]
  A -->|"mysql2"| D[("MySQL 8")]
  A --> L["Log files"]
  D --> B["Scheduled backups"]
```

| Concern | Recommendation | Status |
|---|---|---|
| TLS | Terminate HTTPS at the reverse proxy; redirect 80 → 443 | PLANNED |
| Process management | PM2 or a systemd unit with restart-on-failure | PLANNED |
| Static hosting | Let the proxy serve `frontend/dist`, or keep Express static serving | PARTIAL (Express works) |
| Environment | Inject secrets via the host’s secret store, not a committed file | PLANNED |
| Database | Separate user with least privilege; not `root` | PLANNED |
| Backups | Nightly `mysqldump` plus off-host copy and a restore drill | PLANNED |
| Monitoring | Uptime check on `/health`, error log alerts | PLANNED |
| Rate limiting | API-wide and stricter on `/api/track` and login | PLANNED |
| Firewall | Expose only 80/443; MySQL stays private | PLANNED |

## 11.7 Deployment checklist

Before any public deployment:

- [ ] Authentication and authorization implemented (`docs/07-authentication-authorization.md`)
- [ ] All staff API endpoints require a session
- [ ] HTTPS enabled; `Secure`, `HttpOnly`, `SameSite` cookies configured
- [ ] `NODE_ENV=production` and error details hidden
- [ ] `FRONTEND_URL` set to the real origin
- [ ] MySQL uses a dedicated, least-privilege user
- [ ] `.env` excluded from version control and image builds
- [ ] Nightly backups configured and a restore tested
- [ ] `/health` monitored by an uptime service
- [ ] Rate limiting on tracking and login
- [ ] Automated tests green (see [10-testing-documentation.md](10-testing-documentation.md))
- [ ] A staging batch of orders processed end to end
- [ ] Printed claim stubs verified on the shop’s actual paper size
- [ ] Rollback plan documented

## 11.8 Operational runbook (baseline)

| Task | Action |
|---|---|
| Start (development) | `npm run dev` |
| Start (production) | `NODE_ENV=production npm start` under PM2/systemd |
| Check health | `curl http://<host>/health` |
| Apply schema to a new DB | `npm run db:init` |
| Seed development data | `npm run db:seed` (never on production data) |
| Rebuild frontend | `npm run build`, then restart or reload the static host |
| Inspect API errors | Reverse-proxy access logs plus process stdout/stderr |
| Back up database | `mysqldump --single-transaction labadako > labadako-YYYYMMDD.sql` |
| Restore database | `mysql labadako < labadako-YYYYMMDD.sql` (test first) |

## 11.9 Known deployment risks

1. **No authentication.** The largest blocker; see the warning at the top of this document.
2. **No rate limiting.** Public tracking can be enumerated.
3. **Timezone drift.** Daily reports depend on `TZ_OFFSET_HOURS=8`; claim prefixes use UTC. Set the server timezone deliberately and document it.
4. **Claim-number race.** Concurrent inserts can collide; the unique index returns `409` rather than corrupting data, but retries are not automatic.
5. **No transaction around status updates.** A failure between the order update and the history insert could leave an incomplete audit trail.
6. **Browser printing only.** No receipt-printer or PDF-download integration exists.
7. **No automated backups or monitoring out of the box.**

## 11.10 Rollback

1. Stop the Node process.
2. Restore the previous application build (frontend assets and backend revision).
3. Restore the database from the last verified backup if a schema or data change was applied.
4. Restart and confirm `/health` plus one known order lookup.
5. Record what happened before retrying the deployment.
