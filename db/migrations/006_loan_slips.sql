CREATE TABLE loan_slips (
  id INTEGER PRIMARY KEY,
  reader_id INTEGER NOT NULL REFERENCES readers(id) ON DELETE RESTRICT,
  borrowed_on TEXT NOT NULL CHECK (borrowed_on IS date(borrowed_on)),
  actor_user_id INTEGER REFERENCES users(id) ON DELETE RESTRICT,
  created_at TEXT NOT NULL
) STRICT;
CREATE INDEX idx_loan_slips_reader ON loan_slips(reader_id);
CREATE INDEX idx_loan_slips_actor ON loan_slips(actor_user_id);

ALTER TABLE loans ADD COLUMN loan_slip_id INTEGER REFERENCES loan_slips(id) ON DELETE RESTRICT;

-- A legacy loan has one item but no shared checkout identifier.
INSERT INTO loan_slips(id, reader_id, borrowed_on, actor_user_id, created_at)
SELECT l.id, l.reader_id, l.borrowed_on, e.actor_user_id, l.created_at
FROM loans l LEFT JOIN loan_events e ON e.loan_id=l.id AND e.event_type='BORROW';

UPDATE loans SET loan_slip_id=id;
CREATE INDEX idx_loans_slip ON loans(loan_slip_id);

CREATE TRIGGER enforce_loan_slip_on_insert BEFORE INSERT ON loans
WHEN NOT EXISTS (
  SELECT 1 FROM loan_slips s
  WHERE s.id=NEW.loan_slip_id AND s.reader_id=NEW.reader_id AND s.borrowed_on=NEW.borrowed_on
)
BEGIN
  SELECT RAISE(ABORT, 'loan_slip_mismatch');
END;

CREATE TRIGGER enforce_loan_slip_on_update BEFORE UPDATE OF loan_slip_id, reader_id, borrowed_on ON loans
WHEN NOT EXISTS (
  SELECT 1 FROM loan_slips s
  WHERE s.id=NEW.loan_slip_id AND s.reader_id=NEW.reader_id AND s.borrowed_on=NEW.borrowed_on
)
BEGIN
  SELECT RAISE(ABORT, 'loan_slip_mismatch');
END;
