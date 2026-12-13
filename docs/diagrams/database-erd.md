# GoodLib · Database ERD (`001_books.sql` → `009_checkout_operation.sql`)

Cơ sở dữ liệu SQLite (`STRICT`, `foreign_keys = ON`, `journal_mode = WAL`) gồm **11 bảng nghiệp vụ/runtime** và bảng **`schema_migrations`** quản lý phiên bản nâng cấp qua 9 migration.

```mermaid
erDiagram
  books ||--o{ book_copies : "has copies"
  books ||--o{ loans : "referenced by"
  books ||--o{ reservations : "reserved for"

  readers ||--o| users : "linked account"
  readers ||--o{ loan_slips : "borrows via"
  readers ||--o{ loans : "has loans"
  readers ||--o{ reservations : "places hold"

  users ||--o{ loan_slips : "creates slip"
  users ||--o{ loan_events : "records action"
  users ||--o{ reservations : "processes hold"
  users ||--o{ circulation_policies : "updates policy"

  loan_slips ||--|{ loans : "contains items"
  book_copies ||--o{ loans : "lent as"
  loans ||--o{ loan_events : "audit trail"
  loans ||--o| reservations : "fulfilled from"

  books {
    INTEGER id PK
    TEXT code UK "Normalized UPPER"
    TEXT title
    TEXT title_search
    TEXT author
    TEXT author_search
    TEXT isbn
    TEXT category
    INTEGER published_year
    INTEGER total_quantity
    INTEGER available_quantity
    INTEGER is_active
  }

  book_copies {
    INTEGER id PK
    INTEGER book_id FK
    TEXT code UK "Barcode"
    INTEGER is_active
    TEXT created_at
    TEXT updated_at
  }

  readers {
    INTEGER id PK
    TEXT code UK "Card code"
    TEXT full_name
    TEXT name_search
    TEXT email
    TEXT phone
    INTEGER is_active
  }

  users {
    INTEGER id PK
    TEXT username UK
    TEXT password_hash "bcrypt"
    TEXT role "ADMIN | LIBRARIAN | READER"
    INTEGER reader_id FK "Unique when READER"
    INTEGER is_active
  }

  loan_slips {
    INTEGER id PK
    INTEGER reader_id FK
    TEXT borrowed_on
    INTEGER actor_user_id FK
    TEXT operation_id UK "Idempotency key (009)"
    TEXT created_at
  }

  loans {
    INTEGER id PK
    INTEGER loan_slip_id FK
    INTEGER reader_id FK
    INTEGER book_id FK
    INTEGER book_copy_id FK
    TEXT borrowed_on
    TEXT due_on
    TEXT returned_on
    INTEGER renew_count
    INTEGER overdue_days
    INTEGER fine_amount
    INTEGER fine_rate_applied
  }

  loan_events {
    INTEGER id PK
    INTEGER loan_id FK
    TEXT event_type "BORROW | RETURN | RENEW"
    TEXT previous_due_on
    TEXT new_due_on
    INTEGER actor_user_id FK
    TEXT occurred_at
  }

  reservations {
    INTEGER id PK
    INTEGER reader_id FK
    INTEGER book_id FK
    TEXT status "PENDING | CONFIRMED | CANCELLED | REJECTED | EXPIRED"
    TEXT requested_at
    TEXT expires_at
    TEXT resolved_at
    INTEGER loan_id FK
    INTEGER actor_user_id FK
  }

  circulation_policies {
    INTEGER id PK "Singleton id = 1"
    INTEGER max_open_loans
    INTEGER loan_days
    INTEGER max_renewals
    INTEGER renewal_days
    INTEGER fine_per_day
    INTEGER max_fine_per_loan
    INTEGER reservation_hold_hours
    INTEGER updated_by_user_id FK
  }

  sessions {
    TEXT id PK
    TEXT data
    INTEGER expires_at
  }

  login_attempts {
    TEXT bucket PK
    INTEGER attempts
    INTEGER expires_at
  }

  schema_migrations {
    TEXT name PK
    TEXT applied_at
  }
```
