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

Payment is represented by a boolean `paid` flag.

```mermaid
flowchart TD
  A[Order created] --> B{Paid upfront?}
  B -->|Yes| C[paid = 1]
  B -->|No| D[paid = 0]
  D --> E{Customer pays at pickup?}
  E -->|Yes| F[Mark paid action]
  F --> C
  C --> G{Order claimed?}
  G -->|Yes| H[Status update sets paid = 1]
  G -->|No| I[Remains paid]
```

**Implemented:** full payment at intake or later, automatic paid on claim, collected/receivable totals derived from the flag.
**Not implemented:** amount paid, payment method, partial payment, change calculation in the UI (the API has `/api/change`), payment history, receipts, refunds.
**Risk:** marking “paid” has no record of who collected the money or how. This must be addressed before production use.

## 8.5 Laundry processing and status updates

The lifecycle is strictly linear:

```mermaid
stateDiagram-v2
  [*] --> received: Order created
  received --> washing: Start washing
  washing --> ready: Mark ready (sets ready_at)
  ready --> claimed: Hand over (sets claimed_at, paid = 1)
  claimed --> [*]
```

Rules enforced by the service layer:

- Only the next status in the sequence is accepted.
- Invalid status names return `400`.
- Every transition appends a row to `order_status_history` (v2 name; includes the acting user as `changed_by`).
- `ready` sets `ready_at`; `claimed` sets `claimed_at` and `paid`.
- There is no backward transition and no cancellation.

**Not implemented:** separate drying/folding steps, cancellation, and reopening a claimed order. (Employee attribution per change *is* recorded via `changed_by` since v2 — with one known flaw: the detail drawer hardcodes user `1` instead of the signed-in user.)

### Staff interaction

- The Orders page shows one ticket per order with the next action button.
- The detail drawer shows the full progress timeline, price breakdown, history, payment action, and print action.
- The Dashboard groups orders into received, washing, ready, and claimed, and highlights overdue ready orders, open rush orders, and unpaid orders.

## 8.6 Order completion and release

“Claims” means the customer has picked up the laundry. Marking an order claimed:

1. Sets `status = 'claimed'`.
2. Sets `claimed_at` to the current time.
3. Sets `paid = 1`.
4. Appends a `claimed` history entry.

The order remains searchable and appears in reports. The customer tracking page shows the final “picked up” message.

**Gap:** if an order was unpaid and the customer pays later, there is no way to record the amount tendered, method, or change. The current behavior assumes the full total was collected.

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

**Privacy:** the API returns only the first name, service label, weight, total, paid flag, status, timestamps, and status history. Phone and notes are excluded.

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
