# LabadaKo

LabadaKo is a web-based laundry shop management and point-of-sale (POS) system. It replaces a paper logbook with a shared order desk: take in a bag of laundry, weigh it, price it, print a claim stub, move it through washing and pickup, and let customers check the status with their claim number.

> **Status: In development (v2 migration + management modules + fix waves, 2026-12-11).** A normalized 13-table schema, session login with OWNER-enforced routes, management pages (Customers, Employees, Services, Settings), DB-driven pricing, and end-to-end payment recording (partial/full, overpay-protected) are implemented and live-verified. Remaining gaps: reports still derive collections from the `paid` flag, no receipts/refunds, landing-page prices/shop info are hardcoded, and session hardening (idle expiry) is pending; login/tracking rate limiting and the Railway deployment configuration are implemented. See [docs/MVP-CHECKLIST.md](docs/MVP-CHECKLIST.md) (77/102, audited) for the live progress tracker and [docs/README.md](docs/README.md) for the full documentation index.

## Implemented features

- Order intake with customer name, phone, service, weight, add-ons, rush option, upfront payment, and notes
- Server-side **DB-driven** pricing: catalog per-kilo rates, per-service minimum kg, flat/percent add-ons, and 25% rush surcharge (unit-tested)
- Unique claim numbers in `LS-YYYYMMDD-NNNN` format
- Status workflow: received → washing → ready → claimed (one step forward only)
- Status history and timestamps for received, ready, and claimed
- Staff dashboard with daily totals, shop pipeline, attention items, 7-day trend, and latest orders
- Orders page with search, status tabs, service/payment/rush filters, sorting, pagination, and ticket-style tiles
- Order detail drawer with progress, price breakdown, history, payment action, and claim stub printing
- Reports: sales for a custom date range, previous-period comparison, service mix, per-day detail, and an unclaimed-shelf report
- CSV export and print stylesheet for reports
- Public landing page and claim-number tracking page (no login) — tracking API works; the `/track` page UI is currently blank (layout bug, tracked in the checklist)
- Session authentication: login page, protected staff routes, bcrypt password hashes, `OWNER`/`EMPLOYEE` roles with a seeded permission matrix; employees/settings routes are OWNER-enforced (`403`) in API + UI
- Management modules: Customers (search/create/edit + intake linking/dupe warning), Employees (create/search/edit/deactivate), Services & Add-ons (tabs, flat/percent, active toggles), Settings (shop info, 7-day hours, timezone/currency), and payment recording with partial-payment balance + history in the order drawer
- Xendit e-wallet payments (branch `feat/xendit-ewallet-payment`): staff-show QR at intake (upfront) and pickup (balance) for GCash, Maya, and QRPh (scannable from GCash/Maya/MariBank); settled only via verified Xendit webhook or server-side reconciliation poll, with a test-mode simulator for localhost demos. Setup: [docs/XENDIT-SETUP.md](docs/XENDIT-SETUP.md)
- Normalized v2 database (13 tables): users/roles/permissions, customers, services/addons catalog, orders with FKs and price snapshots, order add-ons, status history with actor, payments schema, business settings, audit log schema
- Light and dark color schemes, responsive layout, and collapsible staff sidebar

## Technology stack

| Layer | Technology | Status |
|---|---|---|
| Frontend | React 19, Vite 8, React Router 7, Tailwind CSS 4, Lucide icons | Implemented |
| Backend | Node.js, Express 5, mysql2/promise, dotenv, cors | Implemented |
| Database | MySQL 8 (utf8mb4), no ORM | Implemented |
| Tests | Backend pricing unit tests (10 passing, `node --test`); Playwright auth-flow suite (last run passed 2026-12-11, weak create assertions); ESLint (0 errors, 1 warning); production build verified | Partial |
| Auth | Session-cookie login, bcryptjs hashes, `OWNER`/`EMPLOYEE` roles + permission matrix; guards on staff pages/APIs; OWNER-only enforcement on employees/settings | Implemented (reports role decision and idle expiry still missing; login/tracking rate-limited) |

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
| `XENDIT_SECRET_KEY` | Xendit secret key (test business for demos) — server-only, see docs/XENDIT-SETUP.md |
| `XENDIT_MODE` | `test` or `live` (enables test-mode simulate; blank = infer from key) |
| `XENDIT_WEBHOOK_TOKEN` | Xendit Payments webhook callback token (`x-callback-token` verification) |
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

- **Authorization is only partially enforced.** Employees/settings are OWNER-only (`403`), but reports are open to any authenticated user (role decision pending) and `requirePermission` is unapplied. Login/tracking rate limiting is in place; still no idle-session expiry, in-memory sessions. Close these before any public deployment.
- **Reporting still derives “collected” from the `paid` flag.** Payments are recorded with timestamps (partial/full, overpay-protected), but reports/dashboard don't yet attribute collections by payment date.
- **No payment receipts or refunds.** Recording exists end-to-end; the claim stub is not a transaction receipt.
- **Public site lags the data.** Landing prices are hardcoded (can drift from DB catalog prices) and shop address/hours/contact — though maintainable in Settings — are not displayed publicly. Duplicate-customer detection is phone-exact only.
- **Audit log table is unused.** `audit_logs` exists but nothing writes to it; attribution rides on `changed_by`/status history. Employee contact fields (email/phone) don't exist.
- **Printing uses the browser print dialog**, not a receipt printer or direct PDF download.
- **Test coverage is thin.** Pricing unit tests and a Playwright auth suite exist; no API/component tests, no CI, responsive/print QA is v1-era stale, and its create-order assertion is weak. ESLint is clean (1 warning) and the production build was re-verified — rebuild `dist/` before every release.

## License

Educational project for the ELEC3 Node.js course.
