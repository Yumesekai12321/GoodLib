CREATE TABLE circulation_policies (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  max_open_loans INTEGER NOT NULL CHECK (max_open_loans BETWEEN 1 AND 50),
  loan_days INTEGER NOT NULL CHECK (loan_days BETWEEN 1 AND 365),
  max_renewals INTEGER NOT NULL CHECK (max_renewals BETWEEN 0 AND 10),
  renewal_days INTEGER NOT NULL CHECK (renewal_days BETWEEN 1 AND 365),
  fine_per_day INTEGER NOT NULL CHECK (fine_per_day BETWEEN 0 AND 1000000),
  max_fine_per_loan INTEGER NOT NULL CHECK (max_fine_per_loan BETWEEN 0 AND 10000000),
  updated_at TEXT NOT NULL,
  updated_by_user_id INTEGER REFERENCES users(id) ON DELETE RESTRICT
) STRICT;

INSERT INTO circulation_policies (
  id, max_open_loans, loan_days, max_renewals, renewal_days,
  fine_per_day, max_fine_per_loan, updated_at, updated_by_user_id
) VALUES (1, 5, 14, 1, 14, 2000, 200000, '2026-12-09T00:00:00.000Z', NULL);

ALTER TABLE loans ADD COLUMN overdue_days INTEGER NOT NULL DEFAULT 0 CHECK (overdue_days >= 0);
ALTER TABLE loans ADD COLUMN fine_amount INTEGER NOT NULL DEFAULT 0 CHECK (fine_amount >= 0);
ALTER TABLE loans ADD COLUMN fine_rate_applied INTEGER NOT NULL DEFAULT 0 CHECK (fine_rate_applied >= 0);
