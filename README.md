# LabadaKo

LabadaKo is a web-based laundry shop management and point-of-sale (POS) system. It replaces a paper logbook with a shared order desk: take in a bag of laundry (drop-off, pickup, or doorstep delivery), weigh it, price it, print a claim stub, move it through washing and pickup/delivery, collect full payment, and let customers check the status with their claim number.

> **Status: In development (v2 + pickup & delivery, 2026-12-21).** A normalized 17-table schema, session login with OWNER-enforced routes, management pages (Customers, Employees, Services, Settings, Profile), DB-driven pricing, full-settlement payments, Xendit QR e-wallet payments, and pickup & delivery (doorstep weighing, COD, live tracking) are implemented. Remaining gaps: reports still derive collections from the `paid` flag, no receipts/refunds/voids, `audit_logs` is unused, idle session expiry is pending, and the browser walkthrough / Playwright delivery e2e / Railway smoke checks are not done. See [docs/MVP-CHECKLIST.md](docs/MVP-CHECKLIST.md) (last reviewed 2026-12-18) for the live progress tracker and [docs/README.md](docs/README.md) for the full documentation index.

## Implemented features

- Order intake with walk-in customer or linked customer record, service, fulfillment type (drop-off, pickup, delivery, pickup + delivery), weight, add-ons, rush option, upfront payment, and notes
- Server-side **DB-driven** pricing: catalog per-kilo rates, per-service minimum kg, flat/percent add-ons, and 25% rush surcharge, with `/api/quote` and `/api/change` helpers (unit-tested)
- Unique claim numbers in `LS-YYYYMMDD-NNNN` format and a printable claim stub with a QR code (scannable from the Orders page)
- Status workflow: received → washing → ready → claimed (one step forward only), with status history and received/ready/claimed timestamps
- Full-settlement payments: no partial payments; upfront payment is recorded atomically with order creation, tendered amount and change are server-computed, and claiming is blocked until recorded payments cover the total
- Xendit e-wallet payments for GCash, Maya, and QRPh via staff-shown QR: a pending `payment_attempts` row is separate from `payments`, settled only by a token-verified webhook or server-side reconciliation poll (idempotent transaction), with a test-mode simulator for QRPh. Setup: [docs/XENDIT-SETUP.md](docs/XENDIT-SETUP.md)
- Pickup & delivery: barangay-based delivery zones with flat per-leg fees, scheduled date/time slots from Settings, per-leg lifecycle (scheduled → assigned → out_for_delivery → delivered, plus failed/cancelled/re-assign), doorstep weigh-in for price-pending pickup orders, and COD collection on return delivery
- Live updates over Server-Sent Events (SSE): staff order drawer and public tracking page receive status, payment, and delivery updates without refresh
- Public landing page driven by live catalog and shop-info endpoints (services, prices, add-ons, hours, delivery coverage), claim-number tracking page with delivery progress and rider details, and a payment-result page
- PSGC address picker (backend-proxied directory with TTL cache) for shop address, customer addresses, delivery municipality, and delivery zones
- Staff dashboard with daily totals, shop pipeline, attention items, 7-day trend, and latest orders
- Orders page with search, status tabs, service/payment/rush filters, sorting, pagination, QR scan, and ticket-style tiles
- Order detail drawer with progress, price breakdown, history, payment action, delivery-leg controls, payment QR modal, and claim stub printing
- Reports: sales for a custom date range, previous-period comparison, service mix, per-day detail, delivery fees, pending weigh-ins, CSV export, print stylesheet, and an unclaimed-shelf report
- Management modules: Customers (search/create/edit + intake linking + duplicate-phone warning), Employees (create/search/edit/deactivate, roles), Services & Add-ons (flat/percent, active toggles), Settings (shop info, 7-day hours, timezone/currency, delivery config and zones), and Profile (self-service details and password)
- Session authentication: login page, protected staff routes, bcrypt password hashes, `OWNER`/`EMPLOYEE` roles with a seeded permission matrix; employees, settings, and delivery-zone admin routes are OWNER-enforced (`403`) in API + UI
- Login and tracking rate limiting, secure session cookie and `SESSION_SECRET` guard in production
- Normalized v2 database (17 tables): auth (roles, permissions, role_permissions, users), customers, services/addons catalog, orders with FKs and price snapshots, order add-ons, status history with actor, payments and payment attempts, delivery zones/deliveries/delivery events, business settings, audit log schema
- Light and dark color schemes, responsive layout, and collapsible staff sidebar

## Technology stack

| Layer | Technology | Status |
|---|---|---|
| Frontend | React 19, Vite 8, React Router 7, Tailwind CSS 4, Lucide icons, `@zxing/library` QR scanning, `react-qr-code` | Implemented |
| Backend | Node.js, Express 5, mysql2/promise, express-session, express-rate-limit, dotenv, cors | Implemented |
| Database | MySQL 8 (utf8mb4), no ORM; idempotent boot-time schema checks for Xendit, delivery, and address columns | Implemented |
| Realtime | Server-Sent Events via an in-memory EventEmitter hub (single process) | Implemented |
| Integrations | Xendit Payments API (payment requests, webhook, reconciliation) and PSGC address directory proxy | Implemented (Xendit needs test/live keys) |
| Tests | 61 backend unit tests passing (`npm test`, covers pricing, order filters, delivery, geo/PSGC, Xendit); Playwright auth-flow suite (last verified 2026-12-11; delivery e2e pending); ESLint clean (1 warning) and production build verified 2026-12-11 | Partial |
| Auth | Session-cookie login, bcryptjs hashes, `OWNER`/`EMPLOYEE` roles + permission matrix; guards on staff pages/APIs; OWNER-only enforcement on employees/settings/delivery zones; login/tracking rate limiting | Implemented (reports role decision and idle expiry still missing) |

## Project structure

```
LabadaKo/
├── backend/          Express API
│   ├── scripts/          Database init, seed, and migration scripts
│   ├── src/
│   │   ├── config/       MySQL pool and idempotent schema-ensure helpers
│   │   ├── controllers/  HTTP request/response (orders, deliveries, payments, reports, ...)
│   │   ├── middleware/   Auth, rate limits, validation, error handling
│   │   ├── models/       Parameterized SQL data access
│   │   ├── realtime/     SSE pub/sub hub for order events
│   │   ├── routes/       API route modules (public, protected, OWNER-only, webhook)
│   │   ├── services/     Business rules (pricing, orders, delivery, Xendit, reports, PSGC)
│   │   ├── utils/        Pure pricing, status, date, delivery, and address helpers
│   │   └── server.js
│   └── tests/            Node test-runner unit tests
├── database/         schema_v2.sql (17 tables) and seeds_v2.sql; v1 schema.sql/seeds.sql kept for reference
├── frontend/         React single-page app
│   ├── tests/            Playwright auth-flow suite
│   └── src/
│       ├── components/   layout, orders, and UI kit
│       ├── hooks/        API, mutation, storage, auth, and geo helpers
│       ├── pages/        Landing, Tracking, Login, PaymentResult, Dashboard, Orders, Deliveries, Reports, Customers, Employees, Services, Settings, Profile
│       ├── services/     API client
│       └── utils/        Formatting, status, delivery, and address helpers
├── docs/             Project documentation
├── docker-compose.yml, Dockerfile, railway.json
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
| `FRONTEND_URL` | Allowed CORS origin and Xendit return-URL base (default `http://localhost:5173`) |
| `XENDIT_SECRET_KEY` | Xendit secret key (test business for demos) — server-only, see [docs/XENDIT-SETUP.md](docs/XENDIT-SETUP.md) |
| `XENDIT_MODE` | `test` or `live` (enables test-mode simulate; blank = infer from key) |
| `XENDIT_WEBHOOK_TOKEN` | Xendit Payments webhook callback token (`x-callback-token` verification) |
| `SESSION_SECRET` | Session signing secret — set a long random value outside local dev; production refuses to boot with the default or under 32 chars |

Frontend: no `.env` is required in development. Set `VITE_API_BASE` only if the API is not proxied at `/api`.

> Never commit a real `.env` file. Only `.env.example` belongs in the repository.

## Available scripts

| Location | Script | Purpose |
|---|---|---|
| Root | `npm run install:all` | Install frontend and backend dependencies |
| Root | `npm run dev` | Run API and Vite dev server together |
| Root | `npm run build` | Build the frontend for production |
| Root | `npm run db:init` / `npm run db:seed` | Create the v2 schema (17 tables) / seed dev data |
| Backend | `npm run dev` / `npm start` | Nodemon development / production API |
| Backend | `npm test` | Run backend unit tests (`node --test`) |
| Backend | `npm run db:migrate:xendit` / `npm run db:migrate:delivery` | Idempotent schema upgrades for existing v2 databases (also applied at boot) |
| Frontend | `npm run dev` / `npm run build` / `npm run lint` | Vite dev, production build, ESLint |

Existing v1 databases: apply `schema_v2.sql` first, then run `node backend/scripts/migrate-v2.js` (back up first).

## Documentation

Start at [docs/README.md](docs/README.md) (includes embedded system-architecture and data-pipeline diagrams). Key references:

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
- [Data pipeline](docs/13-data-pipeline.md)
- [MVP checklist](docs/MVP-CHECKLIST.md)
- [Xendit setup](docs/XENDIT-SETUP.md)

## Current limitations

- **Authorization is only partially enforced.** Employees/settings/delivery-zone admin are OWNER-only (`403`), but reports are open to any authenticated user (role decision pending) and `requirePermission` is unapplied. Login/tracking lookups are rate-limited, but there is still no idle-session expiry and sessions/SSE connections live in memory (single process). Close these before any public deployment.
- **Reporting still derives “collected” from the `paid` flag.** Payments are recorded with timestamps, but reports/dashboard count collections by order creation date and do not attribute them by payment date (delivery COD payments included).
- **No payment receipts, refunds, or voids.** Recording exists end-to-end; the claim stub is not a transaction receipt and a mis-recorded payment has no correction path.
- **Audit log table is unused.** `audit_logs` exists but nothing writes to it; attribution rides on `changed_by`/status history.
- **Pickup & delivery scope.** One delivery address per order, no per-leg rescheduling after creation, flat per-zone per-leg fees, rider assignment is an active staff account with no rider app/GPS, no customer notifications, and the public tracking SSE stream is not rate-limited.
- **Claim number and history caveats.** Claim numbers use count-plus-one (concurrent inserts can collide; the unique index returns `409`) and the date prefix uses UTC, while reports use the shop timezone. Status advances update the order and append history as separate statements.
- **Printing uses the browser print dialog**, not a receipt printer or direct PDF download.
- **Test coverage is thin.** 61 backend unit tests pass, and a Playwright auth-flow suite exists; there are no API/component tests, no CI, and the browser walkthrough / Playwright delivery e2e / Railway deploy smoke checks are pending. Rebuild `dist/` before every release.

## License

Educational project for the ELEC3 Node.js course.
