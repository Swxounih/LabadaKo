# LabadaKo

LabadaKo is a web-based laundry shop management and point-of-sale (POS) system. It replaces a paper logbook with a shared order desk: take in a bag of laundry, weigh it, price it, print a claim stub, move it through washing and pickup, and let customers check the status with their claim number.

> **Status: In development (post-v2-migration audit, 2026-12-11).** The database is now a normalized 13-table v2 schema, session login with role-gated pages is implemented, and the core order workflow, reports, and public tracking APIs work. Known regressions remain: order intake **with add-ons fails** (pricing still hardcoded), the public `/track` page currently renders blank (layout bug), and payments endpoints exist in code but are not routed. See [docs/MVP-CHECKLIST.md](docs/MVP-CHECKLIST.md) (56/102, audited) for the live progress tracker and [docs/README.md](docs/README.md) for the full documentation index.

## Implemented features

- Order intake with customer name, phone, service, weight, add-ons, rush option, upfront payment, and notes
- Server-side pricing: per-kilo rates, 3 kg minimum, add-ons, and 25% rush surcharge — ⚠️ currently hardcoded rates (DB catalog prices are served but ignored by computation; add-on orders fail — see Limitations)
- Unique claim numbers in `LS-YYYYMMDD-NNNN` format
- Status workflow: received → washing → ready → claimed (one step forward only)
- Status history and timestamps for received, ready, and claimed
- Staff dashboard with daily totals, shop pipeline, attention items, 7-day trend, and latest orders
- Orders page with search, status tabs, service/payment/rush filters, sorting, pagination, and ticket-style tiles
- Order detail drawer with progress, price breakdown, history, payment action, and claim stub printing
- Reports: sales for a custom date range, previous-period comparison, service mix, per-day detail, and an unclaimed-shelf report
- CSV export and print stylesheet for reports
- Public landing page and claim-number tracking page (no login) — tracking API works; the `/track` page UI is currently blank (layout bug, tracked in the checklist)
- Session authentication: login page, protected staff routes, bcrypt password hashes, `OWNER`/`EMPLOYEE` roles with a seeded permission matrix (enforcement on routes is still pending — any logged-in user can reach every staff endpoint)
- Normalized v2 database (13 tables): users/roles/permissions, customers, services/addons catalog, orders with FKs and price snapshots, order add-ons, status history with actor, payments schema, business settings, audit log schema
- Light and dark color schemes, responsive layout, and collapsible staff sidebar

## Technology stack

| Layer | Technology | Status |
|---|---|---|
| Frontend | React 19, Vite 8, React Router 7, Tailwind CSS 4, Lucide icons | Implemented |
| Backend | Node.js, Express 5, mysql2/promise, dotenv, cors | Implemented |
| Database | MySQL 8 (utf8mb4), no ORM | Implemented |
| Tests | Playwright auth-flow suite (`frontend/tests/`, last run passed 2026-12-11 with weak create assertions); backend `npm test` is still a placeholder; ESLint (0 errors, 1 warning) | Partial |
| Auth | Session-cookie login, bcryptjs hashes, `OWNER`/`EMPLOYEE` roles + permission matrix; route guards on staff pages/APIs | Implemented (403 enforcement, idle expiry, login rate-limiting still missing) |

## Project structure

```
LabadaKo/
├── backend/          Express API
│   ├── src/
│   │   ├── config/       MySQL pool
│   │   ├── controllers/  HTTP request/response
│   │   ├── middleware/   Validation and error handling
│   │   ├── models/       SQL data access
│   │   ├── routes/       API route modules
│   │   ├── services/     Business rules
│   │   ├── utils/        Pure pricing, status, and date helpers
│   │   └── server.js
│   └── scripts/      Database init and seed
├── database/         schema_v2.sql (13 tables) and seeds_v2.sql; v1 schema.sql/seeds.sql kept for reference
├── frontend/         React single-page app
│   ├── tests/            Playwright auth-flow suite
│   └── src/
│       ├── components/   layout, orders, and UI kit
│       ├── hooks/        API, mutation, storage, auth helpers
│       ├── pages/        Landing, Tracking, Login, Dashboard, Orders, Reports
│       ├── services/     API client
│       └── utils/        Formatting, status, and shop-date helpers
├── docs/             Project documentation
└── README.md
```

## Prerequisites

- Node.js 20 or newer (developed with Node 22) and npm 10+
- MySQL 8.0+
- Git

## Quick start

```powershell
# From the repository root
npm run install:all

# Configure the backend
Copy-Item backend/.env.example backend/.env
# Edit backend/.env with your local MySQL credentials.

# Create the database and optional sample data
npm run db:init
npm run db:seed

# Run backend (port 3000) and frontend (port 5173) together
npm run dev
```

Open <http://localhost:5173>. The Vite dev server proxies `/api` to `http://localhost:3000`.

### Environment variables

Backend (`backend/.env`):

| Variable | Purpose |
|---|---|
| `PORT` | API port (default `3000`) |
| `NODE_ENV` | `development` or `production` |
| `DB_HOST` | MySQL host |
| `DB_PORT` | MySQL port |
| `DB_USER` | MySQL user |
| `DB_PASSWORD` | MySQL password (leave blank for local no-password setups) |
| `DB_NAME` | Database name (default `labadako`) |
| `TZ_OFFSET_HOURS` | Shop timezone offset (default `8` for Manila) |
| `FRONTEND_URL` | Allowed CORS origin (default `http://localhost:5173`) |
| `SESSION_SECRET` | Session signing secret — set a long random value outside local dev (auth landed with v2) |

Frontend: no `.env` is required in development. Set `VITE_API_BASE` only if the API is not proxied at `/api`.

> Never commit a real `.env` file. Only `.env.example` belongs in the repository.

## Available scripts

| Location | Script | Purpose |
|---|---|---|
| Root | `npm run install:all` | Install frontend and backend dependencies |
| Root | `npm run dev` | Run API and Vite dev server together |
| Root | `npm run build` | Build the frontend for production |
| Root | `npm run db:init` / `npm run db:seed` | Create the v2 schema (13 tables) / seed dev data (existing v1 DB: `node backend/scripts/migrate-v2.js`) |
| Backend | `npm run dev` / `npm start` | Nodemon development / production API |
| Frontend | `npm run dev` / `npm run build` / `npm run lint` | Vite dev, production build, ESLint |

## Documentation

Start at [docs/README.md](docs/README.md). Key references:

- [Project overview](docs/01-project-overview.md)
- [MVP scope](docs/02-mvp-scope.md)
- [Functional requirements](docs/03-functional-requirements.md)
- [System architecture](docs/04-system-architecture.md)
- [Database design](docs/05-database-design.md)
- [API documentation](docs/06-api-documentation.md)
- [Authentication and authorization](docs/07-authentication-authorization.md)
- [Business processes](docs/08-business-processes.md)
- [UI/UX design](docs/09-ui-ux-design.md)
- [Testing documentation](docs/10-testing-documentation.md)
- [Deployment guide](docs/11-deployment-guide.md)
- [Future improvements](docs/12-future-improvements.md)
- [MVP checklist](docs/MVP-CHECKLIST.md)

## Current limitations

- **Authentication exists, authorization is not enforced.** Login/session/route guards work, but `requirePermission`/`requireRole` are applied to no route — any logged-in employee reaches reports and every staff endpoint. No login rate-limiting, no idle-session expiry, in-memory sessions. Close these before any public deployment.
- **Known v2 regressions (fix first):** order intake **with add-ons fails** (`400` — pricing still uses hardcoded rates and rejects DB addon objects; quotes also ignore DB prices); the public **`/track` page renders blank** (shared `PublicLayout` children/`<Outlet />` mismatch); the orders **service filter no-ops**; Dashboard latest-orders and the unclaimed report table read v1 fields and render blanks.
- **Payments table exists but is unreachable.** `POST/GET /api/orders/:id/payments` handlers were never registered as routes; orders still carry a boolean `paid` flag and the legacy mark-paid path writes no payment row. Partial payments, methods/references, and receipts are not usable yet.
- **Customer registry is dormant.** The `customers` table and model exist, but there are no endpoints/UI and intake always records walk-ins on the order.
- **No service-management screen.** Services/add-ons are stored in the DB (and served by the catalog API), but there are no admin endpoints/UI — and computation ignores DB prices until pricing is made DB-driven.
- **Dormant system tables.** `business_settings` and `audit_logs` (plus their models) are created but unused; the landing page shows hardcoded prices and no address/hours/contact details.
- **Printing uses the browser print dialog**, not a receipt printer or direct PDF download.
- **Test coverage is thin.** ESLint is clean (1 warning); a Playwright auth-flow suite exists and last ran green, but its create-order assertion is weak, there are no unit/API/component tests, no CI, and the checked-in `frontend/dist` predates v2 (rebuild before serving production).

## License

Educational project for the ELEC3 Node.js course.
