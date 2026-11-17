-- Preserve the user IDs referenced by existing sessions and circulation events.
ALTER TABLE loan_events RENAME TO legacy_loan_events;
ALTER TABLE users RENAME TO legacy_users;

CREATE TABLE users (
  id INTEGER PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('ADMIN', 'LIBRARIAN', 'READER')),
  reader_id INTEGER UNIQUE REFERENCES readers(id) ON DELETE RESTRICT,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK ((role = 'READER') = (reader_id IS NOT NULL))
) STRICT;

INSERT INTO users (id, username, password_hash, role, is_active, created_at, updated_at)
SELECT id, username, password_hash, role, is_active, created_at, updated_at FROM legacy_users;

CREATE TABLE loan_events (
  id INTEGER PRIMARY KEY,
  loan_id INTEGER NOT NULL REFERENCES loans(id) ON DELETE RESTRICT,
  event_type TEXT NOT NULL CHECK (event_type IN ('BORROW', 'RETURN', 'RENEW')),
  previous_due_on TEXT,
  new_due_on TEXT,
  actor_user_id INTEGER REFERENCES users(id) ON DELETE RESTRICT,
  occurred_at TEXT NOT NULL
) STRICT;

INSERT INTO loan_events (id, loan_id, event_type, previous_due_on, new_due_on, actor_user_id, occurred_at)
SELECT id, loan_id, event_type, previous_due_on, new_due_on, actor_user_id, occurred_at
FROM legacy_loan_events;

DROP TABLE legacy_loan_events;
DROP TABLE legacy_users;

CREATE INDEX idx_loan_events_loan ON loan_events(loan_id, id);
CREATE INDEX idx_loan_events_actor ON loan_events(actor_user_id);
CREATE UNIQUE INDEX idx_loan_single_borrow_or_return ON loan_events(loan_id, event_type)
  WHERE event_type IN ('BORROW', 'RETURN');
