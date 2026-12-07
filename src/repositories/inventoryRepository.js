const loansExist = (db) =>
  Boolean(db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='loans'").get());

export function openLoanCount(db, bookId) {
  if (!loansExist(db)) return 0;
  return db
    .prepare('SELECT count(*) AS count FROM loans WHERE book_id=? AND returned_on IS NULL')
    .get(bookId).count;
}

export function findStockIssues(db) {
  const loans = loansExist(db);
  const outstanding = loans
    ? '(SELECT count(*) FROM loans l WHERE l.book_id=b.id AND l.returned_on IS NULL)'
    : '0';
  return db
    .prepare(
      `WITH stock AS (
    SELECT b.id, b.code, b.total_quantity, b.available_quantity, ${outstanding} AS outstanding
    FROM books b
  )
  SELECT *, total_quantity-outstanding AS expected FROM stock
  WHERE available_quantity!=total_quantity-outstanding OR total_quantity<outstanding`,
    )
    .all();
}

export function findCirculationIssues(db, openLoanLimit, now) {
  const foreignKeys = db
    .pragma('foreign_key_check')
    .map((row) => ({ kind: 'foreign_key', ...row }));
  if (!loansExist(db)) return foreignKeys;
  const overLimit = db
    .prepare(
      `SELECT 'reader_open_limit' AS kind, reader_id,
    count(*) AS outstanding FROM loans WHERE returned_on IS NULL
    GROUP BY reader_id HAVING count(*)>?`,
    )
    .all(openLoanLimit);
  const inactive = db
    .prepare(
      `SELECT 'inactive_open_loan' AS kind, l.id FROM loans l
    JOIN readers r ON r.id=l.reader_id JOIN books b ON b.id=l.book_id
    WHERE l.returned_on IS NULL AND (r.is_active=0 OR b.is_active=0)`,
    )
    .all();
  const eventMismatch = db
    .prepare(
      `SELECT 'loan_event_mismatch' AS kind, l.id
    FROM loans l LEFT JOIN loan_events e ON e.loan_id=l.id
    GROUP BY l.id
    HAVING count(*) FILTER (WHERE e.event_type='BORROW')!=1
      OR count(*) FILTER (WHERE e.event_type='RETURN')!=(l.returned_on IS NOT NULL)
      OR count(*) FILTER (WHERE e.event_type='RENEW')!=l.renew_count`,
    )
    .all();
  const currentIssues = [...foreignKeys, ...overLimit, ...inactive, ...eventMismatch];
  const hasCopies = db
    .prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='book_copies'")
    .get();
  if (!hasCopies) return currentIssues;
  const copyCount = db
    .prepare(
      `SELECT 'book_copy_count' AS kind, b.id, b.code,
      count(c.id) AS actual, CASE WHEN b.is_active=1 THEN b.total_quantity ELSE 0 END AS expected
    FROM books b LEFT JOIN book_copies c ON c.book_id=b.id AND c.is_active=1
    GROUP BY b.id HAVING actual!=expected`,
    )
    .all();
  const copyMismatch = db
    .prepare(
      `SELECT 'loan_copy_mismatch' AS kind, l.id FROM loans l
    LEFT JOIN book_copies c ON c.id=l.book_copy_id
    WHERE c.id IS NULL OR c.book_id!=l.book_id OR (l.returned_on IS NULL AND c.is_active=0)`,
    )
    .all();
  const copyIssues = [...currentIssues, ...copyCount, ...copyMismatch];
  const hasSlips = db
    .prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='loan_slips'")
    .get();
  if (!hasSlips) return copyIssues;
  const slipIssues = db
    .prepare(
      `SELECT 'loan_slip_mismatch' AS kind, l.id FROM loans l
    LEFT JOIN loan_slips s ON s.id=l.loan_slip_id
    WHERE s.id IS NULL OR s.reader_id!=l.reader_id OR s.borrowed_on!=l.borrowed_on
    UNION ALL
    SELECT 'loan_slip_empty', s.id FROM loan_slips s
    WHERE NOT EXISTS (SELECT 1 FROM loans l WHERE l.loan_slip_id=s.id)`,
    )
    .all();
  const hasFineColumn = db
    .prepare("SELECT 1 FROM pragma_table_info('loans') WHERE name='fine_amount'")
    .get();
  if (!hasFineColumn) return [...copyIssues, ...slipIssues];
  const openLoanFines = db
    .prepare(
      `SELECT 'open_loan_fine' AS kind, id FROM loans
    WHERE returned_on IS NULL AND (fine_amount > 0 OR overdue_days > 0 OR fine_rate_applied > 0)`,
    )
    .all();
  const hasReservations = db
    .prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='reservations'")
    .get();
  if (!hasReservations) return [...copyIssues, ...slipIssues, ...openLoanFines];
  const reservationIssues = db
    .prepare(
      `SELECT 'reservation_loan_mismatch' AS kind, rsv.id
      FROM reservations rsv
      LEFT JOIN loans l ON l.id = rsv.loan_id
      WHERE (rsv.status = 'CONFIRMED' AND (l.id IS NULL OR l.reader_id != rsv.reader_id OR l.book_id != rsv.book_id))
         OR (rsv.status != 'CONFIRMED' AND rsv.loan_id IS NOT NULL)`,
    )
    .all();
  const overReserved = db
    .prepare(
      `SELECT 'reservation_stock_shortage' AS kind, b.id, b.code AS book_code,
      b.available_quantity, count(*) AS active_reservations
      FROM reservations rsv JOIN books b ON b.id=rsv.book_id
      WHERE rsv.status='PENDING' AND rsv.expires_at>?
      GROUP BY b.id HAVING count(*)>b.available_quantity`,
    )
    .all(now);
  const inactiveReservations = db
    .prepare(
      `SELECT 'inactive_reservation' AS kind, rsv.id, rsv.book_id, rsv.reader_id
      FROM reservations rsv
      JOIN readers r ON r.id=rsv.reader_id JOIN books b ON b.id=rsv.book_id
      WHERE rsv.status='PENDING' AND rsv.expires_at>? AND (r.is_active=0 OR b.is_active=0)`,
    )
    .all(now);
  return [
    ...copyIssues,
    ...slipIssues,
    ...openLoanFines,
    ...reservationIssues,
    ...overReserved,
    ...inactiveReservations,
  ];
}
