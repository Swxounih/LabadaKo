# 04 — System Architecture

## 4.1 Overview

LabadaKo is a decoupled single-page application (SPA) and REST API backed by MySQL. In development, Vite serves the SPA on port 5173 and proxies `/api` to Express on port 3000. In production, Express can serve the built SPA from `frontend/dist` and expose the same API.

**Implemented:** the React SPA, the Express layered API, MySQL access (13-table v2 schema), reporting, public tracking, and session authentication with frontend route guards.
**Planned:** full authorization enforcement (reports decision), payment receipts/refunds, reports-by-payment-date, and any deployment automation. DB-driven pricing, routed payments, and OWNER-route enforcement were completed in the fix waves. See [MVP-CHECKLIST.md](MVP-CHECKLIST.md) for the audited state.

```mermaid
flowchart LR
  subgraph Browser["Customer / Staff Browser"]
    UI["React 19 SPA"]
  end

  subgraph Dev["Development"]
    Vite["Vite dev server :5173<br/>/api proxy"]
  end

  subgraph API["Express 5 API :3000"]
    R["Routes"]
    C["Controllers"]
    S["Services"]
    M["Models"]
    V["Validation + Error middleware"]
  end

  DB[("MySQL 8<br/>schema_v2: 13 tables")]

  UI -->|"HTTP JSON"| Vite
  Vite -->|"/api/*"| R
  R --> V
  V --> C
  C --> S
  S --> M
  M -->|"mysql2 pool"| DB
  UI -->|"Production: same origin"| R
```

## 4.2 Frontend responsibilities

| Responsibility | Implementation                                                               |
| -------------- | ---------------------------------------------------------------------------- |
| Routing        | `react-router-dom` in `frontend/src/App.jsx`                             |
| Pages          | Landing, Tracking, Login (public); Dashboard, Orders, Reports (staff)        |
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

## 4.5 Database communication

- A single `mysql2/promise` pool (limit 10) is created at startup.
- Helpers: `query`, `queryOne`, `insert`, `execute`, `transaction`, `testConnection`, `close`.
- Every statement uses `?` placeholders; no string interpolation of user input.
- Domain rows are converted from `snake_case` to `camelCase` in the model layer.
- Dates are returned as JavaScript `Date` objects (`dateStrings: false`).
- The server refuses to start if the initial connection test fails.

## 4.6 Authentication flow

**Current state:** authentication is implemented — bcrypt-verified login issuing an `express-session` cookie, `requireAuth` on the orders/reports routers, and frontend `RequireAuth` guards. See [07-authentication-authorization.md](07-authentication-authorization.md) for the implemented flow and the remaining gaps (no idle expiry, no login rate-limiting, in-memory sessions).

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
│   │   ├── migrate-v2.js     (v1 → v2 data backfill for existing DBs)
│   │   └── seed-db.js
│   ├── src/
│   │   ├── config/database.js
│   │   ├── controllers/
│   │   │   ├── authController.js
│   │   │   ├── catalogController.js
│   │   │   ├── orderController.js
│   │   │   ├── reportController.js
│   │   │   └── trackController.js
│   │   ├── middleware/
│   │   │   ├── auth.js       (requireAuth applied; requireRole applied to employees/settings; requirePermission unused)
│   │   │   ├── errorHandler.js
│   │   │   └── validate.js
│   │   ├── models/
│   │   │   ├── AuditLog.js   (model only; nothing writes audit logs yet)
│   │   │   ├── Customer.js   (backed by /api/customers + Customers page + intake linking)
│   │   │   ├── Order.js
│   │   │   ├── Payment.js    (used via Order.recordPayment / payments endpoints)
│   │   │   ├── Service.js
│   │   │   ├── Settings.js   (backed by /api/settings + Settings page)
│   │   │   ├── StatusHistory.js  (v1 orphan — superseded by Order.getOrderStatusHistory)
│   │   │   └── User.js
│   │   ├── routes/
│   │   │   ├── index.js        (protectedRouter: requireAuth → orders, reports)
│   │   │   ├── authRoutes.js
│   │   │   ├── catalogRoutes.js
│   │   │   ├── orderRoutes.js  (incl. POST/GET /:id/payments)
│   │   │   ├── reportRoutes.js
│   │   │   └── trackRoutes.js
│   │   ├── services/
│   │   │   ├── orderService.js
│   │   │   ├── pricingService.js
│   │   │   └── reportService.js
│   │   ├── utils/
│   │   │   ├── dates.js
│   │   │   ├── pricing.js
│   │   │   └── status.js
│   │   └── server.js
│   ├── .env.example
│   └── package.json
├── database/
│   ├── schema_v2.sql     (13 tables; executed by db:init)
│   ├── seeds_v2.sql
│   ├── schema.sql        (v1, reference only)
│   └── seeds.sql         (v1, reference only)
├── frontend/
│   ├── public/favicon.svg
│   ├── tests/ (Playwright: auth-flow.spec.js, debug.spec.js)
│   ├── src/
│   │   ├── components/
│   │   │   ├── layout/ (AppShell, Sidebar, Topbar, PublicLayout)
│   │   │   ├── orders/ (ClaimStub, OrderDetailDrawer, OrderFilters, OrderIntakeDrawer, OrderTile)
│   │   │   └── ui/ (Button, Card, Badge, Table, Drawer, etc.)
│   │   ├── hooks/ (useApi, useMutation, useDebounce, useLocalStorage, useAuth)
│   │   ├── pages/ (Landing, Tracking, Login, Dashboard, Orders, Reports)
│   │   ├── services/api.js
│   │   ├── utils/ (dates, helpers, status)
│   │   ├── App.jsx
│   │   ├── index.css
│   │   └── main.jsx
│   ├── index.html
│   └── vite.config.js
├── docs/
└── package.json
```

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

- No GraphQL, WebSocket, or message queue.
- No ORM or migration framework.
- No server-side rendering; the public landing page is client-rendered.
- No microservices. A single Express process plus MySQL is sufficient for one shop.
