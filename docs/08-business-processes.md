# 08 — Business Processes

This document describes how the shop actually works in the current build and calls out where a manual step or missing feature remains. Diagrams use Mermaid.

## 8.1 Walk-in order intake

**Current flow:** an employee opens **Orders → New order**, types the customer’s name and phone, enters the weight, selects one service, optionally adds add-ons and rush, marks whether payment was collected upfront, and submits. The API computes the price, creates the claim number, stores the order as `received`, and the detail drawer opens so the stub can be reviewed or printed.

```mermaid
flowchart TD
  A[Customer arrives with laundry] --> B[Staff opens New order]
  B --> C[Enter name and phone]
  C --> D[Weigh the bag and enter kg]
  D --> E[Select service]
  E --> F{Add-ons or rush?}
  F -->|Yes| G[Select add-ons / enable rush]
  F -->|No| H[Continue]
  G --> H
  H --> I{Paid upfront?}
  I -->|Yes| J[Enable Paid upfront]
  I -->|No| K[Leave unpaid]
  J --> L[Quote shown by API]
  K --> L
  L --> M[Create order]
  M --> N[API computes price and claim no]
  N --> O[Order saved as received + history entry]
  O --> P[Detail drawer opens]
  P --> Q{Print stub?}
  Q -->|Yes| R[Browser print dialog]
  Q -->|No| S[Close drawer]
```

**Implemented:** form, live quote, server price, claim number, `received` status, history, detail drawer, browser print.
**Not implemented:** customer registry selection, editing an order after creation, automatic stub printing on submit, direct PDF download.

### Customer creation

There is no customer registration step. The order stores `customer_name` and `phone` directly. A customer record that can be reused across visits is **PLANNED**. Walk-ins therefore work without an account, but duplicate records are possible.

## 8.2 Pricing rule

Pricing is authoritative on the server (`backend/src/utils/pricing.js`).

```text
billableKg = max(weightKg, 3)
base       = billableKg × service rate
addons     = sum of selected flat add-on prices
rushFee    = rush ? base × 0.25 : 0
total      = base + addons + rushFee
```

| Service | Rate per kg |
|---|---|
| Wash Only | ₱30 |
| Wash & Dry | ₱45 |
| Wash, Dry & Fold | ₱60 |
| Dry Clean | ₱120 |
| Ironing Only | ₱40 |

| Add-on | Flat price |
|---|---|
| Fabric conditioner | ₱15 |
| Stain treatment | ₱25 |
| Extra detergent | ₱10 |

The customer is charged for at least 3 kg even if the bag weighs less. The quote endpoint and order creation use the same function, so the displayed total matches the stored total.

## 8.3 Order confirmation and claim stub

After creation, the order receives a claim number:

```text
LS-YYYYMMDD-NNNN
```

The date is generated from the server clock; the sequence is the count of existing orders with that day’s prefix plus one. The stub shows the claim number, customer, service, weight, add-ons, received date, total, and payment state.

**Known caveats:**

- The sequence is not protected against simultaneous inserts; the unique index prevents duplicates but one request can fail with `409`.
- The prefix uses the server’s UTC date, while the shop calendar is Asia/Manila. Near midnight the prefix may be one day off.
- The “Create & print stub” button currently creates the order and opens the detail drawer; printing is a separate click on **Print stub**.
- Printing uses the browser print dialog. A receipt printer or automatic PDF download is **PLANNED**.

## 8.4 Payments

Payment is recorded as `payments` rows (amount applied, tendered cash, change due, method, reference, receiving user); the order's `paid` flag is derived from them. **Partial payments are not accepted** (business decision, 2026-12-11): every recording must settle the remaining balance in full.

```mermaid
flowchart TD
  A[Order created] --> B{Paid upfront?}
  B -->|Yes, tendered covers total| C[Payment row + change stored, paid = 1]
  B -->|No| D[paid = 0, no payment row]
  D --> E[At pickup: record full remaining payment<br/>tendered/change/method/reference]
  E --> C
  C --> G{Order claimed?}
  G -->|Yes, fully paid| H[Claimed: claimed_at + history]
  G -->|Unpaid| I[Claim blocked 400 — record payment first]
```

**Implemented:** upfront payment recorded atomically with order creation (tendered ≥ total, excess = change); drawer payment recording with tendered/change, method whitelist, non-cash reference requirement, session-attributed receiver, and overpay/lesser-amount rejection with rollback; payment history in the drawer; pay-before-release claim gate (legacy `paid` flags grandfathered). Collected/receivable report totals are still derived from the flag by order date.
**Not implemented:** payment receipts, refunds/voids (a mis-recorded payment has no correction path yet), reports attributed by payment date.
**Legacy paths still present in code:** `PATCH /orders/:id/pay` (flag-only) and the create-time `paid` flag remain API-compatible but the UI no longer uses them — staff pay via the drawer/intake so every payment has a row.

## 8.5 Laundry processing and status updates

The lifecycle is strictly linear:

```mermaid
stateDiagram-v2
  [*] --> received: Order created
  received --> washing: Start washing
  washing --> ready: Mark ready (sets ready_at)
  ready --> claimed: Hand over (requires full payment; sets claimed_at)
  claimed --> [*]
```

Rules enforced by the service layer:

- Only the next status in the sequence is accepted.
- Invalid status names return `400`.
- Every transition appends a row to `order_status_history` (v2 name; includes the acting user as `changed_by`).
- `ready` sets `ready_at`; `claimed` sets `claimed_at` and is blocked (`400`) until recorded payments cover the total (legacy `paid` flags grandfathered).
- There is no backward transition and no cancellation.

**Not implemented:** separate drying/folding steps, cancellation, and reopening a claimed order. (Employee attribution per change *is* recorded via `changed_by` since v2, using the signed-in user.)

### Staff interaction

- The Orders page shows one ticket per order with the next action button.
- The detail drawer shows the full progress timeline, price breakdown, history, payment action, and print action.
- The Dashboard groups orders into received, washing, ready, and claimed, and highlights overdue ready orders, open rush orders, and unpaid orders.

## 8.6 Order completion and release

“Claims” means the customer has picked up the laundry. Marking an order claimed:

1. Requires full payment first: recorded payments must cover the order total (legacy `paid` flags from before payment recording are grandfathered). Unpaid claims are rejected with `400` — staff record the payment in the drawer, then claim.
2. Sets `status = 'claimed'`.
3. Sets `claimed_at` to the current time.
4. Appends a `claimed` history entry.

The order remains searchable and appears in reports. The customer tracking page shows the final “picked up” message. Payment is a full remaining-balance settlement only — tendered cash and change are recorded on the payment row at collection time (intake upfront or drawer), never fabricated at claim time.

## 8.7 Customer notification

**Not implemented.** There is no SMS or email integration. Staff must contact customers manually. The customer’s phone is optional and stored on the order; it is not exposed by the public tracking API.

Planned options are listed in [12-future-improvements.md](12-future-improvements.md).

## 8.8 Public order tracking

```mermaid
sequenceDiagram
  participant C as Customer
  participant P as Tracking page
  participant API as Express API
  participant DB as MySQL

  C->>P: Enter claim number
  P->>API: GET /api/track/:claimNo
  API->>API: Validate LS-YYYYMMDD-NNNN
  API->>DB: SELECT order + status history
  alt Found
    DB-->>API: Order row and history
    API->>API: Strip phone, notes, internal ID
    API-->>P: Public-safe order
    P-->>C: Status, progress, amount, dates
  else Not found
    API-->>P: 404 No order found
    P-->>C: Friendly error and retry
  end
```

**Privacy:** the API returns only the first name, service label, weight, total, paid flag, status, timestamps, status history, and whitelisted delivery fields (leg kind/status/date/slot/zone name/ETA/fee, rider name/optional phone, leg timestamps, event statuses). Phone, notes, address, and internal identifiers are excluded.

**Gaps:** no expected completion date, no rate limiting, and anyone who guesses a claim number can see the order’s amount and status.

## 8.9 Reporting process

1. Staff open **Reports**.
2. Sales tab: choose Today, Yesterday, Last 7 days, This month, or a custom range.
3. The API aggregates orders created in that range and returns summary, previous-period comparison, service mix, and daily points.
4. Staff can toggle the chart metric (sales, orders, kilos), export CSV, or print.
5. Unclaimed tab: choose a minimum wait and review ready orders, with days waiting and an **Open** link back to the order.

Reports count orders by `created_at`, not by payment date. A sale is “collected” when the order’s `paid` flag is true, regardless of when it was paid. This is a simplification to revisit when a payments table exists.

## 8.10 Daily shop routine (current)

| Step | System support |
|---|---|
| Open the shop and review workload | Dashboard pipeline and needs-attention |
| Take in bags | Intake drawer, live quote, claim stub |
| Update progress | Orders tiles / detail drawer |
| Collect payment | Mark paid, or automatic on claim |
| Check overdue pickups | Unclaimed report, dashboard attention |
| Close the day | Reports → Today (sales, collected, receivable) |
| Answer customer questions | Public tracking by claim number |

## 8.11 Pickup & delivery flow (implemented)

Fulfillment is chosen per order: **Drop-off** (existing flow), **Pickup**, **Delivery** (clean laundry returned to customer), or **Pickup + delivery**. The laundry workflow (`received → washing → ready → claimed`) is unchanged; delivery legs run alongside it on their own lifecycle.

1. **Booking:** Staff pick the delivery zone (flat fee per leg, snapshotted on each leg), enter one delivery address, choose a date (today or later) and a preset time slot for each leg from Settings. One zone/address applies to the order. The order total adds the fee once per leg (pickup + return = 2 × zone fee). Delivery must be enabled and the zone active.
2. **Pickup flow (no weight estimate):** for `pickup` / `pickup_and_delivery`, intake does not ask for weight or upfront payment. The order is created immediately with a claim number and `pricePending` (weight null, base/add-ons/rush/total zero, delivery fees snapshotted). It cannot advance to `washing` and cannot take upfront payment until weighed; it is excluded from sales totals/average ticket in reports and dashboard stats, and shown as pending.
3. **Doorstep weigh-in:** when the rider completes the pickup leg (`deliver`), they must enter the actual weight (or staff use `POST /api/orders/:id/weigh`). The server computes base/add-ons/rush from the current DB catalog (honouring saved add-on snapshots and service minimums), adds the delivery fee, and marks the order weighed. Weight can only be recorded once.
4. **Delivery legs:** each leg is created `scheduled`. Staff assign an active staff account as rider, then dispatch (`out_for_delivery`), then complete (`delivered`). If a delivery fails (customer absent, etc.) staff record a reason (`failed`) and can reassign to retry, or cancel the leg. Riders are existing active users; their name (and optional phone from Profile/Employees) is shown to the customer on tracking.
5. **Return delivery & COD:** a return leg can be dispatched once the order is past intake; it can only be marked `delivered` when the order is `ready` (or already `claimed`) and fully paid. If not fully paid, staff/rider record the remaining balance with the delivery (`cash` with optional tendered amount/change, or non-cash with reference); the payment row is written and the order moves to `claimed` in the same action. Manual `claimed` is blocked while an open return leg exists.
6. **Rider queue:** the **Deliveries** page lists all legs with status tabs/counts, kind, date, and search filters. The order detail drawer shows the legs with assignment/dispatch/weigh/COD/fail/cancel controls.
7. **Customer tracking:** tracking shows fulfillment badge, delivery legs (date, slot window/ETA, zone, fee), rider name/phone while the leg is open, live SSE updates, pending weight state, and “Pay on delivery” when a return leg exists.

**Deferred / known limitations:** one address per order (no per-leg address), no rider route optimisation or live GPS, no automatic failed-delivery retries, no customer notifications, no editable legs after creation (cancel/rebook not implemented), and the public tracking stream itself is not rate-limited.
