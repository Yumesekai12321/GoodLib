export function statisticsRepository(db) {
  return {
    overview(today, nowIso) {
      const books = db
        .prepare(
          `SELECT
            COUNT(*) FILTER (WHERE is_active = 1) AS active_books,
            COUNT(*) FILTER (WHERE is_active = 0) AS archived_books,
            COALESCE(SUM(total_quantity) FILTER (WHERE is_active = 1), 0) AS total_copies,
            COALESCE(SUM(available_quantity) FILTER (WHERE is_active = 1), 0) AS available_copies,
            COALESCE(SUM(total_quantity - available_quantity) FILTER (WHERE is_active = 1), 0) AS borrowed_copies
          FROM books`,
        )
        .get();

      const readers = db
        .prepare(
          `SELECT
            COUNT(*) FILTER (WHERE is_active = 1) AS active_readers,
            COUNT(*) FILTER (WHERE is_active = 0) AS archived_readers
          FROM readers`,
        )
        .get();

      const loans = db
        .prepare(
          `SELECT
            COUNT(*) AS total_loans,
            COUNT(*) FILTER (WHERE returned_on IS NULL) AS open_loans,
            COUNT(*) FILTER (WHERE returned_on IS NOT NULL) AS returned_loans,
            COUNT(*) FILTER (WHERE returned_on IS NULL AND due_on < @today) AS overdue_loans,
            COUNT(*) FILTER (WHERE renew_count > 0) AS renewed_loans,
            COUNT(*) FILTER (WHERE returned_on IS NOT NULL AND overdue_days > 0) AS returned_late_loans,
            COALESCE(SUM(fine_amount) FILTER (WHERE returned_on IS NOT NULL), 0) AS collected_fine_total
          FROM loans`,
        )
        .get({ today });

      const openOverdueDueDates = db
        .prepare(
          `SELECT due_on
          FROM loans
          WHERE returned_on IS NULL AND due_on < @today
          ORDER BY due_on ASC`,
        )
        .pluck()
        .all({ today });

      const reservations = db
        .prepare(
          `SELECT COUNT(*) FILTER (WHERE status = 'PENDING' AND expires_at > @nowIso) AS pending_reservations
          FROM reservations`,
        )
        .get({ nowIso });

      return { ...books, ...readers, ...loans, ...reservations, openOverdueDueDates };
    },
    topBooks(limit = 5) {
      return db
        .prepare(
          `SELECT
            b.id,
            b.code,
            b.title,
            b.author,
            COUNT(l.id) AS loan_count,
            COUNT(l.id) FILTER (WHERE l.returned_on IS NULL) AS open_count
          FROM loans l
          JOIN books b ON b.id = l.book_id
          GROUP BY b.id
          ORDER BY loan_count DESC, b.code ASC
          LIMIT ?`,
        )
        .all(limit);
    },
    categoryBreakdown(limit = 6) {
      return db
        .prepare(
          `SELECT
            COALESCE(NULLIF(TRIM(category), ''), 'Chưa phân loại') AS category_name,
            COUNT(*) AS book_count,
            COALESCE(SUM(total_quantity), 0) AS total_copies,
            COALESCE(SUM(available_quantity), 0) AS available_copies
          FROM books
          WHERE is_active = 1
          GROUP BY category_name
          ORDER BY total_copies DESC, book_count DESC, category_name ASC
          LIMIT ?`,
        )
        .all(limit);
    },
    overdueSummary(today, limit = 5) {
      return db
        .prepare(
          `SELECT
            l.id,
            r.code AS reader_code,
            r.full_name,
            b.code AS book_code,
            b.title,
            c.code AS copy_code,
            l.due_on,
            CAST(julianday(@today) - julianday(l.due_on) AS INTEGER) AS days_late
          FROM loans l
          JOIN readers r ON r.id = l.reader_id
          JOIN books b ON b.id = l.book_id
          LEFT JOIN book_copies c ON c.id = l.book_copy_id
          WHERE l.returned_on IS NULL AND l.due_on < @today
          ORDER BY days_late DESC, l.id ASC
          LIMIT @limit`,
        )
        .all({ today, limit });
    },
  };
}
