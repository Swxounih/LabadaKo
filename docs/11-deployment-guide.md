# 11 — Deployment Guide

## 11.1 Current state

**Implemented:** local development setup, database init/seed/migrate scripts (v2, 13 tables), session authentication with route guards, an Express production mode that serves the built SPA, and a Playwright auth-flow suite.

**Not implemented:** full authorization enforcement (reports role decision pending; OWNER-only routes for employees/settings *are* enforced), idle-session expiry, database backups, monitoring, and CI/CD. Login/tracking rate limiting and the production container/Railway configuration **are** implemented (see §11.5). The application should be treated as **local/staging only** until the gaps in [07-authentication-authorization.md](07-authentication-authorization.md) §7.1 are closed.

> **Do not expose this application to the public internet without understanding the remaining risks.** Login and OWNER-route enforcement exist and login/tracking are rate-limited, but reports are open to any authenticated user and sessions live in memory. Anyone who can reach the API may still read/modify orders once logged in with guessed or shared credentials.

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

# 3. Create the v2 schema with 16 tables (runs database/schema_v2.sql; incl. pickup & delivery)
#    Existing v2 database? node backend/scripts/migrate-delivery.js   (idempotent; back up first)
#    Existing v1 database? Apply schema_v2.sql first, then:
#    node backend/scripts/migrate-v2.js   (backfills from v1 columns; back up first)
npm run db:init

# 4. Optional: seed dev data — roles/permissions, owner/staff users, catalog, sample orders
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
| `SESSION_SECRET` | `dev-secret-change-in-production` | `express-session` signing secret — **must** be set to a long random value outside local dev; sessions are lost/forgeable with the default |

### Frontend environment variables

| Variable | Default | Purpose |
|---|---|---|
| `VITE_API_BASE` | `/api` | API base path; only set this when the API is not proxied |

Never commit `backend/.env` or any real credentials. Only `backend/.env.example` belongs in the repository.

## 11.4 Database initialization

| Script | Command | What it does |
|---|---|---|
| Init | `npm run db:init` | Executes `database/schema_v2.sql`; creates the database and all 13 tables + indexes |
| Seed | `npm run db:seed` | Executes `database/seeds_v2.sql`; RBAC matrix, default `owner`/`staff` users (`changeme123` — change!), catalog, sample orders |
| Migrate v1→v2 | `node backend/scripts/migrate-v2.js` | Backfills v2 fields from an existing v1 database (run after `schema_v2.sql` exists on that DB; back up first) |
| Migrate delivery | `npm run db:migrate:delivery` (from `backend/`) or `node backend/scripts/migrate-delivery.js` | Idempotently adds pickup & delivery tables/columns/settings backfill to an existing v2 DB (fresh installs already get them from `schema_v2.sql`) |

Both scripts read the same environment variables as the API. There is still **no general migration framework** — future schema changes need a reviewed versioned script, not in-place edits to `schema_v2.sql` once real data exists. The v1 files `database/schema.sql`/`seeds.sql` are retained for reference only; nothing executes them. See [05-database-design.md](05-database-design.md) §5.12.

**Automatic boot migration (pickup & delivery):** the API runs `ensureDeliverySchema()` on startup (after `ensureXenditPaymentSchema`), which idempotently checks/adds `users.phone`, the `orders` fulfillment/weighing columns and `idx_fulfillment_type`, the `business_settings` delivery columns (backfilling neutral placeholder defaults), and creates `delivery_zones`/`deliveries`/`delivery_events` (plus a placeholder Zone 1 if none exist). A failure here is logged but does not stop the server (delivery endpoints would fail). Railway deploys therefore self-migrate; manual `migrate-delivery.js` exists for local/offline use and parity with `schema_v2.sql`. Take a backup before deploying, then smoke-check `GET /api/public/info` returns zones/slots and `delivery_enabled` present.

## 11.5 Production build (implemented locally)

```powershell
npm run build
```

This runs `vite build` in `frontend/` and writes static assets to `frontend/dist`.

> `frontend/dist` is gitignored build output and was rebuilt + verified on 2026-12-11 after the fix waves. Rebuild (`npm run build`) before every production serve and spot-check `/login`, `/dashboard`, and `/orders` against the built assets — a stale dist silently serves the old app.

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

The server **refuses to boot** in production if `SESSION_SECRET` is unset, the dev default, or shorter than 32 characters.

### Railway deployment (implemented configuration)

The repo root contains `Dockerfile`, `.dockerignore`, `railway.json`, and a `docker-compose.yml` that reproduces the same topology locally for rehearsal (Railway ignores the compose file). Railway runs **two services in one project**:

| Service | Configuration |
|---|---|
| App | Built from the root `Dockerfile` (repo root directory `/`); `railway.json` sets healthcheck `/health` and restart-on-failure. Railway injects `PORT`; Railway's edge terminates HTTPS and forwards `X-Forwarded-Proto: https`, which (with `trust proxy` set) makes production `Secure` session cookies work. |
| MySQL | Deploy the **`mysql:8` image** as a service (not the one-click managed template — that starts on Hobby and doesn't survive the Trial→Free downgrade). Attach a **volume at `/var/lib/mysql` before first boot**. Env: `MYSQL_ROOT_PASSWORD`, `MYSQL_DATABASE=labadako`, `MYSQL_USER=labadako_app`, `MYSQL_PASSWORD`. Light tuning for small instances: `--innodb-buffer-pool-size=128M --performance-schema=OFF --disable-log-bin`. |

App env vars: `NODE_ENV=production`, `SESSION_SECRET` (32+ random chars), `DB_HOST` = the MySQL service's private hostname (`…railway.internal`), `DB_PORT=3306`, `DB_USER`, `DB_PASSWORD`, `DB_NAME=labadako`, `TZ_OFFSET_HOURS=8`, and `FRONTEND_URL=https://<generated domain>` (set after generating the domain, then redeploy).

**One-time database init:** for the first deploy only, override the app start command to `node backend/scripts/init-db.js && node backend/scripts/seed-db.js && node backend/src/server.js`, then revert to the Dockerfile default. Both scripts are idempotent (`IF NOT EXISTS` / `INSERT IGNORE`) and work as the least-privilege `labadako_app` user. Afterwards, **change the seeded passwords** (`owner`/`staff`, `changeme123`) immediately — the self-service password change on `PATCH /api/auth/me` / `POST /api/auth/change-password` covers this.

**Plan constraints:** the Free Trial ($5 credit/30 days) and Free plan ($5/mo usage credits) sleep services after 5–10 minutes idle (killing in-memory sessions and slowing the first request after idle — verify the wake sequence in smoke tests), cap volumes at 500 MB, and meter memory/CPU against the credits. Hobby ($5/mo) is always-on and is the fallback if credits or sleep become a problem. Monitor usage in the first week.

**Backups on Railway:** enable the MySQL service's public TCP proxy only during the backup window, run `mysqldump` from a workstation to an off-host copy, then disable the proxy. Before any schema change, take a dump; rollback is the previous Railway deployment plus the last dump.

Local rehearsal (verified 2026-12-12): `docker compose up --build -d`, `docker compose run --rm app node scripts/init-db.js`, `docker compose run --rm app node scripts/seed-db.js`, smoke-test `http://localhost:3000/health`, login, orders, and tracking. Over plain local HTTP the `Secure` session cookie is withheld by design — simulate the proxy with an `X-Forwarded-Proto: https` header to exercise the authenticated flow locally.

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

- [x] Authentication implemented — login/logout/session, bcrypt hashes, route guards (`docs/07-authentication-authorization.md`)
- [x] Authorization enforced on OWNER-only routes (`/api/employees`, `/api/settings` return 403 to staff)
- [ ] Reports role decided and enforced (currently any authenticated user); `requirePermission` applied per route
- [x] All staff API endpoints require a session (401 unauthenticated; catalog/quote/track/health public by design)
- [ ] HTTPS enabled; `Secure`, `HttpOnly`, `SameSite` cookies configured (`Secure` already follows `NODE_ENV=production`)
- [ ] `NODE_ENV=production` and error details hidden
- [ ] `FRONTEND_URL` set to the real origin
- [ ] MySQL uses a dedicated, least-privilege user
- [ ] `.env` excluded from version control and image builds
- [ ] Nightly backups configured and a restore tested
- [ ] `/health` monitored by an uptime service
- [x] Rate limiting on tracking and login (failed-login limiter + tracking-lookup limiter)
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
| Apply schema to a new DB | `npm run db:init` (v2, 16 tables incl. delivery) |
| Migrate a v1 DB to v2 | Back up, apply `schema_v2.sql` (`db:init` on that DB), then `node backend/scripts/migrate-v2.js` |
| Migrate delivery on an existing v2 DB | Back up, then `node backend/scripts/migrate-delivery.js` (or rely on boot-time `ensureDeliverySchema()`); verify `/api/public/info` |
| Seed development data | `npm run db:seed` (never on production data; change seeded passwords immediately if ever shared) |
| Rebuild frontend | `npm run build`, then restart or reload the static host |
| Inspect API errors | Reverse-proxy access logs plus process stdout/stderr |
| Back up database | `mysqldump --single-transaction labadako > labadako-YYYYMMDD.sql` |
| Restore database | `mysql labadako < labadako-YYYYMMDD.sql` (test first) |

## 11.9 Known deployment risks

1. **Authorization not fully enforced.** Any logged-in employee reaches every staff endpoint except the OWNER-only ones; login/tracking are now rate-limited, but there is no per-account lockout or auth-failure logging. See [07-authentication-authorization.md](07-authentication-authorization.md) §7.1.
2. **Reporting still flag-based.** Payments are recorded with timestamps, but reports/dashboard still derive “collected” from the `paid` flag on the order date — collections-by-payment-date is not yet attributed correctly. Receipts/refunds also don't exist yet.
3. **Timezone drift.** Daily reports depend on `TZ_OFFSET_HOURS=8`; claim prefixes use UTC. Set the server timezone deliberately and document it.
4. **Claim-number race.** Concurrent inserts can collide; the unique index returns `409` rather than corrupting data, but retries are not automatic.
5. **Partial atomicity.** Order creation is transactional, but status advances still write the order update and history insert separately — a failure between them could leave an incomplete audit trail.
6. **Browser printing only.** No receipt-printer or PDF-download integration exists.
7. **No automated backups or monitoring out of the box.** Sessions are in-memory (restart = logout for everyone; single-instance only).
8. **Pickup & delivery scope (deferred by design).** One delivery address per order; no per-leg rescheduling after creation; delivery fees are flat per zone per leg (no distance pricing); rider assignment is a single active staff user with no rider app/route/GPS; no automatic retries or customer notifications; public tracking SSE stream is in-memory/single-instance and the lookup limiter applies only to `GET /api/track/:claimNo`. Reports still attribute collections by order date and `paid` flag (delivery COD payments are recorded with timestamps but not yet attributed by payment date).
9. **Session/debug artifacts.** `cookies*.txt` session jars, `frontend/debug-login.png`, and `frontend/test-results/` are gitignored — keep them out of commits and delete local cookie jars (they contain live session cookies). Dev-DB test rows from verification (`TEST` service/add-on, Wave test customer/order) should be cleaned before any shared deployment.

## 11.10 Rollback

1. Stop the Node process.
2. Restore the previous application build (frontend assets and backend revision).
3. Restore the database from the last verified backup if a schema or data change was applied.
4. Restart and confirm `/health` plus one known order lookup.
5. Record what happened before retrying the deployment.
