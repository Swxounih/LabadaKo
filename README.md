# LabadaKo Laundry POS

A modern laundry shop Point-of-Sale system built with **React 19 + Vite** (frontend) and **Express 5 + MySQL** (backend). Features order management, customer tracking, payment processing, real-time status workflow, and public order tracking.

---

## Tech Stack

| Layer                  | Technology                                                    |
| ---------------------- | ------------------------------------------------------------- |
| **Frontend**     | React 19, Vite 6, React Router 7, Lucide React, CSS Variables |
| **Backend**      | Express 5, MySQL 8 (mysql2/promise), dotenv, cors             |
| **Database**     | MySQL with parameterized queries (no ORM)                     |
| **Architecture** | Layered MVC with Service/Repository pattern, pure domain core |

---

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                      Frontend (React)                       │
│  Pages: Dashboard, Reports, Tracking, Landing               │
│  Components: UI library, Layouts, Hooks, Services           │
└──────────────────────────┬──────────────────────────────────┘
                           │ HTTP /api/*
                           ▼
┌─────────────────────────────────────────────────────────────┐
│                      Backend (Express 5)                    │
│  Routes → Controllers → Services → Models → MySQL           │
│  Middleware: Error handling, Validation, CORS               │
└─────────────────────────────────────────────────────────────┘
```

**Layer Responsibilities:**

- **Routes** — HTTP routing only
- **Controllers** — Request/response handling, status codes
- **Services** — Business logic, transactions, orchestration
- **Models** — Data access, SQL queries, MySQL pool
- **Utils** — Pure domain functions (pricing, status, dates)

---

## Project Structure

```
LabadaKo/
├── backend/                    # Express 5 API Server
│   ├── src/
│   │   ├── config/database.js  # MySQL connection pool
│   │   ├── controllers/        # HTTP controllers
│   │   ├── middleware/         # Error handling, validation
│   │   ├── models/             # Data models (Order, StatusHistory)
│   │   ├── routes/             # API route modules
│   │   ├── services/           # Business logic services
│   │   ├── utils/              # Pure domain utilities
│   │   └── server.js           # App entry point
│   ├── scripts/
│   │   ├── init-db.js          # Database initialization
│   │   └── seed-db.js          # Seed sample data
│   ├── .env                    # Environment config
│   └── package.json
│
├── frontend/                   # React 19 + Vite App
│   ├── src/
│   │   ├── components/
│   │   │   ├── ui/             # Reusable UI components
│   │   │   └── layout/         # Page layouts
│   │   ├── hooks/              # Custom React hooks
│   │   ├── pages/              # Page components
│   │   ├── services/           # API client
│   │   ├── utils/              # Formatters, helpers
│   │   ├── App.jsx             # Router configuration
│   │   ├── main.jsx            # App entry point
│   │   └── index.css           # Design system (CSS Variables)
│   ├── vite.config.js          # Vite config with API proxy
│   └── package.json
│
├── database/
│   ├── schema.sql              # MySQL schema (orders, status_history)
│   └── seeds.sql               # 5 sample orders
│
└── README.md                   # This file
```

---

## Prerequisites

- **Node.js** 22+ (with npm 10+)
- **MySQL** 8.0+
- **Git** (for cloning)

---

## Installation & Setup

### 1. Clone & Install Dependencies

```bash
# Backend
cd backend
npm install

# Frontend
cd ../frontend
npm install
```

### 2. Configure Backend Environment

```bash
cd backend
cp .env.example .env
# Edit .env with your MySQL credentials
```

**Default `.env` values:**

```env
PORT=3000
NODE_ENV=development

DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASSWORD=1234
DB_NAME=labadako

TZ_OFFSET_HOURS=8
FRONTEND_URL=http://localhost:5173
```

### 3. Initialize Database

```bash
cd backend

# Create database & tables
npm run db:init

# Seed 5 sample orders
npm run db:seed
```

---

## Running the Application

### Development Mode (both required)

```bash
# Terminal 1 - Backend (port 3000)
cd backend
npm run dev

# Terminal 2 - Frontend (port 5173)
cd frontend
npm run dev
```

Open **http://localhost:5173** — Vite proxies `/api/*` to `http://localhost:3000`.

### Production Build

```bash
# Build frontend
cd frontend
npm run build

# Serve via backend (set NODE_ENV=production)
cd ../backend
NODE_ENV=production npm start
```

---

## API Endpoints

| Method             | Endpoint                   | Description                                                 |
| ------------------ | -------------------------- | ----------------------------------------------------------- |
| **Catalog**  |                            |                                                             |
| GET                | `/api/services`          | List services, addons, pricing rules                        |
| POST               | `/api/quote`             | Calculate price (weight, service, rush, addons)             |
| POST               | `/api/change`            | Calculate change from payment                               |
| **Orders**   |                            |                                                             |
| GET                | `/api/orders`            | List orders (query: `q`, `status`, `page`, `limit`) |
| GET                | `/api/orders/stats`      | Dashboard KPIs (counts, revenue, balance)                   |
| POST               | `/api/orders`            | Create new order                                            |
| GET                | `/api/orders/:id`        | Get order by ID                                             |
| PATCH              | `/api/orders/:id/status` | Advance status (received→washing→ready→claimed)          |
| PATCH              | `/api/orders/:id/pay`    | Mark order as paid                                          |
| **Tracking** |                            |                                                             |
| GET                | `/api/track/:claimNo`    | Public order lookup by claim number                         |
| **Reports**  |                            |                                                             |
| GET                | `/api/reports/daily`     | Daily sales report (query: `date`)                        |
| GET                | `/api/reports/unclaimed` | Unclaimed orders (status=ready, >24h)                       |
| **Health**   |                            |                                                             |
| GET                | `/health`                | Server health check                                         |

---

## Database Schema

### `orders` Table

| Column            | Type               | Description                                                  |
| ----------------- | ------------------ | ------------------------------------------------------------ |
| `id`            | INT UNSIGNED PK    | Auto-increment                                               |
| `claim_no`      | VARCHAR(20) UNIQUE | Format: `LS-YYYYMMDD-NNNN`                                 |
| `customer_name` | VARCHAR(100)       |                                                              |
| `phone`         | VARCHAR(20)        | Optional                                                     |
| `service_type`  | VARCHAR(30)        | Enum: wash_only, wash_dry, wash_dry_fold, dry_clean, ironing |
| `weight_kg`     | DECIMAL(6,2)       | Min 3kg (enforced in app)                                    |
| `rush`          | TINYINT(1)         | 0/1                                                          |
| `addons`        | JSON               | Array of addon keys                                          |
| `base_price`    | DECIMAL(10,2)      | Calculated                                                   |
| `addon_total`   | DECIMAL(10,2)      | Calculated                                                   |
| `rush_fee`      | DECIMAL(10,2)      | Calculated                                                   |
| `total`         | DECIMAL(10,2)      | Final total                                                  |
| `paid`          | TINYINT(1)         | 0/1                                                          |
| `status`        | ENUM               | received, washing, ready, claimed                            |
| `notes`         | TEXT               | Optional                                                     |
| `created_at`    | DATETIME           | Auto                                                         |
| `ready_at`      | DATETIME           | Set when status→ready                                       |
| `claimed_at`    | DATETIME           | Set when status→claimed                                     |

### `status_history` Table

| Column         | Type            | Description                       |
| -------------- | --------------- | --------------------------------- |
| `id`         | INT UNSIGNED PK | Auto-increment                    |
| `order_id`   | INT UNSIGNED FK | References `orders.id`          |
| `status`     | ENUM            | received, washing, ready, claimed |
| `changed_at` | DATETIME        | Auto                              |

> **Note:** Timestamps (`ready_at`, `claimed_at`) and `status_history` entries are managed by the application layer in `Order.js` — no MySQL triggers used.

---

## Business Rules

### Services & Pricing (per kg)

| Service          | Rate/kg |
| ---------------- | ------- |
| Wash Only        | ₱30    |
| Wash & Dry       | ₱45    |
| Wash, Dry & Fold | ₱60    |
| Dry Clean        | ₱120   |
| Ironing Only     | ₱40    |

### Add-ons (flat fee)

| Addon              | Price |
| ------------------ | ----- |
| Fabric Conditioner | ₱15  |
| Stain Treatment    | ₱25  |
| Extra Detergent    | ₱10  |

### Rules

- **Minimum weight:** 3 kg (orders below 3kg charged as 3kg)
- **Rush surcharge:** +25% on base price
- **Status workflow:** `received` → `washing` → `ready` → `claimed` (linear, no skipping)
- **Claim number format:** `LS-YYYYMMDD-NNNN` (e.g., `LS-20261210-0001`)
- **Auto-timestamps:** `ready_at` set on `ready`, `claimed_at` set on `claimed`

---

## Key Features

### 📋 Dashboard (`/`)

Staff order management:

- Create orders with real-time quote calculator
- Search & filter orders (by name, phone, claim#, status)
- Advance status with one click
- Mark orders as paid
- Print claim stubs
- KPI cards: Total, Pending, Ready, Revenue, Outstanding

### 📊 Reports (`/reports`)

- **Daily Sales** — Orders, kg, revenue, collected, receivable, by service type
- **Unclaimed Orders** — Ready orders >24h with days waiting

### 🔍 Tracking (`/track`)

Public order lookup by claim number — no auth required

### 🏠 Landing (`/`)

Public marketing page with service catalog, pricing, and CTA to tracking

---

## NPM Scripts

### Backend (`backend/package.json`)

| Script      | Command                     | Description                 |
| ----------- | --------------------------- | --------------------------- |
| `dev`     | `nodemon src/server.js`   | Dev server with auto-reload |
| `start`   | `node src/server.js`      | Production server           |
| `db:init` | `node scripts/init-db.js` | Create DB & tables          |
| `db:seed` | `node scripts/seed-db.js` | Insert sample orders        |

### Frontend (`frontend/package.json`)

| Script      | Command          | Description                   |
| ----------- | ---------------- | ----------------------------- |
| `dev`     | `vite`         | Dev server (port 5173)        |
| `build`   | `vite build`   | Production build to `dist/` |
| `preview` | `vite preview` | Preview production build      |
| `lint`    | `eslint .`     | Run ESLint                    |

---

## Environment Variables

### Backend (`backend/.env`)

| Variable            | Default                   | Description                     |
| ------------------- | ------------------------- | ------------------------------- |
| `PORT`            | `3000`                  | Server port                     |
| `NODE_ENV`        | `development`           | Environment mode                |
| `DB_HOST`         | `localhost`             | MySQL host                      |
| `DB_PORT`         | `3306`                  | MySQL port                      |
| `DB_USER`         | `root`                  | MySQL user                      |
| `DB_PASSWORD`     | `1234`                  | MySQL password                  |
| `DB_NAME`         | `labadako`              | Database name                   |
| `TZ_OFFSET_HOURS` | `8`                     | PHP-style timezone offset (PHT) |
| `FRONTEND_URL`    | `http://localhost:5173` | CORS origin                     |

### Frontend

No `.env` required — uses Vite proxy to `http://localhost:3000`. Override with `VITE_API_BASE` if needed.

---

## Sample Data

Running `npm run db:seed` creates 5 orders:

| Claim #          | Customer       | Service          | Weight | Status   | Paid |
| ---------------- | -------------- | ---------------- | ------ | -------- | ---- |
| LS-20261204-0001 | Maria Santos   | Wash, Dry & Fold | 6.5kg  | claimed  | ✅   |
| LS-20261205-0001 | Juan Dela Cruz | Wash & Dry       | 4kg    | ready    | ❌   |
| LS-20261206-0001 | Ana Reyes      | Dry Clean        | 2kg    | ready    | ❌   |
| LS-20261207-0001 | Pedro Garcia   | Wash Only        | 8kg    | washing  | ❌   |
| LS-20261208-0001 | Liza Mendoza   | Ironing          | 3.2kg  | received | ✅   |

---

## Development Notes

### Adding a New Service

1. Update `backend/src/utils/pricing.js` — `SERVICE_RATES` object
2. Run `npm run db:init` (if schema changes) or restart server

### Adding a New Add-on

1. Update `backend/src/utils/pricing.js` — `ADDON_PRICES` object
2. Frontend auto-discovers via `/api/services`

### Status Workflow Changes

Modify `backend/src/utils/status.js` — `NEXT_STATUS` map and `getNextStatus()`

### CSS Design System

All colors, spacing, radii in `frontend/src/index.css` under `:root` — supports light/dark mode.

---

## License

MIT — Educational project for ELEC3 Node.js Course.
