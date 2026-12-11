# LabadaKo

LabadaKo is a web-based laundry shop management and point-of-sale (POS) system. It replaces a paper logbook with a shared order desk: take in a bag of laundry, weigh it, price it, print a claim stub, move it through washing and pickup, and let customers check the status with their claim number.

> **Status: In development.** The core order workflow, reports, and public tracking are implemented. Authentication, role-based access, customer records, service management, and partial payments are planned. See [docs/MVP-CHECKLIST.md](docs/MVP-CHECKLIST.md) for the live progress tracker and [docs/README.md](docs/README.md) for the full documentation index.

## Implemented features

- Order intake with customer name, phone, service, weight, add-ons, rush option, upfront payment, and notes
- Server-side pricing: per-kilo rates, 3 kg minimum, add-ons, and 25% rush surcharge
- Unique claim numbers in `LS-YYYYMMDD-NNNN` format
- Status workflow: received → washing → ready → claimed (one step forward only)
- Status history and timestamps for received, ready, and claimed
- Staff dashboard with daily totals, shop pipeline, attention items, 7-day trend, and latest orders
- Orders page with search, status tabs, service/payment/rush filters, sorting, pagination, and ticket-style tiles
- Order detail drawer with progress, price breakdown, history, payment action, and claim stub printing
- Reports: sales for a custom date range, previous-period comparison, service mix, per-day detail, and an unclaimed-shelf report
- CSV export and print stylesheet for reports
- Public landing page and claim-number tracking page (no login)
- Light and dark color schemes, responsive layout, and collapsible staff sidebar

## Technology stack

| Layer | Technology | Status |
|---|---|---|
| Frontend | React 19, Vite 8, React Router 7, Tailwind CSS 4, Lucide icons | Implemented |
| Backend | Node.js, Express 5, mysql2/promise, dotenv, cors | Implemented |
| Database | MySQL 8 (utf8mb4), no ORM | Implemented |
| Tests | None yet (`npm test` is a placeholder); ESLint and production build are the current checks | Not implemented |
| Auth | No login, users, roles, or tokens yet | Planned |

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
├── database/         schema.sql and seeds.sql
├── frontend/         React single-page app
│   └── src/
│       ├── components/   layout, orders, and UI kit
│       ├── hooks/        API, mutation, storage helpers
│       ├── pages/        Landing, Tracking, Dashboard, Orders, Reports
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

Frontend: no `.env` is required in development. Set `VITE_API_BASE` only if the API is not proxied at `/api`.

> Never commit a real `.env` file. Only `.env.example` belongs in the repository.

## Available scripts

| Location | Script | Purpose |
|---|---|---|
| Root | `npm run install:all` | Install frontend and backend dependencies |
| Root | `npm run dev` | Run API and Vite dev server together |
| Root | `npm run build` | Build the frontend for production |
| Root | `npm run db:init` / `npm run db:seed` | Create tables / insert sample orders |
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

- **No authentication or roles.** Every staff page and API endpoint is open. This must be addressed before any real deployment.
- **One shared staff dashboard.** Owner and employee interfaces are not separated yet.
- **No customer registry.** Customer name and phone are stored on each order.
- **Services are hardcoded** in backend pricing utilities; there is no service management screen.
- **Payments are a boolean.** Full payment can be marked, but partial payments, payment methods, and receipts are not tracked.
- **Printing uses the browser print dialog**, not a receipt printer or direct PDF download.
- **No automated tests.** Lint and production build are green, but there is no unit/integration/E2E suite.

## License

Educational project for the ELEC3 Node.js course.
