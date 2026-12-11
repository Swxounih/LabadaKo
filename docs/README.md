# LabadaKo Documentation

This directory is the single source of truth for how LabadaKo is designed, built, and operated. It documents **what exists today**, separately marks **partial** work, and lists **planned** work without pretending it is finished.

## Status legend

| Label | Meaning |
|---|---|
| **IMPLEMENTED** | Present in the repository and usable now. |
| **PARTIALLY IMPLEMENTED** | Some code exists, but a required part is missing (noted inline). |
| **PLANNED** | Design or requirement only; no working code yet. |
| **PROPOSED** | A recommendation that still needs a decision. |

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
| [MVP-CHECKLIST.md](MVP-CHECKLIST.md) | Actionable phase-by-phase progress tracker |

## Current snapshot

- **Application state:** working single-shop POS for order intake, status updates, payment marking, reports, and public tracking.
- **Data model:** two tables (`orders`, `status_history`). See [05-database-design.md](05-database-design.md).
- **Security:** no authentication or authorization yet. This is the largest gap before production. See [07-authentication-authorization.md](07-authentication-authorization.md).
- **Automated tests:** none. Manual smoke checks, ESLint, and a production build are the current quality gates. See [10-testing-documentation.md](10-testing-documentation.md).
- **Progress:** computed in [MVP-CHECKLIST.md](MVP-CHECKLIST.md).

## Maintenance rules

1. Update the relevant document in the same commit as a behavior change.
2. Flip a checklist item only when the repository contains evidence.
3. Use **PLANNED** for designs that are not wired up.
4. Keep secrets out of all files; use placeholders such as `<your-password>`.
5. Keep links relative so the docs work in any checkout.
