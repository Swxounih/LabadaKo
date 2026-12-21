# LabadaKo Documentation

This directory is the single source of truth for how LabadaKo is designed, built, and operated. It documents **what exists today**, separately marks **partial** work, and lists **planned** work without pretending it is finished.

## Status legend

| Label | Meaning |
|---|---|
| **IMPLEMENTED** | Present in the repository and usable now. |
| **PARTIALLY IMPLEMENTED** | Some code exists, but a required part is missing (noted inline). |
| **PLANNED** | Design or requirement only; no working code yet. |
| **PROPOSED** | A recommendation that still needs a decision. |

## System architecture

High-level architecture of the deployed system; full detail, folder tree, request lifecycle, and auth/authorization flows live in [04-system-architecture.md](04-system-architecture.md).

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

Implementation status: **IMPLEMENTED** for the SPA, layered Express API, MySQL access, SSE live updates, Xendit QR payments, PSGC proxy, session auth, and OWNER-only guards on employees/settings/delivery zones. **PARTIALLY IMPLEMENTED** authorization beyond those routes (reports role decision pending, `requirePermission` unapplied). **PLANNED:** receipts/refunds, reports by payment date, multi-instance session/SSE storage.

## Data pipeline

How operational data enters, is validated and transformed, where it lands in MySQL, and how it reaches staff views, reports, tracking, and live events. Full flows, transactions, integrity rules, and gaps are in [13-data-pipeline.md](13-data-pipeline.md).

```mermaid
flowchart LR
  subgraph IN["Data in"]
    A["Staff SPA<br/>intake · weigh · status · payments<br/>deliveries · catalog · settings"]
    B["Public pages<br/>tracking · catalog · quote"]
    C["Xendit<br/>webhook + reconciliation poll"]
    D["PSGC directory<br/>address codes and names"]
  end

  subgraph PROCESS["API processing"]
    E["Auth · validation · rate limits"]
    F["Services and rules<br/>pricing · order · delivery<br/>Xendit payment · report · address"]
    G["Models and transactions<br/>parameterized SQL · mysql2 pool"]
  end

  subgraph STORE["MySQL 8 — 17 tables"]
    H[("Orders<br/>orders · order_addons<br/>order_status_history")]
    I[("Payments<br/>payments · payment_attempts")]
    J[("Delivery<br/>zones · deliveries · events")]
    K[("Customers · catalog<br/>auth · business_settings<br/>audit_logs (unused)")]
  end

  subgraph OUT["Data out"]
    L["JSON reads<br/>orders · dashboard · detail"]
    M["Reports<br/>sales · unclaimed · CSV / print"]
    N["SSE live updates<br/>staff drawer · public tracking"]
    O["Public projections<br/>tracking · shop info · landing"]
  end

  A --> E
  B --> E
  C --> E
  D <--> F
  E --> F --> G
  G --> H
  G --> I
  G --> J
  G --> K
  H --> L
  H --> M
  I --> L
  H --> O
  J --> O
  K --> O
  F -->|"publishOrder after commit"| N
```

Implementation status: **IMPLEMENTED** for intake/pricing snapshots, transactions, full-settlement payments, Xendit idempotent settlement, delivery-leg writes, read models, public projections, and SSE fan-out. **PARTIALLY IMPLEMENTED** for reporting collections (derived from `orders.paid` by order date, not payment dates). **PLANNED:** audit-log writes, receipts/refunds, collections-by-payment-date, customer notifications, warehouse/export beyond CSV.

## Documentation map

| Document | Purpose |
|---|---|
| [01-project-overview.md](01-project-overview.md) | Background, problem, objectives, users, scope, benefits |
| [02-mvp-scope.md](02-mvp-scope.md) | MVP boundaries, roles, limitations, completion criteria |
| [03-functional-requirements.md](03-functional-requirements.md) | Numbered functional and non-functional requirements |
| [04-system-architecture.md](04-system-architecture.md) | Layers, communication, folder structure, diagrams |
| [05-database-design.md](05-database-design.md) | Current tables, relationships, ERD, proposed tables |
| [06-api-documentation.md](06-api-documentation.md) | Implemented endpoints, parameters, examples, errors |
| [07-authentication-authorization.md](07-authentication-authorization.md) | Current security state and proposed RBAC |
| [08-business-processes.md](08-business-processes.md) | Order, pricing, payment, status, tracking workflows |
| [09-ui-ux-design.md](09-ui-ux-design.md) | Design system, navigation, pages, responsive behavior |
| [10-testing-documentation.md](10-testing-documentation.md) | Current QA evidence and planned test strategy |
| [11-deployment-guide.md](11-deployment-guide.md) | Local setup, production deployment, security checklist |
| [12-future-improvements.md](12-future-improvements.md) | Next PR items and post-MVP enhancements |
| [13-data-pipeline.md](13-data-pipeline.md) | Data sources, flow diagrams, transactions, storage map, integrity rules, pipeline gaps |
| [MVP-CHECKLIST.md](MVP-CHECKLIST.md) | Actionable phase-by-phase progress tracker |
| [XENDIT-SETUP.md](XENDIT-SETUP.md) | Xendit test/live setup for staff-shown QR payments |

## Current snapshot

- **Application state (2026-12-21):** working single-shop POS for order intake (drop-off and pickup/delivery), doorstep weighing, status updates, full-settlement payments, Xendit QR e-wallet payments, delivery dispatch, reports, management pages, and public tracking with live updates.
- **Data model:** normalized v2 with 17 tables (`database/schema_v2.sql`) — auth/RBAC (4), customers (1), catalog (2), orders (3), payments and Xendit attempts (2), business settings and audit log (2), delivery zones/deliveries/events (3). `audit_logs` is still unwired; see [05-database-design.md](05-database-design.md) and [13-data-pipeline.md](13-data-pipeline.md).
- **Security:** session authentication implemented with login/tracking rate limiting; OWNER-only routes (employees, settings, delivery zones) return `403` to staff. Still missing: reports role decision/enforcement, idle-session expiry, in-memory sessions. See [07-authentication-authorization.md](07-authentication-authorization.md).
- **Automated tests:** 61 backend unit tests passing on 2026-12-21 (pricing, order filters, delivery, geo/PSGC, Xendit) plus a Playwright auth-flow suite (last verified 2026-12-11, weak create assertions); no API/component tests, no CI. ESLint clean (1 warning) and production build last re-verified 2026-12-11; browser walkthrough and Playwright delivery e2e remain pending. See [10-testing-documentation.md](10-testing-documentation.md).
- **Progress:** computed in [MVP-CHECKLIST.md](MVP-CHECKLIST.md) (last reviewed 2026-12-18).

## Maintenance rules

1. Update the relevant document in the same commit as a behavior change.
2. Flip a checklist item only when the repository contains evidence.
3. Use **PLANNED** for designs that are not wired up.
4. Keep secrets out of all files; use placeholders such as `<your-password>`.
5. Keep links relative so the docs work in any checkout.
