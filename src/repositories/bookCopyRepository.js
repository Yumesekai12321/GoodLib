const onLoan = `EXISTS (
  SELECT 1 FROM loans l WHERE l.book_copy_id=c.id AND l.returned_on IS NULL
)`;

export function bookCopyRepository(db) {
  const findCode = db.prepare('SELECT id FROM book_copies WHERE code=?');
  const findActive = db.prepare(`SELECT c.*, ${onLoan} AS on_loan
    FROM book_copies c WHERE c.book_id=? AND c.id=? AND c.is_active=1`);
  const count = db
    .prepare('SELECT count(*) FROM book_copies WHERE book_id=? AND is_active=1')
    .pluck();
  const list = db.prepare(`SELECT c.*, ${onLoan} AS on_loan FROM book_copies c
    WHERE c.book_id=? AND c.is_active=1 ORDER BY c.id LIMIT ? OFFSET ?`);
  const insert = db.prepare(`INSERT INTO book_copies (book_id, code, created_at, updated_at)
    VALUES (?, ?, ?, ?)`);
  const generate = db.prepare(`WITH RECURSIVE copies(n) AS (
    SELECT 1 UNION ALL SELECT n+1 FROM copies WHERE n < @quantity
  )
  INSERT INTO book_copies (book_id, code, created_at, updated_at)
  SELECT @bookId, 'COPY-' || hex(randomblob(12)), @now, @now FROM copies`);
  const update = db.prepare('UPDATE book_copies SET code=?, updated_at=? WHERE id=?');
  const archive = db.prepare('UPDATE book_copies SET is_active=0, updated_at=? WHERE id=?');
  const archiveAvailable = db.prepare(`UPDATE book_copies SET is_active=0, updated_at=@now
    WHERE id IN (SELECT c.id FROM book_copies c WHERE c.book_id=@bookId AND c.is_active=1
      AND NOT ${onLoan} ORDER BY c.id DESC LIMIT @quantity)`);
  const archiveForBook = db.prepare(`UPDATE book_copies SET is_active=0, updated_at=?
    WHERE book_id=? AND is_active=1`);

  return {
    findCode: (code) => findCode.get(code),
    findActive: (bookId, id) => findActive.get(bookId, id),
    count: (bookId) => count.get(bookId),
    list: (bookId, limit, offset) => list.all(bookId, limit, offset),
    insert: (bookId, code, now) => insert.run(bookId, code, now, now),
    generate: (bookId, quantity, now) => generate.run({ bookId, quantity, now }),
    update: (id, code, now) => update.run(code, now, id),
    archive: (id, now) => archive.run(now, id),
    archiveAvailable: (bookId, quantity, now) => archiveAvailable.run({ bookId, quantity, now }),
    archiveForBook: (bookId, now) => archiveForBook.run(now, bookId),
  };
}
