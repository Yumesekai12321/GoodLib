import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { openDatabase } from '../../src/db/connection.js';
import { migrate } from '../../src/db/migrate.js';
import { createApp } from '../../src/app.js';
import { bookSchema } from '../../src/validators/bookSchemas.js';
import { bookService } from '../../src/services/bookService.js';

export const validBook = (overrides = {}) => ({
  code: 'BK001',
  title: 'Dế Mèn phiêu lưu ký',
  author: 'Tô Hoài',
  category: 'Thiếu nhi',
  published_year: '1941',
  total_quantity: '3',
  ...overrides,
});

export function fixture(t) {
  const folder = mkdtempSync(path.join(tmpdir(), 'goodlib-test-'));
  const filename = path.join(folder, 'test.db');
  const db = openDatabase(filename);
  migrate(db);
  t.after(() => {
    if (db.open) db.close();
    rmSync(folder, { recursive: true, force: true });
  });
  const service = bookService(db);
  return {
    db,
    filename,
    app: createApp(db),
    service,
    create: (data = {}) => service.create(bookSchema.parse(validBook(data))),
  };
}

export function addLoanFixture(db, bookId, openCount = 2, returnedCount = 0) {
  const now = new Date().toISOString();
  const readerId = Number(
    db
      .prepare(
        `INSERT INTO readers
        (code, full_name, name_search, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?)`,
      )
      .run(`TEST${Date.now()}`, 'Test Reader', 'test reader', now, now).lastInsertRowid,
  );
  const insertLoan = db.prepare(`INSERT INTO loans
    (reader_id, book_id, borrowed_on, due_on, returned_on, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)`);
  for (let i = 0; i < openCount; i++)
    insertLoan.run(readerId, bookId, '2026-11-01', '2026-11-15', null, now, now);
  for (let i = 0; i < returnedCount; i++)
    insertLoan.run(readerId, bookId, '2026-11-01', '2026-11-15', '2026-11-08', now, now);
  db.prepare('UPDATE books SET available_quantity=total_quantity-? WHERE id=?').run(
    openCount,
    bookId,
  );
}
