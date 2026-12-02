ALTER TABLE loan_slips ADD COLUMN operation_id TEXT;

CREATE UNIQUE INDEX idx_loan_slips_operation ON loan_slips(operation_id)
WHERE operation_id IS NOT NULL;
