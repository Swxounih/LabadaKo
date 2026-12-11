# 04 — System Architecture

## 4.1 Overview

LabadaKo is a decoupled single-page application (SPA) and REST API backed by MySQL. In development, Vite serves the SPA on port 5173 and proxies `/api` to Express on port 3000. In production, Express can serve the built SPA from `frontend/dist` and expose the same API.

**Implemented:** the React SPA, the Express layered API, MySQL access, reporting, and public tracking.
**Planned:** authentication/authorization layers and any deployment automation.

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

  DB[("MySQL 8<br/>orders, status_history")]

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

| Responsibility | Implementation |
|---|---|
| Routing | `react-router-dom` in `frontend/src/App.jsx` |
| Pages | Landing, Tracking (public); Dashboard, Orders, Reports (staff) |
| Layout | `AppShell` with collapsible sidebar/topbar; `PublicLayout` for customers |
| Data fetching | `useApi`, `useMutation`, and the typed API client in `services/api.js` |
| Presentation | Tailwind CSS 4 theme tokens plus a reusable UI kit |
| State | Local component state and URL search params; no global store |
| Formatting | Peso, weight, dates, relative time, and status helpers |

The frontend never calculates authoritative totals. It requests a quote from the API and displays the returned breakdown. It also does not enforce business rules; it only prevents obvious empty submissions.

## 4.3 Backend responsibilities

The API follows a layered structure:

| Layer | Location | Responsibility |
|---|---|---|
| Routes | `backend/src/routes` | Map HTTP verbs and paths to controllers |
| Middleware | `backend/src/middleware` | JSON-body checks, parameter/filter validation, centralized errors |
| Controllers | `backend/src/controllers` | Read request data, call services, choose HTTP status |
| Services | `backend/src/services` | Business rules and orchestration; no SQL and no `req`/`res` |
| Models | `backend/src/models` | Parameterized SQL and row-to-domain mapping |
| Utilities | `backend/src/utils` | Pure pricing, status, and date functions |
| Config | `backend/src/config/database.js` | MySQL connection pool and query helpers |

This separation lets pricing and status rules be tested without HTTP or a database.

## 4.4 Client–server communication

- All application calls use JSON over HTTP under `/api`.
- The frontend API client prefixes requests with `VITE_API_BASE` (default `/api`).
- In development, Vite proxies `/api` to `http://localhost:3000`.
- Errors are normalized to `{ "error": "message" }` with an HTTP status.
- The API uses `GET` for reads, `POST` for creation/quotes, and `PATCH` for status/payment updates.
- No cookies or authorization headers are currently sent because authentication is not implemented.

## 4.5 Database communication

- A single `mysql2/promise` pool (limit 10) is created at startup.
- Helpers: `query`, `queryOne`, `insert`, `execute`, `transaction`, `testConnection`, `close`.
- Every statement uses `?` placeholders; no string interpolation of user input.
- Domain rows are converted from `snake_case` to `camelCase` in the model layer.
- Dates are returned as JavaScript `Date` objects (`dateStrings: false`).
- The server refuses to start if the initial connection test fails.

## 4.6 Authentication flow

**Current state:** there is no authentication. Every API endpoint and every staff route is reachable directly. The CORS configuration allows credentials but nothing issues or checks them.

**Proposed flow (PLANNED):**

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

The session strategy is still a decision. See [07-authentication-authorization.md](07-authentication-authorization.md) for the comparison and recommendation.

## 4.7 Authorization flow

**Current state:** none.

**Proposed design (PLANNED):** role-based access control with two initial roles, `OWNER` and `EMPLOYEE`. Middleware runs after authentication on every staff endpoint:

```text
requireAuth → requireRole('OWNER') or requirePermission('orders:update_status') → controller
```

Public routes (`/`, `/track`, `/api/track/:claimNo`, `/api/services`, `/api/quote`, `/api/change`, `/health`) remain unauthenticated. The permission matrix is proposed in [07-authentication-authorization.md](07-authentication-authorization.md).

## 4.8 Folder structure (actual)

```
LabadaKo/
├── backend/
│   ├── scripts/
│   │   ├── init-db.js
│   │   └── seed-db.js
│   ├── src/
│   │   ├── config/database.js
│   │   ├── controllers/
│   │   │   ├── catalogController.js
│   │   │   ├── orderController.js
│   │   │   ├── reportController.js
│   │   │   └── trackController.js
│   │   ├── middleware/
│   │   │   ├── errorHandler.js
│   │   │   └── validate.js
│   │   ├── models/
│   │   │   ├── Order.js
│   │   │   └── StatusHistory.js
│   │   ├── routes/
│   │   │   ├── index.js
│   │   │   ├── catalogRoutes.js
│   │   │   ├── orderRoutes.js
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
│   ├── schema.sql
│   └── seeds.sql
├── frontend/
│   ├── public/favicon.svg
│   ├── src/
│   │   ├── components/
│   │   │   ├── layout/ (AppShell, Sidebar, Topbar, PublicLayout)
│   │   │   ├── orders/ (ClaimStub, OrderDetailDrawer, OrderFilters, OrderIntakeDrawer, OrderTile)
│   │   │   └── ui/ (Button, Card, Badge, Table, Drawer, etc.)
│   │   ├── hooks/ (useApi, useMutation, useDebounce, useLocalStorage)
│   │   ├── pages/ (Landing, Tracking, Dashboard, Orders, Reports)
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
