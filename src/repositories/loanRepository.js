import { borrowableBookQuantitySql } from './reservationRepository.js';

const joinedLoans = `FROM loans l
  JOIN readers r ON r.id = l.reader_id
  JOIN books b ON b.id = l.book_id
  LEFT JOIN book_copies c ON c.id = l.book_copy_id`;
const loanColumns = `l.*, r.code AS reader_code, r.full_name, b.code AS book_code,
  b.title, b.available_quantity, c.code AS copy_code`;
const openCopy = `SELECT 1 FROM loans open_loan
  WHERE open_loan.book_copy_id=c.id AND open_loan.returned_on IS NULL`;

export function loanRepository(db) {
  const findReader = db.prepare('SELECT id, code, full_name, is_active FROM readers WHERE id=?');
  const readerByCode = db.prepare(
    'SELECT id, code, full_name, is_active FROM readers WHERE code=?',
  );
  const findBook = db.prepare(
    'SELECT id, code, available_quantity, is_active FROM books WHERE id=?',
  );
  const freeCopy = db.prepare(`SELECT c.id FROM book_copies c
    WHERE c.book_id=? AND c.is_active=1 AND NOT EXISTS (${openCopy}) ORDER BY c.id LIMIT 1`);
  const copyByCode = db.prepare(`SELECT c.id,c.book_id,c.is_active,EXISTS (${openCopy}) AS in_use
    FROM book_copies c WHERE c.code=?`);
  const get = db.prepare(`SELECT ${loanColumns} ${joinedLoans} WHERE l.id=?`);
  const openByCopyCode = db.prepare(
    `SELECT ${loanColumns} ${joinedLoans} WHERE c.code=? AND l.returned_on IS NULL`,
  );
  const isReaderOverdue = db.prepare(
    'SELECT 1 FROM loans WHERE reader_id=? AND returned_on IS NULL AND due_on<? LIMIT 1',
  );
  const countOpen = db
    .prepare('SELECT count(*) FROM loans WHERE reader_id=? AND returned_on IS NULL')
    .pluck();
  const take = db
    .prepare(
      `UPDATE books
    SET available_quantity=available_quantity-1, updated_at=@now
    WHERE id=@bookId AND is_active=1 AND available_quantity>0
    RETURNING available_quantity`,
    )
    .pluck();
  const restore = db.prepare(`UPDATE books
    SET available_quantity=available_quantity+1, updated_at=@now
    WHERE id=@bookId AND available_quantity<total_quantity`);
  const insertSlip =
    db.prepare(`INSERT INTO loan_slips(reader_id,borrowed_on,actor_user_id,created_at,operation_id)
    VALUES (@readerId,@borrowed,@actorUserId,@now,@operationId)`);
  const findCheckout =
    db.prepare(`SELECT l.id, s.id AS slip_id, s.reader_id, s.actor_user_id, l.book_id, b.available_quantity
    FROM loan_slips s JOIN loans l ON l.loan_slip_id=s.id JOIN books b ON b.id=l.book_id
    WHERE s.operation_id=?`);
  const getSlip =
    db.prepare(`SELECT s.*, r.code AS reader_code, r.full_name, u.username AS actor_username
    FROM loan_slips s JOIN readers r ON r.id=s.reader_id LEFT JOIN users u ON u.id=s.actor_user_id
    WHERE s.id=?`);
  const slipLoans = db.prepare(
    `SELECT ${loanColumns} ${joinedLoans} WHERE l.loan_slip_id=? ORDER BY l.id`,
  );
  const insert = db.prepare(`INSERT INTO loans
    (loan_slip_id, reader_id, book_id, book_copy_id, borrowed_on, due_on, created_at, updated_at)
    VALUES (@slipId, @readerId, @bookId, @copyId, @borrowed, @due, @now, @now)`);
  const markReturned = db.prepare(`UPDATE loans
    SET returned_on=@today, overdue_days=@overdueDays, fine_amount=@fineAmount,
        fine_rate_applied=@fineRateApplied, updated_at=@now
    WHERE id=@loanId AND returned_on IS NULL`);
  const event = db.prepare(`INSERT INTO loan_events
    (loan_id,event_type,previous_due_on,new_due_on,actor_user_id,occurred_at)
    VALUES (@loanId,@type,@previousDue,@newDue,@actorUserId,@now)`);
  const renew =
    db.prepare(`UPDATE loans SET due_on=@newDue,renew_count=renew_count+1,updated_at=@now
    WHERE id=@loanId AND returned_on IS NULL AND renew_count<@limit AND due_on>=@today`);
  const activity = db.prepare(`SELECT e.event_type,e.previous_due_on,e.new_due_on,e.occurred_at,
    u.username AS actor_username FROM loan_events e LEFT JOIN users u ON u.id=e.actor_user_id
    WHERE e.loan_id=? ORDER BY e.id`);
  const selectableReaders = db.prepare(`SELECT id,code,full_name FROM readers
    WHERE is_active=1 ORDER BY name_search, code`);
  const selectableBooks = db.prepare(`SELECT id, code, title,
    ${borrowableBookQuantitySql} AS borrowable_quantity FROM books
    WHERE is_active=1 AND available_quantity>0 ORDER BY title_search, code`);

  return {
    findReader: (id) => findReader.get(id),
    readerByCode: (code) => readerByCode.get(code),
    findBook: (id) => findBook.get(id),
    freeCopy: (id) => freeCopy.get(id),
    copyByCode: (code) => copyByCode.get(code),
    openByCopyCode: (code) => openByCopyCode.get(code),
    isReaderOverdue: (id, date) => Boolean(isReaderOverdue.get(id, date)),
    get: (id) => get.get(id),
    countOpen: (id) => countOpen.get(id),
    take: (values) => take.get(values),
    restore: (values) => restore.run(values),
    findCheckout: (operationId) => findCheckout.get(operationId),
    insertSlip: (values) => Number(insertSlip.run(values).lastInsertRowid),
    getSlip: (id) => getSlip.get(id),
    slipLoans: (id) => slipLoans.all(id),
    insert: (values) => Number(insert.run(values).lastInsertRowid),
    markReturned: (values) => markReturned.run(values),
    renew: (values) => renew.run(values),
    activity: (id) => activity.all(id),
    event: ({ previousDue = null, newDue = null, ...values }) =>
      event.run({ previousDue, newDue, ...values }),
    choices: (now) => ({ readers: selectableReaders.all(), books: selectableBooks.all({ now }) }),
    list({ status, readerId, overdue, today, page, pageSize }) {
      const conditions = [];
      const params = {};
      if (readerId !== null) {
        conditions.push('l.reader_id=@readerId');
        params.readerId = readerId;
      }
      if (overdue) {
        conditions.push('l.returned_on IS NULL', 'l.due_on<@today');
        params.today = today;
      } else if (status === 'open') conditions.push('l.returned_on IS NULL');
      else if (status === 'returned') conditions.push('l.returned_on IS NOT NULL');
      const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
      const total = db.prepare(`SELECT count(*) FROM loans l ${where}`).pluck().get(params);
      const pages = Math.max(1, Math.ceil(total / pageSize));
      const current = Math.min(page, pages);
      const order = overdue ? 'l.due_on, l.id DESC' : 'l.id DESC';
      const loans = db
        .prepare(
          `SELECT ${loanColumns},
          CASE WHEN l.returned_on IS NULL AND l.due_on<@currentDate
            THEN CAST(julianday(@currentDate)-julianday(l.due_on) AS INTEGER) ELSE 0 END AS days_late
          ${joinedLoans} ${where} ORDER BY ${order}
          LIMIT @limit OFFSET @offset`,
        )
        .all({ ...params, currentDate: today, limit: pageSize, offset: (current - 1) * pageSize });
      return { loans, pagination: { page: current, pages, total, pageSize } };
    },
  };
}
