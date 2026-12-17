# 09 — UI/UX Design

## 9.1 Design principles

1. **Counter-first, not dashboard-first.** The most common action — taking in a bag — is always one click away in the top bar and on the dashboard.
2. **One claim number is the spine.** Every surface (stub, order tile, detail drawer, tracking page) speaks the same claim number.
3. **Calm, not clinical.** Warm cotton surfaces, deep indigo navigation, serif display headings, and a single accent for action.
4. **Status is unmistakable.** Color, label, and position always agree; status never relies on color alone.
5. **Paper where it helps.** The ticket-perforation motif appears only on claim stubs and order tiles, so it stays meaningful.
6. **Progressively disclosed detail.** Tiles show the next action; drawers reveal price breakdown, history, and printing.

## 9.2 Visual direction: “Blueing & Cotton”

**Status: IMPLEMENTED** in `frontend/src/index.css`.

| Token | Light | Purpose |
|---|---|---|
| `--color-cotton` | `#f5f6f3` | Page background, warm paper |
| `--color-cloth` | `#ffffff` | Cards and panels |
| `--color-cloth-2` | `#eef0ec` | Subtle fills |
| `--color-ink` | `#101b2d` | Primary text |
| `--color-ink-2` | `#45536a` | Secondary text |
| `--color-muted` | `#6e7a8b` | Labels and hints |
| `--color-brand` | `#1e3a66` | Primary action, links |
| `--color-brand-soft` | `#e9eff8` | Selected/soft brand fill |
| `--color-nav` | `#101e33` | Sidebar |
| `--color-nav-ink` | `#e7eef7` | Sidebar text |
| `--color-ticket` | `#b23a5b` | Rush/ticket accent |

Status colors: received (slate), washing (amber), ready (green), claimed (grey). Feedback colors exist for danger, warning, and success. All tokens have dark-mode values under `prefers-color-scheme: dark`.

**Typography**

| Role | Font | Usage |
|---|---|---|
| Display | Fraunces | Page titles, large numbers, section headings |
| UI | Archivo | Body, labels, buttons, tables |
| Mono | IBM Plex Mono | Claim numbers, codes, tabular references |

Fonts are loaded from Google Fonts in `frontend/index.html`. No icon images are used; icons come from Lucide React.

## 9.3 Layout structure

### Staff shell (implemented)

```text
┌──────────────┬──────────────────────────────────────────────┐
│  Sidebar     │  Topbar: search · new order                  │
│  Dashboard   ├──────────────────────────────────────────────┤
│  Orders      │  Page content (max 1400px)                    │
│  Reports     │                                              │
│              │                                              │
│  Track       │                                              │
│  Public site │                                              │
│  Pin/Unpin   │                                              │
└──────────────┴──────────────────────────────────────────────┘
```

- Sidebar is **248 px** expanded and **76 px** as an icon rail.
- Unpinned, it expands on hover/focus and settles back when the pointer leaves. Pin state persists in `localStorage`.
- Below **1024 px**, the sidebar becomes a slide-in drawer with a backdrop; Escape closes it, and body scroll is locked while open.
- The top bar holds global order search (`/` focuses it), a compact logo on mobile, and the persistent **New order** action.
- Content max width is 1400 px with 16–28 px responsive padding.

### Public shell (implemented)

A simple header with logo, Services, Track order, and Staff links; centered content (max 2xl); and a minimal footer. No workspace navigation or authentication.

## 9.4 Navigation

| Area | Items |
|---|---|
| Staff primary | Dashboard, Orders, Deliveries, Reports |
| Staff secondary | Track an order (opens public page), Public site, Pin/Unpin sidebar |
| Public header | Services (anchor), How it works, Delivery (anchor when enabled), Track order, Staff |
| Footer | Services, Delivery (when enabled), Track order, Staff, shop contact/hours, copyright |

Active staff navigation uses a light-on-dark fill and a 3 px edge marker, not color alone.

## 9.5 Pages

### Dashboard (implemented)

- Receipt-style daily band: orders today, sales today, in shop, ready for pickup.
- Status pipeline with counts and proportional bars.
- Needs-attention panel: ready over 24 hours, open rush orders, unpaid orders, pickup requests awaiting weigh-in (pending price).
- Last seven days bar chart with today emphasized.
- Latest five orders with quick links.
- A quiet refresh control updates the data without a page reload.

**Not present:** separate Owner vs Employee dashboards, revenue hiding for employees, or real-time push updates.

### Orders (implemented)

- Search input (debounced and URL-synced), status tabs with live counts, and service/payment/rush/sort selects.
- Responsive ticket tiles: claim number, status, customer, service, weight/time, total, payment, next action.
- Empty states distinguish “no orders yet” from “no matches for these filters.”
- Pagination controls for larger shops.
- Intake and detail drawers are URL-addressable (`?new=1`, selection opens the detail drawer).

### Order intake drawer (implemented)

Single-column, grouped form: customer/phone, fulfillment selector cards (Drop-off / Pickup / Delivery / Pickup + delivery), delivery fields (zone, address, per-leg date + preset slot, fee preview; disabled with a warning when delivery is off or no zones exist), weight/service, add-ons, rush and upfront payment, notes, and a live price breakdown. Pickup flows hide weight/upfront inputs and show “price confirmed at pickup”. Submit is disabled until a quote (or pending request) is valid. Errors appear next to the field or in the footer. No customer autocomplete yet.

### Order detail drawer (implemented)

Status badge, fulfillment badge, payment state, four-step progress timeline with timestamps, customer and price breakdown (incl. delivery fee; pending-price variants), notes, status history, next-action button (gated while price-pending or a return leg is open), Mark paid, and Print stub. Delivery legs appear as panels with rider assignment, dispatch/unassign, pickup weigh-in input, return COD collection (method/reference/change), fail reason, and cancel controls.

### Deliveries (implemented)

Staff queue of delivery legs: status tabs with counts (All/Active/Scheduled/Assigned/Out for delivery/Delivered/Failed/Cancelled), kind/date/search filters, cards with order info, rider, schedule, zone/fee, and status badges; clicking a card opens the order detail drawer.

### Settings — delivery (implemented)

Delivery enable switch, municipality, instructions, time-slot chip editor, and a zones editor (list, hide/show, delete with confirm, add zone with name/fee/ETA/sort order). Zone edits apply immediately; delivery settings save with **Save changes**.

### Landing and tracking (implemented)

Marketing page driven by live data: hero, claim-stub illustration, facts strip (starting price/minimum/rush computed from `/api/services`), services and add-ons from the catalog, how-it-works steps, delivery coverage section (municipality, slots, instructions, covered zones with per-leg fee, hidden when delivery is off), tracking form, assurances, and footer with shop address/phone/email/hours from `/api/public/info`. Tracking page centers the claim input, then shows a status message, fulfillment badge, four-step progress, delivery leg cards (window/ETA, zone, fee, rider name/phone while open), service/weight/amount/dropped-off details (pending weigh-in / pay-on-delivery variants), and a clear error state.

### Reports (implemented)

Sales/Unclaimed tabs, range presets and custom dates, comparison switch, six-metric band, chart with metric toggle, service mix bars, daily table, unclaimed shelf table, CSV export, and print.

### Landing and tracking (implemented)

Marketing page with hero, claim-stub illustration, facts strip, services and pricing, how-it-works steps, tracking form, assurances, and footer. Tracking page centers the claim input, then shows a status message, four-step progress, service/weight/amount/dropped-off details, and a clear error state.

## 9.6 Responsive design

| Width | Behavior |
|---|---|
| ≥1024 px | Persistent sidebar rail; content offset; drawers as side panels |
| 640–1023 px | Sidebar hidden behind a menu button; grids collapse to two columns; top bar keeps search |
| <640 px | Single-column cards; status tabs scroll horizontally; table-heavy reports use horizontal scroll; buttons keep 40 px+ targets |

Verified manually at **1440 px, 1024 px, and 390 px** in light and dark schemes. Print layouts are separately verified at A4 and 148 × 105 mm.

## 9.7 Reusable component library

| Group | Components |
|---|---|
| Layout | `AppShell`, `Sidebar`, `Topbar`, `PublicLayout` |
| UI kit | Button, Card, Badge/StatusBadge, Input, Select, Table, Modal, Drawer, EmptyState, Stat/StatBand, Skeleton, Segmented, Switch, PageHeader, Logo/LogoMark |
| Orders | `OrderTile`, `OrderFilters`, `OrderIntakeDrawer`, `OrderDetailDrawer`, `ClaimStub`, `StubPrintPortal` |

Components are exported through barrel files (`components/ui/index.js`, `components/orders/index.js`, `components/layout/index.js`) so pages import from one place.

## 9.8 Form design

- Labels are always visible; placeholders are examples, not labels.
- Inputs use a 40–48 px height, 8 px radius, visible focus ring, and inline error text.
- The intake form validates customer name and weight on the client, but the server remains authoritative.
- Money and weight are right-aligned with tabular numerals.
- Destructive/irreversible actions are avoided; status actions are one step and clearly labeled.
- Loading buttons disable and show progress; API errors are surfaced in context.

## 9.9 Status indicators

| Status | Label | Treatment |
|---|---|---|
| `received` | Received | Slate dot and soft slate background |
| `washing` | Washing | Amber dot and soft amber background |
| `ready` | Ready for pickup | Green dot and soft green background |
| `claimed` | Claimed | Grey dot and soft grey background |

Tiles also show a payment line (“Paid” or “Pay on pickup”) and a rose **Rush** badge. Status text is always present, so the interface remains usable without color perception.

## 9.10 Accessibility and content

- Semantic landmarks (`header`, `nav`, `main`, `footer`), skip link, and labeled form controls.
- `aria-live` on tracking results and inline callback errors where implemented.
- Drawers close on Escape and restore body scroll.
- Buttons expose loading and pressed states; tabs use `aria-pressed`.
- Text is plain and direct: “Ready for pickup”, “No orders match these filters”, “Keep this ticket.”
- Known gaps: no formal accessibility audit, some icon-only controls rely on `title`/`aria-label`, and focus trapping in drawers is basic.

## 9.11 Dark mode and print

- Dark mode follows the operating system (`prefers-color-scheme`), not a manual toggle.
- Print CSS hides navigation and top bar, forces light tokens, expands the main content, and prevents panels/rows from breaking mid-page.
- Claim stubs print on a custom `148mm × 105mm` page at 6 mm margins.
- Reports print on A4 with 14 mm margins.
- The claim stub is rendered through a `#print-root` portal and `body.printing` so only the stub appears on paper.

## 9.12 Proposed UI work (not implemented)

- Login screen and role-aware navigation.
- Owner/Employee dashboard variants.
- Employee, customer, service, and payment screens.
- Toast notifications and a consistent confirmation dialog.
- Manual theme toggle with persistence.
- Expected-completion date on the stub and tracking page.
- One-click “Create, print, and download PDF stub” flow.
