ALTER TABLE circulation_policies
  ADD COLUMN reservation_hold_hours INTEGER NOT NULL DEFAULT 24 CHECK (reservation_hold_hours BETWEEN 1 AND 168);

CREATE TABLE reservations (
  id INTEGER PRIMARY KEY,
  reader_id INTEGER NOT NULL REFERENCES readers(id) ON DELETE RESTRICT,
  book_id INTEGER NOT NULL REFERENCES books(id) ON DELETE RESTRICT,
  status TEXT NOT NULL CHECK (status IN ('PENDING', 'CONFIRMED', 'CANCELLED', 'REJECTED', 'EXPIRED')),
  requested_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  resolved_at TEXT,
  loan_id INTEGER REFERENCES loans(id) ON DELETE RESTRICT,
  actor_user_id INTEGER REFERENCES users(id) ON DELETE RESTRICT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK (expires_at > requested_at),
  CHECK (status = 'CONFIRMED' OR loan_id IS NULL),
  CHECK (status != 'CONFIRMED' OR loan_id IS NOT NULL)
) STRICT;

CREATE UNIQUE INDEX idx_reservations_pending_reader_book
  ON reservations(reader_id, book_id) WHERE status = 'PENDING';
CREATE INDEX idx_reservations_status_expires ON reservations(status, expires_at);
CREATE INDEX idx_reservations_reader ON reservations(reader_id, id DESC);
CREATE INDEX idx_reservations_book_pending ON reservations(book_id) WHERE status = 'PENDING';
