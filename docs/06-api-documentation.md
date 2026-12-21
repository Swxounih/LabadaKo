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

**Security warning:** staff endpoints require a session, and `/api/employees` + `/api/settings` additionally require the `OWNER` role (`403` otherwise, live-verified). Reports and services-management are still open to any authenticated user, login is not rate-limited, and sessions are in-memory. Do not expose this API to the public internet until those gaps close. See [07-authentication-authorization.md](07-authentication-authorization.md).

## 6.2 Common status codes

| Code | Meaning in this API |
|---|---|
| `200 OK` | Read or update succeeded |
| `201 Created` | Order created |
| `400 Bad Request` | Invalid ID, claim format, filter value, date, transition, or business rule |
| `401 Unauthorized` | Missing/invalid/expired session, bad credentials, or deactivated account (staff endpoints + `/api/auth/me`) |
| `403 Forbidden` | Authenticated but lacking permission — returned by OWNER-only routes (`/api/employees`, `/api/settings`) |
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
| PATCH | `/api/auth/me` | Update own given/middle/surname/phone (role/active/username in body ignored) | Authenticated |
| POST | `/api/auth/change-password` | Change own password (current password required, min 8) | Authenticated |
| GET | `/api/services` | Service catalog, add-ons, pricing rules, statuses | Public |
| GET | `/api/public/info` | Public shop info + delivery config + active zones | Public |
| POST | `/api/quote` | Price quote | Public |
| POST | `/api/change` | Cash change calculation | Public |
| GET | `/api/orders` | List/search/filter orders | Authenticated |
| POST | `/api/orders` | Create order | Authenticated |
| GET | `/api/orders/stats` | Dashboard statistics | Authenticated |
| GET | `/api/orders/:id` | Order detail with history + add-ons | Authenticated |
| GET | `/api/orders/:id/events` | Live order updates (SSE `order-status` events) | Authenticated |
| PATCH | `/api/orders/:id/status` | Advance status (requires `changedBy`) | Authenticated |
| PATCH | `/api/orders/:id/pay` | Mark fully paid (legacy; no payment row) | Authenticated |
| POST/GET | `/api/orders/:id/payments` | Record/list payments | Authenticated |
| POST | `/api/orders/:id/weigh` | Record pickup weight, compute pending price | Authenticated |
| GET/POST/PATCH | `/api/customers`, `/api/employees`, `/api/services` (admin), `/api/settings` | Management modules (see §6.9) | Authenticated; employees/settings **OWNER only (403)** |
| GET | `/api/deliveries` | Delivery queue (filters + status counts) | Authenticated |
| GET | `/api/deliveries/config` | Delivery settings + active zones | Authenticated |
| GET | `/api/deliveries/riders` | Assignable active staff riders | Authenticated |
| GET | `/api/deliveries/:id` | Delivery leg detail | Authenticated |
| PATCH | `/api/deliveries/:id/assign` | Assign rider `{ riderId }` | Authenticated |
| PATCH | `/api/deliveries/:id/unassign` | Return assigned leg to `scheduled` | Authenticated |
| PATCH | `/api/deliveries/:id/dispatch` | Mark `out_for_delivery` | Authenticated |
| PATCH | `/api/deliveries/:id/deliver` | Complete leg (optional `weightKg` / `payment`) | Authenticated |
| PATCH | `/api/deliveries/:id/fail` | Mark `failed` `{ reason }` | Authenticated |
| PATCH | `/api/deliveries/:id/cancel` | Cancel leg `{ reason }` | Authenticated |
| GET/POST/PATCH/DELETE | `/api/settings/delivery-zones`, `/api/settings/delivery-zones/:id` | Zone admin (see §6.9) | **OWNER only (403)** |
| GET | `/api/track/:claimNo` | Public order lookup | Public |
| GET | `/api/track/:claimNo/events` | Live public status updates (SSE `order-status` events) | Public |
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

### `PATCH /api/auth/me`

Self-service name update for **any** signed-in role. Body may contain `givenName`, `middleName`, `surname`, optional `phone` — given/surname must be non-empty when present, middle name may be blank/`null`. Any `roleId`/`active`/`username`/`id` keys are ignored (identity comes from the session; no self-promotion). Returns `{ user, permissions }`.

### `POST /api/auth/change-password`

Self-service password change. Body `{ currentPassword, newPassword }`: current password is verified (`400` if wrong), new password must be ≥ 8 characters and different from the current one. On success the hash is replaced and the session ID is regenerated (user stays signed in). There is **no self-service recovery**: staff who forgot their password are reset by the OWNER via `PATCH /api/employees/:id/password`.

## 6.5 Catalog and pricing

### `GET /api/services`

Returns the **database-backed** catalog (`services`/`addons` tables; verified live 2026-12-11). These DB values drive pricing (see quote below):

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

### `GET /api/public/info`

Public shop info + delivery configuration for the Landing and Intake pages (no auth, no sensitive fields):

```json
{
  "shopName": "LabadaKo",
  "address": "123 Rizal St, San Roque",
  "phone": "09171234567",
  "email": "hello@labadako.ph",
  "hours": { "monday": "7:00 AM - 7:00 PM", "tuesday": "…", "sunday": "Closed" },
  "deliveryEnabled": true,
  "deliveryMunicipality": "Your Municipality",
  "deliverySlots": ["8:00 AM - 12:00 PM", "1:00 PM - 5:00 PM"],
  "deliveryInstructions": "We deliver within the covered zones only.",
  "zones": [
    { "id": 1, "name": "Zone 1", "fee": 50, "etaText": "2-3 days" }
  ]
}
```

Only **active** zones are returned. Settings defaults are neutral placeholders (`Your Municipality`, placeholder Zone 1, neutral slots/instructions) until the owner edits them in Settings.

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

Response (DB-driven pricing, live-verified 2026-12-11):

```json
{
  "billableKg": 6.5,
  "ratePerKg": 90,
  "base": 585,
  "addonTotal": 20,
  "rushFee": 0,
  "total": 605
}
```

Rules: the service is resolved by code (case-insensitive at the DB unique index), billable weight is at least the service's `min_kg`; flat add-ons add their price, `percent` add-ons add a percentage of base; unknown/inactive service or add-on → `400`. Add-ons may be sent as `{code}` objects or legacy string codes. Note: selecting both the rush flag and the percent-type `rush` add-on applies both surcharges.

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
| `q` | text | — | Matches claim number, linked-customer given/middle/surname, or walk-in given/middle/surname (`LIKE %q%`); phone fields match on the query's digits only (phones are stored digits-only, so spaced input like `0917 000` works). Fixed 2026-12-11: the total-count query previously lacked the customers join and any `q` search returned `500` |
| `status` | `received`, `washing`, `ready`, `claimed` | all | Exact match |
| `serviceId` | positive integer | all | **v2.** (`service=<code>` is still accepted by the validator but **ignored** by the list — the frontend currently sends it, so its service filter no-ops) |
| `customerId` / `userId` | positive integer | all | v2 filters, unvalidated |
| `paid` | `paid`, `unpaid` | all | Matches the retained boolean flag |
| `rush` | `1`, `0`, `true`, `false` | all | |
| `sort` | `newest`, `oldest`, `total`, `waiting` | `newest` | In the All view (no `status`) with `newest`, **open rush orders sort first** (`(rush=1 AND status<>'claimed') DESC, id DESC`); claimed rush orders keep chronological position. Other sorts and status-filtered views keep pure ordering. `waiting` orders by `COALESCE(ready_at, created_at)` ascending |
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

`counts` respects `q`, `serviceId`, `customerId`, `paid`, `rush`, and `userId`, but deliberately ignores the active `status` tab so the tabs keep showing totals. (Frontend consumers were migrated to the nested v2 fields in the fix waves — Dashboard latest-orders and the Reports unclaimed table read `customer.fullName`/`service.name`.)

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

Either a linked `customerId` **or** walk-in given+surname is required; `serviceId`, `userId`, and a positive `weightKg` are required by the service layer. Response `201 Created`: the full v2 order object plus `history` (initial `received` entry) and `addons` (from `order_addons`). The server computes prices from DB catalog rows (see §6.5) and generates the claim number; order + add-ons + initial history are written in one transaction.

Known validation behavior:

- Missing customer (no `customerId` and incomplete walk-in name), missing `serviceId`/`userId`, or non-positive weight → `400` from the service layer.
- Unknown/inactive service or add-on id → `400` (`badRequest` from the model layer; id-count mismatch is rejected).
- Nonexistent FK ids (customer/service/user) → `400` via the FK error mapping; duplicate generated claim number → `409`.
- Pricing uses current DB catalog rows (rate, per-service `min_kg`, add-on price/type) snapshotted onto the order (live-verified create with add-ons → `201`).
- Optional `initialPayment: { tenderedAmount, method, reference }` records an upfront payment **atomically in the same transaction** as the order: tendered must cover the total (short tendering → `400`, nothing created; no partial upfront payments), applied amount equals the total, and excess tendered is stored as `change_due` with `paid` set. Invalid method, non-positive tendered, or missing non-cash reference → `400` before anything is created. The legacy `paid: true` flag (no payment row) remains accepted for API compatibility but the UI no longer sends it.

**Pickup & delivery fields (optional):** `fulfillmentType` (`dropoff` default | `pickup` | `delivery` | `pickup_and_delivery`), `deliveryAddress`, `deliveryStreet` (street / house / unit no., required for any pickup/delivery flow, max 200 chars; send the manual address text when the directory fallback is used), `deliveryBarangayCode` (optional; when the selected zone is tied to a PSGC barangay the address's barangay code must match it), `deliveryZoneId`, and per-leg scheduling: `pickupDate`/`pickupSlot` for the pickup leg and `returnDate`/`returnSlot` (aliases `deliveryDate`/`deliverySlot`) for the return leg. Dates are `YYYY-MM-DD` and cannot be in the past; slots must exactly match one of `business_settings.delivery_slots`; the zone must be active; delivery must be enabled in settings. The server snapshots the zone name/ETA and flat fee per leg, adds `∑ leg fees` to `order.deliveryFee` and `order.total`, and inserts one `deliveries` row per leg in the same creation transaction.

- **Pickup flow (`pickup` / `pickup_and_delivery`):** omit `weightKg` (or send `null`) and `initialPayment`. The order is created with `weightKg: null`, `pricePending: true`, zero base/addons/rush/total (delivery fee is still snapshotted; `total = deliveryFee`), and a claim number immediately. Upfront payment on a pending order → `400`. The price stays pending until the rider records the actual weight (`POST /api/orders/:id/weigh` or the `weightKg` field on pickup-leg deliver), computed from the DB catalog (service price/min kg + saved add-on snapshots + rush + delivery fee).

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
  "pendingPriceCount": 0,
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
- `pendingPriceCount` = pickup orders with `weight_kg IS NULL` (awaiting rider weigh-in); these orders are excluded from `lifetimeSales`, `totalRevenue`, `outstandingBalance`, `unpaidCount`, and `avgTicket`.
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

`changedBy` (the acting user's id) is **required** — missing it returns `400`. Both the orders tile and the detail drawer pass the signed-in user's id (the drawer's former hardcoded `1` fallback was removed). Only the next status is accepted (`received → washing → ready → claimed`). Skipping or reversing returns `400`, for example:

```json
{ "error": "Cannot change status from received to ready" }
```

Response: updated order with history. Claiming is **pay-before-release**: transitioning to `claimed` requires recorded payments covering the total (or a legacy `paid` flag from before payment recording) — otherwise `400 "Collect the full payment before claiming this order"`. A successful claim sets `claimed_at` only; `paid` derives from payments. Additional gates: `received → washing` is rejected while the order is price-pending (no weight yet), and manual `claimed` is rejected while an open (`scheduled`/`assigned`/`out_for_delivery`/`failed`) return delivery leg exists — complete the leg via `/api/deliveries/:id/deliver` instead, which claims the order automatically.

### `POST /api/orders/:id/weigh`

Body: `{ "weightKg": 4.5 }` (positive, ≤ 9999.99, rounded to 2 decimals). Only valid for `pickup` / `pickup_and_delivery` orders that have no recorded weight yet (second call → `400`). Recomputes base/add-on/rush from the **current DB catalog** using the add-on snapshots saved on the order, adds `deliveryFee`, sets `weighed_at`/`weighed_by`, publishes the update to staff/public SSE streams, and returns the full order with `history`, `addons`, `payments`, `paidAmount`, `deliveries`, `pricePending: false`, `weightKg`. The same logic runs implicitly when a pickup leg is delivered with `weightKg`.

### `PATCH /api/orders/:id/pay`

No request body required.

Response: updated order with `"paid": true`. Legacy behavior: sets the boolean flag only — **writes no `payments` row**, so payment-date reporting cannot use it. The UI no longer calls this endpoint (order tiles open the drawer to record a proper payment instead); it remains for API compatibility. There is no partial-payment representation on this endpoint.

### `POST /api/orders/:id/payments` and `GET /api/orders/:id/payments`

Registered and live-verified (full-settlement flow; partial amounts rejected by policy):

- `POST` body: `{ "amount": 100, "tenderedAmount": 150, "method": "cash", "reference": null, "notes": null }` — `amount > 0` and a valid `method` (`cash|ewallet|bank_transfer|card|other`) are required; `reference` is required for non-cash methods. `receivedBy` is taken from the **session user** (body value ignored). For cash, `tenderedAmount` (cash handed over) must be ≥ `amount`; the server computes and stores `change_due = tendered − amount` (non-cash is exact: tendered = amount, change 0). The amount must **equal the remaining balance exactly** — partial and overpayments are rejected `400` (the insert transaction also rolls back as a backstop). Flips `orders.paid = 1` when cumulative payments reach the total. Response `201`: `{ "order": <order with history/addons/payments/paidAmount>, "payment": <payment row incl. tenderedAmount/changeDue> }`.
- `GET` response: payment rows for the order with `receivedBy` resolved to a user object. The order detail payload (`GET /api/orders/:id`) also embeds `payments` and the summed `paidAmount`, which the drawer uses for balance display.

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

Privacy: only the first word of the customer name is returned; phone, notes, address, and the order’s own `id` are omitted. `serviceType` is returned as a display label. Malformed format → `400`; unknown claim → `404` with `"No order found for that claim stub number"`.

**Pickup & delivery fields** (whitelisted projection in `trackController.toPublicStatus`/`toPublicDelivery`, covered by `backend/tests/delivery.test.js`): `fulfillmentType`, `deliveryFee`, `pricePending`, and `deliveries[]` where each leg contains only `{ kind, status, scheduledDate, slotLabel, zoneName, zoneEta, fee, riderName, riderPhone, dispatchedAt, deliveredAt, events: [{ status, changedAt }] }`. Delivery address, zone id, rider ids/usernames, staff `changedBy`, failure reasons, and internal ids are **never** exposed.

**Live updates (SSE):** `GET /api/track/:claimNo/events` streams the same public fields as `order-status` events (initial snapshot, then status/payment/**delivery** changes; 25s heartbeat). The tracking page subscribes after a successful lookup until the order is claimed and no delivery leg is open. Staff equivalent: `GET /api/orders/:id/events` (authenticated, full order payload) used by the order drawer. Both are in-memory/single-process fan-out (`backend/src/realtime/orderEvents.js`) — matching the existing in-memory session constraint.

> Resolved: v2 history entries originally exposed staff `changedBy {id, username, fullName}` to anonymous callers; `trackController` now maps public history to `{status, changedAt}` only (live-verified). Keep it that way (FR-092).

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

`minDays` is a non-negative integer; invalid values → `400`. Authenticated staff only (OWNER intended; reports role enforcement still pending a business decision). The frontend unclaimed table/CSV read the nested v2 fields (`customer.fullName/phone`, `service.name`).

### `GET /api/reports/daily?date=YYYY-MM-DD`

`date` defaults to today in Asia/Manila. Response:

```json
{
  "date": "2026-12-11",
  "orderCount": 2,
  "pricedOrders": 2,
  "pendingCount": 0,
  "totalKg": 10.2,
  "totalSales": 690,
  "deliveryFees": 0,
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
    "pricedOrders": 6,
    "pendingCount": 0,
    "kg": 35.7,
    "sales": 1768,
    "collected": 1768,
    "receivable": 0,
    "deliveryFees": 0,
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
    { "date": "2026-12-04", "orders": 1, "kg": 6.5, "sales": 405, "collected": 405, "deliveryFees": 0 }
  ]
}
```

`byDay` includes every date in the range, including days with no orders. Dates are matched with `DATE(created_at)`; the database and Node process are expected to run in Asia/Manila (or a compatible local timezone).

**Pending pickup orders:** orders without a recorded weight (`weightKg: null`, price pending) are counted in `orders`/`orderCount` (and `byDay[].orders`) but excluded from `kg`, `sales`, `collected`, `receivable`, `deliveryFees`, `avgTicket`/`averageOrder`, and `byService`; they are reported separately as `pendingCount` (and `pricedOrders` shows how many were priced).

## 6.9 Management modules

All require a session. **Employees and settings are OWNER-only (`403` for EMPLOYEE)**; customers and services/add-ons management are available to any authenticated staff (by design decision matching the sidebar).

| Method | Path | Purpose | Access |
|---|---|---|---|
| GET/POST/PATCH | `/api/customers`, `/api/customers/:id`, `/api/customers/search/phone/:phone` | List/search (+`q`, page, limit), create, update, find-by-phone (intake duplicate check) | Authenticated |
| GET/POST/PATCH | `/api/employees`, `/api/employees/:id`, `/api/employees/:id/password` | List/search, create (username/password/names/**phone**/roleId/active), update (password excluded), change password | **OWNER** |
| GET/POST | `/api/employees/roles/list`, `/api/employees/permissions/list`, `/api/employees/roles/:roleId/permissions` | Role/permission matrix read + replace-role-permissions | **OWNER** |
| GET/POST/PATCH | `/api/services/list`, `/api/services`, `/api/services/:id`, `/api/services/:id/deactivate` | Service CRUD (`?activeOnly=false` for management lists) | Authenticated |
| GET/POST/PATCH | `/api/services/addons/list`, `/api/services/addons`, `/api/services/addons/:id`, `…/deactivate` | Add-on CRUD (mounted under `/services` — frontend `addonsApi` targets these paths) | Authenticated |
| GET/PATCH | `/api/settings`, `/api/settings/hours/:day`, `/api/settings/open/:day` | Business settings singleton; PATCH accepts flat fields or nested `{hours:{monday,…}}` (flattened server-side), plus `deliveryEnabled`, `deliveryMunicipality`, `deliverySlots` (array), `deliveryInstructions` | **OWNER** |
| GET/POST/PATCH/DELETE | `/api/settings/delivery-zones`, `/api/settings/delivery-zones/:id` | List/create/update/hide/delete delivery zones (`{name, fee, etaText, active, sortOrder}`); delete is safe for past deliveries (zone name/fee snapshotted, `zone_id` set NULL) | **OWNER** |

Note the routing subtlety: public `GET /api/services` (catalog) is registered before the protected management router, so the public catalog shape in §6.5 remains the response for that exact route; management reads use `/api/services/list`.

## 6.9b Deliveries

All routes require a session (any staff role). Rules live in `backend/src/services/deliveryService.js`; pure transitions/fee math in `backend/src/utils/delivery.js`.

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/deliveries` | Queue with filters (`status` incl. `all`/`active`, `kind` `pickup`/`return`, `date`, `q`, pagination). Returns `{ deliveries, counts: { all, active, scheduled, assigned, out_for_delivery, delivered, failed, cancelled } }`. Each row includes rider `{id, username, fullName, phone, active}`, order summary `{id, claimNo, status, fulfillmentType, serviceCode, serviceName, total, paid, weightKg, pricePending, customerName, customerPhone}`, zone snapshot, fee, schedule, timestamps, and events. |
| GET | `/api/deliveries/config` | Effective delivery config: `deliveryEnabled`, `deliveryMunicipality`, `deliverySlots`, `deliveryInstructions`, active `zones[{id,name,fee,etaText}]`. |
| GET | `/api/deliveries/riders` | Active staff accounts formatted for assignment. |
| GET | `/api/deliveries/:id` | One leg with rider, order summary, and events. |
| PATCH | `/api/deliveries/:id/assign` | Body `{ riderId }`. Rider must be an active account. Allowed from `scheduled` or retry from `failed`; records an `assigned` event. |
| PATCH | `/api/deliveries/:id/unassign` | Only from `assigned`; returns leg to `scheduled` with rider cleared and an event. |
| PATCH | `/api/deliveries/:id/dispatch` | Only from `assigned`; sets `out_for_delivery` + `dispatched_at`. |
| PATCH | `/api/deliveries/:id/deliver` | Only from `out_for_delivery`. **Pickup leg:** if order is price-pending, body must include `weightKg` (validated/weighed first, weight becomes order weight/price). **Return leg:** order must be `ready` or `claimed`; if the order is not fully paid, body must include `payment: { method, reference?, tenderedAmount?, notes? }` to settle the remaining balance atomically (cash change computed; non-cash needs reference); delivery then moves a `ready` order to `claimed`. Response `{ delivery, order }` (order includes `deliveries`, `history`, `payments`, `paidAmount`). |
| PATCH | `/api/deliveries/:id/fail` | Only from `out_for_delivery`; body `{ reason }` required (≤ 255 chars); sets `failed_at`/`failure_reason`. |
| PATCH | `/api/deliveries/:id/cancel` | From `scheduled` or `assigned` (or `failed`); optional `{ reason }`. |

Transitions are strictly validated (`400` otherwise): `scheduled → assigned|cancelled`; `assigned → out_for_delivery|scheduled|cancelled`; `out_for_delivery → delivered|failed`; `failed → assigned|cancelled`; `delivered`/`cancelled` are terminal. Every leg change republishes the detailed order to staff and (via projection) public SSE streams.

## 6.10 Planned endpoints (PLANNED)

These do **not** exist yet. Auth, payments, customers, employees, services-admin, and settings endpoints from earlier revisions now exist (§6.4b, §6.6, §6.9).

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/orders/:id/payments` (receipts/refunds) | Payment receipt generation and refund recording (recording itself exists, §6.6) |
| GET | `/api/reports/...` | Additional analytics after the MVP (incl. collected-by-payment-date attribution) |

## 6.11 Error examples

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
