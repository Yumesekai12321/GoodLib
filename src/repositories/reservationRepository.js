const joinedReservations = `FROM reservations rsv
  JOIN readers r ON r.id = rsv.reader_id
  JOIN books b ON b.id = rsv.book_id
  LEFT JOIN users u ON u.id = rsv.actor_user_id
  LEFT JOIN loans l ON l.id = rsv.loan_id
  LEFT JOIN book_copies c ON c.id = l.book_copy_id`;

const reservationColumns = `rsv.*,
  r.code AS reader_code, r.full_name,
  b.code AS book_code, b.title, b.available_quantity,
  u.username AS actor_username,
  l.loan_slip_id, c.code AS copy_code`;

export function reservationRepository(db) {
  const expireOverdue = db.prepare(`UPDATE reservations
    SET status = 'EXPIRED', resolved_at = @now, updated_at = @now
    WHERE status = 'PENDING' AND expires_at <= @now`);

  const findReader = db.prepare('SELECT id, code, full_name, is_active FROM readers WHERE id = ?');
  const findBook = db.prepare(
    'SELECT id, code, title, available_quantity, is_active FROM books WHERE id = ?',
  );
  const copyByCode = db.prepare(
    'SELECT id, book_id, code, is_active FROM book_copies WHERE code = ?',
  );
  const get = db.prepare(`SELECT ${reservationColumns} ${joinedReservations} WHERE rsv.id = ?`);

  const countPendingForReader = db
    .prepare("SELECT count(*) FROM reservations WHERE reader_id = ? AND status = 'PENDING'")
    .pluck();
  const countPendingForBook = db
    .prepare("SELECT count(*) FROM reservations WHERE book_id = ? AND status = 'PENDING'")
    .pluck();
  const pendingBookIdsForReader = db
    .prepare("SELECT book_id FROM reservations WHERE reader_id = ? AND status = 'PENDING'")
    .pluck();

  const insert = db.prepare(`INSERT INTO reservations
    (reader_id, book_id, status, requested_at, expires_at, created_at, updated_at)
    VALUES (@readerId, @bookId, 'PENDING', @requestedAt, @expiresAt, @now, @now)`);

  const cancel = db.prepare(`UPDATE reservations
    SET status = 'CANCELLED', resolved_at = @now, updated_at = @now
    WHERE id = @id AND reader_id = @readerId AND status = 'PENDING'`);

  const reject = db.prepare(`UPDATE reservations
    SET status = 'REJECTED', actor_user_id = @actorUserId, resolved_at = @now, updated_at = @now
    WHERE id = @id AND status = 'PENDING'`);

  const confirm = db.prepare(`UPDATE reservations
    SET status = 'CONFIRMED', loan_id = @loanId, actor_user_id = @actorUserId,
        resolved_at = @now, updated_at = @now
    WHERE id = @id AND status = 'PENDING'`);

  return {
    expireOverdue: (now) => expireOverdue.run({ now }).changes,
    findReader: (id) => findReader.get(id),
    findBook: (id) => findBook.get(id),
    copyByCode: (code) => copyByCode.get(code),
    get: (id) => get.get(id),
    countPendingForReader: (readerId) => countPendingForReader.get(readerId),
    countPendingForBook: (bookId) => countPendingForBook.get(bookId),
    pendingBookIdsForReader: (readerId) => new Set(pendingBookIdsForReader.all(readerId)),
    pendingCountsForBooks(bookIds) {
      if (!bookIds.length) return {};
      const placeholders = bookIds.map(() => '?').join(',');
      const rows = db
        .prepare(
          `SELECT book_id, COUNT(*) AS count FROM reservations
          WHERE status = 'PENDING' AND book_id IN (${placeholders})
          GROUP BY book_id`,
        )
        .all(...bookIds);
      const counts = {};
      for (const row of rows) counts[row.book_id] = row.count;
      return counts;
    },
    insert: (values) => Number(insert.run(values).lastInsertRowid),
    cancel: (values) => cancel.run(values),
    reject: (values) => reject.run(values),
    confirm: (values) => confirm.run(values),
    list({ status = 'all', readerId = null, page = 1, pageSize = 10 } = {}) {
      const conditions = [];
      const params = {};
      if (readerId !== null) {
        conditions.push('rsv.reader_id = @readerId');
        params.readerId = readerId;
      }
      if (status !== 'all') {
        conditions.push('rsv.status = @status');
        params.status = status.toUpperCase();
      }
      const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
      const total = db
        .prepare(`SELECT count(*) FROM reservations rsv ${where}`)
        .pluck()
        .get(params);
      const pages = Math.max(1, Math.ceil(total / pageSize));
      const current = Math.min(page, pages);
      const reservations = db
        .prepare(
          `SELECT ${reservationColumns} ${joinedReservations} ${where}
          ORDER BY CASE WHEN rsv.status = 'PENDING' THEN 0 ELSE 1 END, rsv.id DESC
          LIMIT @limit OFFSET @offset`,
        )
        .all({ ...params, limit: pageSize, offset: (current - 1) * pageSize });
      return { reservations, pagination: { page: current, pages, total, pageSize } };
    },
  };
}
