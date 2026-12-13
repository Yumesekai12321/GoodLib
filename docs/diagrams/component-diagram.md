# GoodLib · Component Diagram

Sơ đồ thành phần thể hiện ranh giới bảo mật, các tầng xử lý HTTP và các công cụ CLI/kiểm định dùng chung cùng lớp DB SQLite.

```mermaid
flowchart TB
  Browser["Trình duyệt (HTML/EJS + app.css + forms.js)"]

  subgraph App["GoodLib Express Application (src/app.js)"]
    Sec["Security & Middleware\n(CSP self-only, Same-Origin, Session SQLite, CSRF, RBAC)"]
    Routes["Express Routes (9 modules · 54 route handlers + / + /readers/:id/loans)\nauth, books, readers, loans, readerPortal, reservations, settings, statistics, users"]
    Ctrl["Controllers (10 modules) + Zod Validators (6 modules)"]
    Svc["Services (14 modules · Transactions & Domain Invariants)\nbook, bookCopy, reader, loan, reservation, policy, statistics, auth, user, stockAudit"]
    Events["Events & Observers (src/events/)\nDomainEventBus (Subject) -> CirculationActivityObserver"]
    Repo["Repositories (11 modules · Prepared SQL Statements)"]
    Views["EJS Views (33 files: 27 pages + 6 partials)"]
  end

  subgraph DB["SQLite Storage Layer (src/db/)"]
    Conn["connection.js (WAL, Foreign Keys ON, busy_timeout 5s)"]
    Mig["migrations/001..009 SQL"]
    File[("data/goodlib.db")]
  end

  subgraph CLI["Vận hành & Kiểm định (scripts/)"]
    Quick["quick-start.js / start-goodlib.cmd / start-goodlib.sh"]
    Tools["create-user.js · migrate.js · audit-stock.js · benchmark-search.js"]
    Tests["test.js (112 Integration) · playwright (16 E2E) · smoke.js · acceptance.js"]
  end

  Browser -->|HTTP / Form POST| Sec
  Sec --> Routes
  Routes --> Ctrl
  Ctrl -->|422 / Render| Views
  Ctrl --> Svc
  Svc -->|Post-commit events| Events
  Svc --> Repo
  Repo --> Conn
  Conn --> File
  Views -->|SSR HTML Escaped| Browser
  CLI --> Conn
  Mig --> Conn
```
