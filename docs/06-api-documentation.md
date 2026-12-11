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
| Authentication | **None currently.** All endpoints are open. See [07-authentication-authorization.md](07-authentication-authorization.md). |
| Errors | `{ "error": "message" }` with an appropriate HTTP status |

**Security warning:** until authentication is implemented, do not expose this API to the public internet. The “staff” endpoints can be called directly.

## 6.2 Common status codes

| Code | Meaning in this API |
|---|---|
| `200 OK` | Read or update succeeded |
| `201 Created` | Order created |
| `400 Bad Request` | Invalid ID, claim format, filter value, date, transition, or business rule |
| `401 Unauthorized` | Planned; no endpoint enforces it yet |
| `403 Forbidden` | Planned; no endpoint enforces it yet |
| `404 Not Found` | Order/claim not found or unknown route |
| `409 Conflict` | Duplicate claim number or other unique-key collision |
| `500 Internal Server Error` | Unexpected failure; details hidden in production |

Validation failures are produced by `backend/src/middleware/validate.js`. Unexpected domain errors (for example, an unknown service passed during order creation) currently surface as `500`; this is a known gap and should become `400`.

## 6.3 Endpoint summary

| Method | Path | Purpose | Auth |
|---|---|---|---|
| GET | `/health` | Server health (outside `/api`) | Public |
| GET | `/api/services` | Service catalog, add-ons, pricing rules, statuses | Public |
| POST | `/api/quote` | Price quote | Public |
| POST | `/api/change` | Cash change calculation | Public |
| GET | `/api/orders` | List/search/filter orders | Open (staff) |
| POST | `/api/orders` | Create order | Open (staff) |
| GET | `/api/orders/stats` | Dashboard statistics | Open (staff) |
| GET | `/api/orders/:id` | Order detail with history | Open (staff) |
| PATCH | `/api/orders/:id/status` | Advance status | Open (staff) |
| PATCH | `/api/orders/:id/pay` | Mark fully paid | Open (staff) |
| GET | `/api/track/:claimNo` | Public order lookup | Public |
| GET | `/api/reports/unclaimed` | Ready-but-unclaimed orders | Open (staff) |
| GET | `/api/reports/daily` | Daily sales report | Open (staff) |
| GET | `/api/reports/range` | Date-range sales report | Open (staff) |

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

## 6.5 Catalog and pricing

### `GET /api/services`

Returns the hardcoded catalog. No database table is involved.

```json
{
  "services": {
    "wash_only": { "label": "Wash Only", "perKg": 30 },
    "wash_dry": { "label": "Wash & Dry", "perKg": 45 },
    "wash_dry_fold": { "label": "Wash, Dry & Fold", "perKg": 60 },
    "dry_clean": { "label": "Dry Clean", "perKg": 120 },
    "ironing": { "label": "Ironing Only", "perKg": 40 }
  },
  "addons": {
    "fabric_conditioner": 15,
    "stain_treatment": 25,
    "extra_detergent": 10
  },
  "minKg": 3,
  "rushSurcharge": 0.25,
  "statuses": ["received", "washing", "ready", "claimed"]
}
```

### `POST /api/quote`

Request:

```json
{
  "weightKg": 6.5,
  "serviceType": "wash_dry_fold",
  "rush": false,
  "addons": ["fabric_conditioner"]
}
```

Response:

```json
{
  "billableKg": 6.5,
  "ratePerKg": 60,
  "base": 390,
  "addonTotal": 15,
  "rushFee": 0,
  "total": 405
}
```

Rules: billable weight is at least `3` kg; unknown service or add-on returns `400`.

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
| `q` | text | — | Matches claim number, customer name, or phone (`LIKE %q%`) |
| `status` | `received`, `washing`, `ready`, `claimed` | all | Exact match |
| `service` | `wash_only`, `wash_dry`, `wash_dry_fold`, `dry_clean`, `ironing` | all | Exact match |
| `paid` | `paid`, `unpaid` | all | |
| `rush` | `1`, `0`, `true`, `false` | all | |
| `sort` | `newest`, `oldest`, `total`, `waiting` | `newest` | `waiting` orders by `COALESCE(ready_at, created_at)` ascending |
| `page` | positive integer | `1` | |
| `limit` | 1–100 | `50` | Orders page requests 24 |

Response:

```json
{
  "orders": [
    {
      "id": 6,
      "claimNo": "LS-20261210-0001",
      "customerName": "Armel",
      "phone": "09170000000",
      "serviceType": "wash_only",
      "weightKg": 12,
      "rush": false,
      "addons": ["fabric_conditioner"],
      "base": 360,
      "addonTotal": 15,
      "rushFee": 0,
      "total": 375,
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

`counts` respects `q`, `service`, `paid`, and `rush`, but deliberately ignores the active `status` tab so the tabs keep showing totals.

### `POST /api/orders`

Request:

```json
{
  "customerName": "Maria Santos",
  "phone": "09171234567",
  "serviceType": "wash_dry_fold",
  "weightKg": 6.5,
  "rush": false,
  "addons": ["fabric_conditioner"],
  "paid": true,
  "notes": "Separate the whites"
}
```

Response `201 Created`: the full order object, plus `history` containing the initial `received` entry. The server computes all prices and generates the claim number.

Known validation behavior:

- Missing/blank customer name → `400`.
- Unknown service, non-positive weight, or unknown add-on → currently `500` because the pricing error is not mapped to a business error. Planned fix: `400`.
- Duplicate generated claim number → `409`.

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

Returns the order plus `history`:

```json
{
  "id": 6,
  "claimNo": "LS-20261210-0001",
  "status": "claimed",
  "history": [
    { "id": 1, "orderId": 6, "status": "received", "changedAt": "2026-12-10T02:00:00.000Z" },
    { "id": 2, "orderId": 6, "status": "washing", "changedAt": "2026-12-10T03:00:00.000Z" },
    { "id": 3, "orderId": 6, "status": "ready", "changedAt": "2026-12-10T05:00:00.000Z" },
    { "id": 4, "orderId": 6, "status": "claimed", "changedAt": "2026-12-10T06:00:00.000Z" }
  ]
}
```

Non-numeric or non-positive ID → `400`; missing order → `404`.

### `PATCH /api/orders/:id/status`

Request:

```json
{ "status": "washing" }
```

Only the next status is accepted (`received → washing → ready → claimed`). Skipping or reversing returns `400`, for example:

```json
{ "error": "Cannot change status from received to ready" }
```

Response: updated order with history. Making an order `claimed` also sets `paid = 1` and `claimed_at`.

### `PATCH /api/orders/:id/pay`

No request body required.

Response: updated order with `"paid": true` and history. This marks the full total paid; there is no partial-payment representation.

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
    { "id": 1, "orderId": 8, "status": "received", "changedAt": "2026-12-11T01:00:00.000Z" },
    { "id": 2, "orderId": 8, "status": "washing", "changedAt": "2026-12-11T02:00:00.000Z" }
  ]
}
```

Privacy: only the first word of the customer name is returned; phone, notes, and the order’s own `id` are omitted. `serviceType` is returned as a display label. Malformed format → `400`; unknown claim → `404` with `"No order found for that claim stub number"`.

> Minor leak: each `history` entry still carries `orderId` (as shown above). It is redundant but should be stripped when the tracking payload is tightened.

**Gaps:** no expected completion date and no rate limiting.

## 6.8 Reports

### `GET /api/reports/unclaimed?minDays=0`

Returns an array of orders with `status = 'ready'`, each with `daysWaiting`:

```json
[
  {
    "id": 9,
    "claimNo": "LS-20261211-0003",
    "customerName": "Tess",
    "phone": "09170000003",
    "serviceType": "dry_clean",
    "weightKg": 2.2,
    "total": 385,
    "paid": true,
    "status": "ready",
    "readyAt": "2026-12-07T02:00:00.000Z",
    "daysWaiting": 4
  }
]
```

`minDays` is a non-negative integer; invalid values → `400`. This is a staff report and currently includes phone; it must be protected once authentication exists.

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

These do **not** exist yet; they are listed so the API contract can be reviewed before implementation.

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/auth/login` | Authenticate and start a session |
| POST | `/api/auth/logout` | End the session |
| GET | `/api/auth/me` | Current user and role |
| GET/POST | `/api/employees` | List/create employees |
| PATCH | `/api/employees/:id` | Edit or deactivate an employee |
| GET/POST | `/api/customers` | Search/create customers |
| PATCH | `/api/customers/:id` | Update customer details |
| GET/POST | `/api/services` (admin) | Manage services and prices (current GET is read-only catalog) |
| PATCH | `/api/services/:id` | Edit/activate/deactivate a service |
| POST | `/api/orders/:id/payments` | Record a full or partial payment |
| GET | `/api/orders/:id/payments` | Payment history |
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
