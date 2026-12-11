# 01 — Project Overview

## 1.1 Background

Small laundry shops usually run on a paper logbook: a handwritten list of names, weights, services, amounts, and pickup dates. The logbook works until the shop gets busy, a customer loses their stub, or the owner needs to know how much was collected today. Staff then search several pages, recalculate totals by hand, and guess which bags have been sitting on the shelf too long.

LabadaKo is a web-based laundry shop management and POS system that centralizes those records. It keeps one order record per bag, enforces the shop's price rules, tracks status changes, and gives customers a public page to check their order without calling the shop.

## 1.2 Problem statement

| Problem | Effect |
|---|---|
| Paper logbooks are easy to lose, damage, or misread | Disputed orders and repeated manual computation |
| Prices, add-ons, and rush fees are calculated by hand | Inconsistent totals and lost revenue |
| Staff cannot see the whole shop at a glance | Forgotten pickups and overdue orders |
| Customers must call or visit to ask about status | Interrupted counter work and poor customer experience |
| Sales and receivable totals require manual tallying | Slow reporting and weak cash accountability |
| There is no audit trail of status changes | Disagreements cannot be resolved from records |

## 1.3 Project objectives

1. Replace the paper logbook with a shared digital order desk.
2. Apply pricing rules consistently on the server (minimum weight, add-ons, rush surcharge).
3. Give every order a unique, printable claim number.
4. Make the laundry workflow visible: received, washing, ready, claimed.
5. Summarize the day and the week for the owner without manual computation.
6. Let customers track their order using only the claim number.
7. Provide a foundation for authentication, roles, customer records, and payment tracking.

## 1.4 Proposed solution

A three-part web application:

1. **Staff workspace** — dashboard, order desk, and reports inside a single-page React app.
2. **Public website** — a landing page describing services and prices, plus claim-number tracking.
3. **REST API + MySQL** — one source of truth for orders, pricing, status history, and reports.

The staff workspace is currently shared by all users because authentication is not implemented. The target design separates Owner/Admin and Employee experiences through role-based access control. See [07-authentication-authorization.md](07-authentication-authorization.md) and [02-mvp-scope.md](02-mvp-scope.md).

## 1.5 Target users

| User | Needs | Current experience |
|---|---|---|
| **Owner / Admin** | Full picture of sales, receivables, workload, and overdue pickups; eventual control over employees, services, and settings | Uses the same shared dashboard and reports as staff; management screens are planned |
| **Employee / Counter staff** | Fast order intake, accurate pricing, clear next action per bag, payment marking, claim stub printing | Orders page, detail drawer, and intake drawer are implemented |
| **Customer** | Know whether laundry is ready, what it costs, and when it was received | Public landing page and `/track` claim-number lookup |
| **Developer / maintainer** | Clear architecture, API contract, schema, and progress tracking | This documentation set |

## 1.6 System scope

### In scope today (implemented)

- Order creation with customer name, phone, service, weight, add-ons, rush, upfront payment, and notes
- Server-side pricing and price quotes
- Claim number generation and printable claim stub
- Linear status workflow with timestamps and status history
- Dashboard summary and reports
- Search, filters, sorting, and pagination for orders
- Public landing page and order tracking

### In scope for the MVP target (planned or partial)

- Authentication, sessions, and role-based access (Owner/Admin, Employee)
- Employee account management
- Customer records and lookup
- Service catalog management
- Payment records, methods, partial payments, and receipts
- Expected completion dates
- Automated tests and production deployment

### Out of scope

- Online booking or customer self-service ordering
- Delivery or pickup routing
- Multi-branch consolidation
- Payroll, accounting, or full inventory systems
- Native mobile applications

See [02-mvp-scope.md](02-mvp-scope.md) for the complete boundary.

## 1.7 Expected benefits

| Benefit | How it is delivered |
|---|---|
| Faster intake | One form with live quote; total is computed before the order is saved |
| Consistent pricing | Pricing rules live on the server, not in staff heads |
| Fewer forgotten bags | Dashboard “needs attention” and the unclaimed report surface ready orders |
| Better customer service | Public tracking answers “is it ready?” without a phone call |
| Cash visibility | Daily sales, collected, and receivable figures are derived from orders |
| Accountability | Status history records who/what/when at the data level (user identity will be added with authentication) |
| Maintainability | Layered API, pure domain utilities, reusable UI kit, structured docs |

## 1.8 Current development status

The repository is a working single-shop MVP minus authentication and management modules. The order lifecycle, pricing, reporting, and tracking paths are functional. The highest-priority gaps are security and payment accuracy; both are documented in [12-future-improvements.md](12-future-improvements.md) and tracked in [MVP-CHECKLIST.md](MVP-CHECKLIST.md).
