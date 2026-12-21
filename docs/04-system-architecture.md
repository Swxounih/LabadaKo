# 04 — System Architecture

## 4.1 Overview

LabadaKo is a decoupled single-page application (SPA) and REST API backed by MySQL. In development, Vite serves the SPA on port 5173 and proxies `/api` to Express on port 3000. In production, Express can serve the built SPA from `frontend/dist` and expose the same API.

**Implemented:** the React SPA, the Express layered API, MySQL access (17-table v2 schema), SSE live order updates, Xendit QR payments, the PSGC address proxy, reporting, public tracking, and session authentication with frontend route guards.
**Planned:** full authorization enforcement (reports decision), payment receipts/refunds, reports-by-payment-date, multi-instance session/SSE storage, and deployment automation. DB-driven pricing, routed payments, OWNER-route enforcement, and pickup & delivery were completed in earlier waves. See [MVP-CHECKLIST.md](MVP-CHECKLIST.md) for the audited state and [13-data-pipeline.md](13-data-pipeline.md) for data flows.

```mermaid
flowchart LR
  subgraph Browser["Browser"]
    STAFFUI["Staff SPA<br/>Dashboard · Orders · Deliveries<br/>Reports · Customers · Employees<br/>Services · Settings · Profile"]
    PUBLICUI["Public pages<br/>Landing · Tracking<br/>Login · Payment result"]
  end

  subgraph Dev["Development"]
    VITE["Vite dev server :5173<br/>/api proxy"]
  end

  subgraph API["Express 5 API :3000"]
    ROUTES["Routes<br/>public · protected · OWNER-only · webhook"]
    GUARDS["Session auth · OWNER role guard<br/>rate limits · validation · error handler"]
    CTRL["Controllers"]
    SVC["Services + pure rules"]
    MODELS["Models / transactions"]
    SSEHUB["SSE hub<br/>in-memory EventEmitter"]
  end

  DB[("MySQL 8<br/>schema_v2 · 17 tables")]
  XENDIT["Xendit Payments API"]
  PSGC["PSGC address directory"]

  STAFFUI -->|"HTTP JSON + session cookie"| VITE
  PUBLICUI -->|"HTTP JSON"| VITE
  VITE -->|"/api/*"| ROUTES
  STAFFUI -.->|"production: same origin"| ROUTES
  ROUTES --> GUARDS --> CTRL --> SVC --> MODELS -->|"mysql2 pool"| DB
  SVC -->|"create / cancel / query payment requests"| XENDIT
  XENDIT -->|"webhook (token-verified) / status"| ROUTES
  SVC <-->|"address lookup (TTL cache)"| PSGC
  SVC -->|"publishOrder"| SSEHUB
  SSEHUB -.->|"staff order payload"| STAFFUI
  SSEHUB -.->|"public-safe projection"| PUBLICUI
```

## 4.2 Frontend responsibilities

| Responsibility | Implementation                                                               |
| -------------- | ---------------------------------------------------------------------------- |
| Routing        | `react-router-dom` in `frontend/src/App.jsx`                             |
| Pages          | Landing, Tracking, Login, Payment Result (public); Dashboard, Orders, Deliveries, Reports, Customers, Employees, Services, Settings, Profile (staff) |
| Layout         | `AppShell` with collapsible sidebar/topbar; `PublicLayout` for customers |
| Data fetching  | `useApi`, `useMutation`, and the typed API client in `services/api.js` |
| Presentation   | Tailwind CSS 4 theme tokens plus a reusable UI kit                           |
| State          | Local component state and URL search params; no global store (auth is per-component `useAuth()` calls, no shared context yet) |
| Auth           | `RequireAuth` wrapper + `useAuth` hook (`/auth/me`); redirects to `/login`    |
| Formatting     | Peso, weight, dates, relative time, and status helpers                       |

The frontend never calculates authoritative totals. It requests a quote from the API and displays the returned breakdown. It also does not enforce business rules; it only prevents obvious empty submissions.

## 4.3 Backend responsibilities

The API follows a layered structure:

| Layer       | Location                           | Responsibility                                                    |
| ----------- | ---------------------------------- | ----------------------------------------------------------------- |
| Routes      | `backend/src/routes`             | Map HTTP verbs and paths to controllers                           |
| Middleware  | `backend/src/middleware`         | JSON-body checks, parameter/filter validation, centralized errors |
| Controllers | `backend/src/controllers`        | Read request data, call services, choose HTTP status              |
| Services    | `backend/src/services`           | Business rules and orchestration; no SQL and no `req`/`res`   |
| Models      | `backend/src/models`             | Parameterized SQL and row-to-domain mapping                       |
| Utilities   | `backend/src/utils`              | Pure pricing, status, and date functions                          |
| Config      | `backend/src/config/database.js` | MySQL connection pool and query helpers                           |

This separation lets pricing and status rules be tested without HTTP or a database.

## 4.4 Client–server communication

- All application calls use JSON over HTTP under `/api`.
- The frontend API client prefixes requests with `VITE_API_BASE` (default `/api`).
- In development, Vite proxies `/api` to `http://localhost:3000`.
- Errors are normalized to `{ "error": "message" }` with an HTTP status.
- The API uses `GET` for reads, `POST` for creation/quotes, and `PATCH` for status/payment updates.
- Staff requests carry the `labadako.sid` session cookie (`credentials: 'include'`); there are no authorization headers or tokens.
- Live order updates use Server-Sent Events (`GET /api/orders/:id/events` for staff, `GET /api/track/:claimNo/events` for the public projection) through an in-memory EventEmitter hub; one process only.
- `POST /api/webhooks/xendit` is public but verified by the `x-callback-token` header, not by a session.

## 4.5 Database communication

- A single `mysql2/promise` pool (limit 10) is created at startup.
- Helpers: `query`, `queryOne`, `insert`, `execute`, `transaction`, `testConnection`, `close`.
- Every statement uses `?` placeholders; no string interpolation of user input.
- Domain rows are converted from `snake_case` to `camelCase` in the model layer.
- Dates are returned as JavaScript `Date` objects (`dateStrings: false`).
- The server refuses to start if the initial connection test fails.

## 4.6 Authentication flow

**Current state:** authentication is implemented — bcrypt-verified login issuing an `express-session` cookie, `requireAuth` on the staff routers, login rate limiting, and frontend `RequireAuth` guards. See [07-authentication-authorization.md](07-authentication-authorization.md) for the implemented flow and the remaining gaps (no idle expiry, in-memory sessions).

**Implemented flow:**

```mermaid
sequenceDiagram
  participant U as User
  participant SPA as React SPA
  participant API as Express API
  participant DB as MySQL

  U->>SPA: Enter username and password
  SPA->>API: POST /api/auth/login
  API->>DB: Look up active user by username
  DB-->>API: User row with password hash
  API->>API: Verify password hash
  alt Valid
    API-->>SPA: Set HttpOnly session cookie + user/role
    SPA->>API: GET /api/auth/me
    API-->>SPA: Current user + permissions
  else Invalid
    API-->>SPA: 401 generic error
  end
```

The session strategy was decided and built as shown (server-side sessions; no JWT). Resolved decisions are recorded in [07-authentication-authorization.md](07-authentication-authorization.md) §7.12.

## 4.7 Authorization flow

**Current state:** RBAC model/middleware implemented and **partially enforced**. `requireRole('OWNER')` guards `/api/employees` and `/api/settings` (staff → `403`, live-verified), mirrored by sidebar hiding + a frontend `RequireOwner` guard. `requirePermission` is still unapplied, and reports remain open to any authenticated user pending the role decision.

**Intended design (pending enforcement):** role-based access control with `OWNER` and `EMPLOYEE`, middleware running after authentication on staff endpoints:

```text
requireAuth → requireRole('OWNER') or requirePermission('orders:update_status') → controller
```

Public routes (`/`, `/track`, `/login`, `/api/track/:claimNo`, `/api/services`, `/api/quote`, `/api/change`, `/health`, `/api/auth/*`) remain unauthenticated. The seeded permission matrix and open decisions are in [07-authentication-authorization.md](07-authentication-authorization.md).

## 4.8 Folder structure (actual)

```
LabadaKo/
├── backend/
│   ├── scripts/
│   │   ├── init-db.js        (executes database/schema_v2.sql)
│   │   ├── seed-db.js
│   │   ├── migrate-v2.js     (v1 → v2 data backfill for existing DBs)
│   │   ├── migrate-delivery.js
│   │   ├── migrate-payment-tendered.js
│   │   └── migrate-xendit-payments.js
│   ├── src/
│   │   ├── config/database.js    (pool, query helpers, boot-time ensure*Schema checks)
│   │   ├── controllers/          (auth, catalog, customer, delivery, employee, geo, order, report, service, settings, track, xenditPayment)
│   │   ├── middleware/           (auth, errorHandler, rateLimit, validate)
│   │   ├── models/               (AuditLog*, Customer, Delivery, DeliveryZone, Order, Payment, PaymentAttempt, Service, Settings, StatusHistory*, User)
│   │   ├── realtime/orderEvents.js  (SSE pub/sub hub)
│   │   ├── routes/               (index + auth, catalog, customer, delivery, employee, geo, order, report, service, settings, track, webhook)
│   │   ├── services/             (address, delivery, orderDetails, order, pricing, psgc, report, xenditClient, xenditPayment)
│   │   ├── utils/                (address, dates, delivery, pricing, status)
│   │   └── server.js
│   ├── tests/                    (pricing, orderFilters, delivery, geo, xendit)
│   ├── .env.example
│   └── package.json
├── database/
│   ├── schema_v2.sql     (17 tables; executed by db:init)
│   ├── seeds_v2.sql
│   ├── schema.sql        (v1, reference only)
│   └── seeds.sql         (v1, reference only)
├── frontend/
│   ├── public/favicon.svg
│   ├── tests/ (Playwright: auth-flow.spec.js, debug.spec.js)
│   ├── src/
│   │   ├── components/
│   │   │   ├── layout/ (AppShell, Sidebar, Topbar, PublicLayout)
│   │   │   ├── orders/ (ClaimStub, DeliveryLegPanel, OrderDetailDrawer, OrderFilters, OrderIntakeDrawer, OrderTile, PaymentQrModal, ScanClaimModal)
│   │   │   └── ui/ (AddressPicker, Button, Card, Badge, Table, Drawer, etc.)
│   │   ├── hooks/ (useApi, useAuth, useGeo, useDebounce, useLocalStorage, useMutation)
│   │   ├── pages/ (Landing, Tracking, Login, PaymentResult, Dashboard, Orders, Deliveries, Reports, Customers, Employees, Services, Settings, Profile)
│   │   ├── services/api.js
│   │   ├── utils/ (address, dates, delivery, helpers, status)
│   │   ├── App.jsx
│   │   ├── index.css
│   │   └── main.jsx
│   ├── index.html
│   └── vite.config.js
├── docs/
├── Dockerfile, docker-compose.yml, railway.json
└── package.json
```

\* `AuditLog` and `StatusHistory` models exist but are not wired into any write path; attribution rides on `changed_by` columns and history rows.

## 4.9 Request lifecycle (implemented)

```mermaid
sequenceDiagram
  participant B as Browser
  participant R as Route
  participant V as Validation
  participant C as Controller
  participant S as Service
  participant M as Model
  participant D as MySQL

  B->>R: GET /api/orders?status=ready
  R->>V: validateOrderFilters
  V-->>R: ok
  R->>C: orderController.list
  C->>S: orderService.list(filters)
  S->>M: listOrders(filters)
  M->>D: parameterized SELECT
  D-->>M: rows
  M-->>S: domain objects
  S-->>C: orders, counts, pagination
  C-->>B: 200 JSON
```

Errors funnel through the global handler, which maps known operational errors to status codes, duplicate keys to `409`, FK violations to `400`, and unknown errors to `500` (message hidden in production).

## 4.10 Non-goals for the current architecture

- No GraphQL, WebSocket, or message queue (SSE live updates use an in-memory EventEmitter hub; single process).
- No ORM or migration framework.
- No server-side rendering; the public landing page is client-rendered.
- No microservices. A single Express process plus MySQL is sufficient for one shop.
