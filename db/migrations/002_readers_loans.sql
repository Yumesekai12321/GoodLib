CREATE TABLE readers (
  id INTEGER PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL CHECK (length(trim(full_name)) BETWEEN 1 AND 200),
  name_search TEXT NOT NULL,
  email TEXT,
  phone TEXT,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
) STRICT;

CREATE TABLE loans (
  id INTEGER PRIMARY KEY,
  reader_id INTEGER NOT NULL REFERENCES readers(id) ON DELETE RESTRICT,
  book_id INTEGER NOT NULL REFERENCES books(id) ON DELETE RESTRICT,
  borrowed_on TEXT NOT NULL CHECK (borrowed_on IS date(borrowed_on)),
  due_on TEXT NOT NULL CHECK (due_on IS date(due_on)),
  returned_on TEXT CHECK (returned_on IS date(returned_on)),
  renew_count INTEGER NOT NULL DEFAULT 0 CHECK (renew_count >= 0),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK (due_on >= borrowed_on),
  CHECK (returned_on IS NULL OR returned_on >= borrowed_on)
) STRICT;

CREATE INDEX idx_loans_reader ON loans(reader_id, id DESC);
CREATE INDEX idx_loans_book ON loans(book_id);
CREATE INDEX idx_open_loans_reader ON loans(reader_id) WHERE returned_on IS NULL;
CREATE INDEX idx_open_loans_book ON loans(book_id) WHERE returned_on IS NULL;
CREATE INDEX idx_open_loans_due ON loans(due_on) WHERE returned_on IS NULL;

-- The referenced users table is created by the next migration before app startup.
CREATE TABLE loan_events (
  id INTEGER PRIMARY KEY,
  loan_id INTEGER NOT NULL REFERENCES loans(id) ON DELETE RESTRICT,
  event_type TEXT NOT NULL CHECK (event_type IN ('BORROW', 'RETURN', 'RENEW')),
  previous_due_on TEXT,
  new_due_on TEXT,
  actor_user_id INTEGER REFERENCES users(id) ON DELETE RESTRICT,
  occurred_at TEXT NOT NULL
) STRICT;

CREATE INDEX idx_loan_events_loan ON loan_events(loan_id, id);
CREATE INDEX idx_loan_events_actor ON loan_events(actor_user_id);
CREATE UNIQUE INDEX idx_loan_single_borrow_or_return ON loan_events(loan_id, event_type)
  WHERE event_type IN ('BORROW', 'RETURN');
