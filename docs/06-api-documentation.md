# 06 — API Documentation

## 6.1 Conventions

| Item | Convention |
|---|---|
| Base URL (development) | `http://localhost:3000/api` (Vite proxies `/api` from port 5173) |
| Production | Same origin as the SPA, still under `/api` (when Express serves the build) |
| Format | JSON request and response bodies |
| Field naming | `camelCase` in JSON; `snake_case` only inside MySQL |
| Dates | ISO 8601 strings for timestamps; `YYYY-MM-DD` for calendar dates |
| Money | Numbers in Philippine pesos, two decimals (e.g., `375.00`) |
| Authentication | Session cookie (`labadako.sid`, HttpOnly) required for staff endpoints (orders, reports). Catalog, quote, change, tracking, health, and `/api/auth/*` are public. See [07-authentication-authorization.md](07-authentication-authorization.md). |
| Errors | `{ "error": "message" }` with an appropriate HTTP status |

**Security warning:** staff endpoints now require a session, but authorization is **not enforced** (any authenticated employee can call every staff endpoint — `requireRole`/`requirePermission` are applied nowhere), login is not rate-limited, and sessions are in-memory. Do not expose this API to the public internet until those gaps close. See [07-authentication-authorization.md](07-authentication-authorization.md).

## 6.2 Common status codes

| Code | Meaning in this API |
|---|---|
| `200 OK` | Read or update succeeded |
| `201 Created` | Order created |
| `400 Bad Request` | Invalid ID, claim format, filter value, date, transition, or business rule |
| `401 Unauthorized` | Missing/invalid/expired session, bad credentials, or deactivated account (staff endpoints + `/api/auth/me`) |
| `403 Forbidden` | Authenticated but lacking permission — defined in middleware, currently unreachable (no route applies role/permission checks) |
| `404 Not Found` | Order/claim not found or unknown route |
| `409 Conflict` | Duplicate claim number or other unique-key collision |
| `500 Internal Server Error` | Unexpected failure; details hidden in production |

Validation failures are produced by `backend/src/middleware/validate.js`. Unexpected domain errors (for example, an unknown service passed during order creation) currently surface as `500`; this is a known gap and should become `400`.

## 6.3 Endpoint summary

| Method | Path | Purpose | Auth |
|---|---|---|---|
| GET | `/health` | Server health (outside `/api`) | Public |
| POST | `/api/auth/login` | Log in, start session | Public |
| POST | `/api/auth/logout` | Destroy session | Public |
| GET | `/api/auth/me` | Current user + permissions | Session (401 if none/inactive) |
| GET | `/api/services` | Service catalog, add-ons, pricing rules, statuses | Public |
| POST | `/api/quote` | Price quote | Public |
| POST | `/api/change` | Cash change calculation | Public |
| GET | `/api/orders` | List/search/filter orders | Authenticated |
| POST | `/api/orders` | Create order | Authenticated |
| GET | `/api/orders/stats` | Dashboard statistics | Authenticated |
| GET | `/api/orders/:id` | Order detail with history + add-ons | Authenticated |
| PATCH | `/api/orders/:id/status` | Advance status (requires `changedBy`) | Authenticated |
| PATCH | `/api/orders/:id/pay` | Mark fully paid (legacy; no payment row) | Authenticated |
| POST/GET | `/api/orders/:id/payments` | Record/list payments | **NOT REGISTERED — 404** (handlers exist; routes missing) |
| GET | `/api/track/:claimNo` | Public order lookup | Public |
| GET | `/api/reports/unclaimed` | Ready-but-unclaimed orders | Authenticated (OWNER intended, unenforced) |
| GET | `/api/reports/daily` | Daily sales report | Authenticated (OWNER intended, unenforced) |
| GET | `/api/reports/range` | Date-range sales report | Authenticated (OWNER intended, unenforced) |

## 6.4 Health

### `GET /health`

```json
{
  "ok": true,
  "timestamp": "2026-12-11T04:20:40.447Z",
  "service": "LabadaKo API",
  "version": "1.0.0"
}
```

## 6.4b Authentication

### `POST /api/auth/login`

Request: `{ "username": "owner", "password": "…" }`. Success `200` sets the session cookie and returns `{ "user": { "id": 1, "username": "owner", "fullName": "…", "roleName": "OWNER", … }, "permissions": ["…"] }` (never includes `password_hash`). Wrong credentials or a deactivated account → `401` with a generic error. No rate limiting exists yet.

### `POST /api/auth/logout`

Destroys the server-side session and returns `{ "success": true }`. (Known minor bug: it clears cookie name `connect.sid` instead of `labadako.sid`.)

### `GET /api/auth/me`

Returns `{ user, permissions }` for the session user; `401` when unauthenticated or the account was deactivated (session destroyed in that case).

## 6.5 Catalog and pricing

### `GET /api/services`

Returns the **database-backed** catalog (`services`/`addons` tables; verified live 2026-12-11). Note the prices below are the seeded DB values — they intentionally differ from the hardcoded rates still used for computation (see quote caveat):

```json
{
  "services": [
    { "id": 1, "code": "wash_only", "name": "Wash Only", "pricePerKg": 50, "minKg": 3 },
    { "id": 2, "code": "wash_dry", "name": "Wash & Dry", "pricePerKg": 70, "minKg": 3 },
    { "id": 3, "code": "wash_dry_fold", "name": "Wash, Dry & Fold", "pricePerKg": 90, "minKg": 3 },
    { "id": 4, "code": "dry_clean", "name": "Dry Cleaning", "pricePerKg": 150, "minKg": 1 },
    { "id": 5, "code": "ironing", "name": "Ironing Only", "pricePerKg": 40, "minKg": 1 }
  ],
  "addons": [
    { "id": 1, "code": "fabric_conditioner", "name": "Fabric Conditioner", "price": 20, "type": "flat" },
    { "id": 2, "code": "special_detergent", "name": "Special Detergent", "price": 30, "type": "flat" },
    { "id": 3, "code": "rush", "name": "Rush Processing", "price": 25, "type": "percent" }
  ],
  "minKg": 3,
  "rushSurcharge": 0.25,
  "statuses": ["received", "washing", "ready", "claimed"]
}
```

`services`/`addons` are **arrays** (v1 returned code-keyed maps). Per-service `minKg` is exposed but not used by pricing yet.

### `POST /api/quote`

Request (service by **code**):

```json
{
  "weightKg": 6.5,
  "serviceType": "wash_dry_fold",
  "rush": false,
  "addons": [{ "code": "fabric_conditioner", "price": 20, "type": "flat" }]
}
```

Response (no add-ons — the only currently working path):

```json
{
  "billableKg": 6.5,
  "ratePerKg": 60,
  "base": 390,
  "addonTotal": 0,
  "rushFee": 0,
  "total": 390
}
```

Rules: billable weight is at least `3` kg; unknown service returns `400`.

> **Known defects (live-verified 2026-12-11):**
> 1. **Any add-on breaks quoting.** With addon objects → `400 {"error":"Unknown add-on: [object Object]"}`; with legacy string codes → `400` bind-parameter error. Cause: `pricingService.quote` passes addon objects into `computePrice`, which expects string keys in its hardcoded `ADDONS` map.
> 2. **Rates ignore the DB.** `ratePerKg` comes from hardcoded `SERVICE_RATES` (e.g. `wash_dry` ₱45), not the catalog's ₱70. Quotes and order totals therefore disagree with displayed DB prices until `computePrice` is made DB-driven.

### `POST /api/change`

Request:

```json
{ "total": 375, "cash": 500 }
```

Response:

```json
{ "change": 125 }
```

Insufficient cash returns `400` with `{ "error": "Insufficient cash" }`.

## 6.6 Orders

### `GET /api/orders`

Query parameters:

| Name | Values | Default | Notes |
|---|---|---|---|
| `q` | text | — | Matches claim number, linked-customer name/phone, or walk-in name/phone (`LIKE %q%`) |
| `status` | `received`, `washing`, `ready`, `claimed` | all | Exact match |
| `serviceId` | positive integer | all | **v2.** (`service=<code>` is still accepted by the validator but **ignored** by the list — the frontend currently sends it, so its service filter no-ops) |
| `customerId` / `userId` | positive integer | all | v2 filters, unvalidated |
| `paid` | `paid`, `unpaid` | all | Matches the retained boolean flag |
| `rush` | `1`, `0`, `true`, `false` | all | |
| `sort` | `newest`, `oldest`, `total`, `waiting` | `newest` | `waiting` orders by `COALESCE(ready_at, created_at)` ascending |
| `page` | positive integer | `1` | |
| `limit` | 1–100 | `50` | Orders page requests 24 |

Response (v2 order object — customer/service are nested; list items carry **no** `history`/`addons`):

```json
{
  "orders": [
    {
      "id": 6,
      "claimNo": "LS-20261210-0001",
      "customer": { "id": null, "givenName": "Armel", "surname": "…", "fullName": "Armel …", "phone": "09170000000", "isWalkIn": true },
      "service": { "id": 1, "code": "wash_only", "name": "Wash Only", "pricePerKg": 50, "minKg": 3 },
      "createdBy": { "id": 1, "username": "owner", "fullName": "…" },
      "weightKg": 12,
      "rush": false,
      "base": 360,
      "addonTotal": 0,
      "rushFee": 0,
      "total": 360,
      "paid": true,
      "status": "claimed",
      "notes": "",
      "createdAt": "2026-12-10T02:00:00.000Z",
      "readyAt": "2026-12-10T05:00:00.000Z",
      "claimedAt": "2026-12-10T06:00:00.000Z"
    }
  ],
  "counts": { "all": 6, "received": 0, "washing": 0, "ready": 0, "claimed": 6 },
  "pagination": { "page": 1, "limit": 50, "totalItems": 6, "totalPages": 1 }
}
```

`counts` respects `q`, `serviceId`, `customerId`, `paid`, `rush`, and `userId`, but deliberately ignores the active `status` tab so the tabs keep showing totals. Frontend components that still read flat v1 fields (`customerName`, `serviceType`) render blank — known debt in Dashboard latest-orders and the Reports unclaimed table.

### `POST /api/orders`

Request (v2):

```json
{
  "customerId": null,
  "walkinGivenName": "Maria",
  "walkinMiddleName": null,
  "walkinSurname": "Santos",
  "walkinPhone": "09171234567",
  "serviceId": 3,
  "userId": 1,
  "weightKg": 6.5,
  "rush": false,
  "addonIds": [1],
  "paid": true,
  "notes": "Separate the whites"
}
```

Either a linked `customerId` **or** walk-in given+surname is required; `serviceId`, `userId`, and a positive `weightKg` are required by the service layer. Response `201 Created`: the full v2 order object plus `history` (initial `received` entry) and `addons` (from `order_addons`). The server computes prices (currently hardcoded rates — see §6.5 caveat) and generates the claim number; order + add-ons + initial history are written in one transaction.

Known validation behavior:

- Missing customer (no `customerId` and incomplete walk-in name), missing `serviceId`/`userId`, or non-positive weight → `400` from the service layer.
- Unknown/inactive service or unknown pricing add-on → plain `Error` from pricing/model code, surfaced as `500` (known gap; should be `400`).
- **Any non-empty `addonIds` currently fails** inside `computePrice` (`400 Unknown add-on: [object Object]` via the quote path; create shares the same function).
- Nonexistent FK ids (customer/service/user) → `400` via the FK error mapping; duplicate generated claim number → `409`.
- Suspect: `Order.createOrder`/`recordPayment` take the raw `conn.execute()` result as the insert ID — re-verify persistence with a live authenticated create before trusting this endpoint.

### `GET /api/orders/stats`

Response (abridged):

```json
{
  "totalOrders": 6,
  "pendingOrders": 0,
  "completedOrders": 6,
  "totalRevenue": 1768,
  "outstandingBalance": 0,
  "lifetimeSales": 1768,
  "unpaidCount": 0,
  "avgTicket": 294.67,
  "byStatus": { "received": 0, "washing": 0, "ready": 0, "claimed": 6 },
  "inShop": 0,
  "ready": 0,
  "readyOver24h": 0,
  "rushOpen": 0,
  "today": { "orders": 0, "kg": 0, "sales": 0, "collected": 0 },
  "yesterday": { "orders": 1, "sales": 375, "collected": 375 },
  "week": [
    { "date": "2026-12-05", "orders": 1, "revenue": 225 },
    { "date": "2026-12-06", "orders": 1, "revenue": 360 }
  ]
}
```

Field meanings:

- `pendingOrders` = received + washing (work in progress).
- `completedOrders` = claimed.
- `inShop` = received + washing + ready.
- `totalRevenue` = sum of paid orders; `outstandingBalance` = sum of unpaid orders.
- `readyOver24h` = ready orders whose `ready_at` is older than 24 hours.
- `week` always contains exactly seven entries ending today (Asia/Manila).

### `GET /api/orders/:id`

Returns the v2 order plus `history` and `addons`:

```json
{
  "id": 6,
  "claimNo": "LS-20261210-0001",
  "status": "claimed",
  "history": [
    { "id": 1, "status": "received", "changedBy": { "id": 1, "username": "owner", "fullName": "…" }, "changedAt": "2026-12-10T02:00:00.000Z" },
    { "id": 2, "status": "washing", "changedBy": { "id": 1, "username": "owner", "fullName": "…" }, "changedAt": "2026-12-10T03:00:00.000Z" }
  ],
  "addons": [
    { "id": 4, "addonId": 1, "code": "fabric_conditioner", "name": "Fabric Conditioner", "type": "flat", "quantity": 1, "priceAtTime": 20, "lineTotal": 20 }
  ]
}
```

Non-numeric or non-positive ID → `400`; missing order → `404`.

### `PATCH /api/orders/:id/status`

Request:

```json
{ "status": "washing", "changedBy": 1 }
```

`changedBy` (the acting user's id) is **required** — missing it returns `400`. The orders tile passes the real user; the detail drawer still hardcodes `1` (known debt). Only the next status is accepted (`received → washing → ready → claimed`). Skipping or reversing returns `400`, for example:

```json
{ "error": "Cannot change status from received to ready" }
```

Response: updated order with history. Making an order `claimed` also sets `paid = 1` and `claimed_at`.

### `PATCH /api/orders/:id/pay`

No request body required.

Response: updated order with `"paid": true`. Legacy behavior: sets the boolean flag only — **writes no `payments` row**, so payment-date reporting cannot use it. There is no partial-payment representation on this endpoint.

### `POST /api/orders/:id/payments` and `GET /api/orders/:id/payments` — ⚠️ NOT AVAILABLE

The controller handlers (`recordPayment`, `getPayments`) and service/model logic exist, and the frontend `api.js` already calls these paths — but **the routes were never registered** in `backend/src/routes/orderRoutes.js`. Authenticated calls therefore fall through to `404`; unauthenticated calls get `401` first. Do not build UI against these until the routes are added (one-line fix) and the `conn.execute()` insert-ID handling in `Order.recordPayment` is verified.

Intended contract (once registered):

- `POST` body: `{ "amount": 100, "method": "cash", "reference": null, "receivedBy": 1, "notes": null }` — `amount > 0`, `method`, and `receivedBy` required (`400` otherwise). Logic inserts a `payments` row in a transaction and flips `orders.paid = 1` when cumulative payments reach the order total (partial payments supported in logic; overpayment is not rejected). Response `201`: `{ "order": <order+history+addons>, "payment": <payment row> }`.
- `GET` response: payment rows with `receivedBy` resolved to a user object.

## 6.7 Public tracking

### `GET /api/track/:claimNo`

Format: `LS-YYYYMMDD-NNNN` (case-insensitive, normalized to uppercase).

```json
{
  "claimNo": "LS-20261211-0002",
  "customerName": "Nilo",
  "serviceType": "Wash Only",
  "weightKg": 6,
  "total": 180,
  "paid": true,
  "status": "washing",
  "createdAt": "2026-12-11T01:00:00.000Z",
  "readyAt": null,
  "claimedAt": null,
  "history": [
    { "id": 1, "status": "received", "changedBy": { "id": 1, "username": "owner", "fullName": "…" }, "changedAt": "2026-12-11T01:00:00.000Z" },
    { "id": 2, "status": "washing", "changedBy": { "id": 1, "username": "owner", "fullName": "…" }, "changedAt": "2026-12-11T02:00:00.000Z" }
  ]
}
```

Privacy: only the first word of the customer name is returned; phone, notes, and the order’s own `id` are omitted. `serviceType` is returned as a display label. Malformed format → `400`; unknown claim → `404` with `"No order found for that claim stub number"`.

> Leak to fix: v2 history entries no longer carry `orderId`, but they **do** expose staff `changedBy {id, username, fullName}` to anonymous callers. Strip `changedBy` (or reduce to nothing) in `trackController` before any public deployment (FR-092).

**Gaps:** no expected completion date and no rate limiting.

## 6.8 Reports

### `GET /api/reports/unclaimed?minDays=0`

Returns an array of v2 order objects with `status = 'ready'`, each with `daysWaiting`:

```json
[
  {
    "id": 9,
    "claimNo": "LS-20261211-0003",
    "customer": { "id": null, "fullName": "Tess …", "phone": "09170000003", "isWalkIn": true },
    "service": { "id": 4, "code": "dry_clean", "name": "Dry Cleaning", "pricePerKg": 150, "minKg": 1 },
    "createdBy": { "id": 1, "username": "owner", "fullName": "…" },
    "weightKg": 2.2,
    "rush": false,
    "base": 330,
    "addonTotal": 0,
    "rushFee": 0,
    "total": 330,
    "paid": true,
    "status": "ready",
    "readyAt": "2026-12-07T02:00:00.000Z",
    "claimedAt": null,
    "daysWaiting": 4
  }
]
```

`minDays` is a non-negative integer; invalid values → `400`. Authenticated staff only (OWNER intended; role enforcement not yet applied). Note: the frontend unclaimed table/CSV still read v1 fields (`customerName`, `phone`, `serviceType`) and render blanks against this shape — frontend fix pending.

### `GET /api/reports/daily?date=YYYY-MM-DD`

`date` defaults to today in Asia/Manila. Response:

```json
{
  "date": "2026-12-11",
  "orderCount": 2,
  "totalKg": 10.2,
  "totalSales": 690,
  "collected": 690,
  "receivable": 0,
  "averageOrder": 345,
  "byService": {
    "wash_dry_fold": { "count": 1, "sales": 405 },
    "wash_only": { "count": 1, "sales": 285 }
  },
  "orders": []
}
```

### `GET /api/reports/range?from=YYYY-MM-DD&to=YYYY-MM-DD&compare=1`

Both dates are required, inclusive, and the range cannot exceed 366 days. `compare=1` (or `true`) adds the immediately preceding period of equal length.

```json
{
  "from": "2026-12-04",
  "to": "2026-12-11",
  "generatedAt": "2026-12-11T04:20:40.447Z",
  "summary": {
    "orders": 6,
    "kg": 35.7,
    "sales": 1768,
    "collected": 1768,
    "receivable": 0,
    "avgTicket": 294.67
  },
  "previous": {
    "orders": 0,
    "kg": 0,
    "sales": 0,
    "collected": 0,
    "receivable": 0,
    "avgTicket": 0,
    "from": "2026-11-26",
    "to": "2026-12-03"
  },
  "paidSplit": { "collected": 1768, "receivable": 0 },
  "byService": {
    "wash_dry_fold": { "count": 2, "kg": 10.7, "sales": 810 }
  },
  "byDay": [
    { "date": "2026-12-04", "orders": 1, "kg": 6.5, "sales": 405, "collected": 405 }
  ]
}
```

`byDay` includes every date in the range, including days with no orders. Dates are matched with `DATE(created_at)`; the database and Node process are expected to run in Asia/Manila (or a compatible local timezone).

## 6.9 Planned endpoints (PLANNED)

These do **not** exist yet. Auth endpoints from the previous revision of this table now exist (§6.4b); payments handlers exist but are unrouted (§6.6).

| Method | Path | Purpose |
|---|---|---|
| GET/POST | `/api/employees` | List/create employees (model exists: `User`) |
| PATCH | `/api/employees/:id` | Edit or deactivate an employee |
| GET/POST | `/api/customers` | Search/create customers (model exists: `Customer`) |
| PATCH | `/api/customers/:id` | Update customer details |
| POST | `/api/services` (admin) | Create service (model exists: `Service`) |
| PATCH | `/api/services/:id` | Edit/activate/deactivate a service; same for `/api/addons` |
| GET/POST | `/api/settings` | Read/update `business_settings` (table + model exist, unused) |
| GET | `/api/reports/...` | Additional analytics after the MVP |

## 6.10 Error examples

```json
{ "error": "Invalid status. Must be one of: received, washing, ready, claimed" }
```

```json
{ "error": "Invalid claim number format. Expected: LS-YYYYMMDD-NNNN" }
```

```json
{ "error": "Both from and to dates are required (YYYY-MM-DD)" }
```

```json
{ "error": "Date range cannot be longer than one year" }
```

```json
{ "error": "Order not found" }
```
