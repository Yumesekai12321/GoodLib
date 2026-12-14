import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { openDatabase } from '../../src/db/connection.js';
import { migrate } from '../../src/db/migrate.js';
import { createApp } from '../../src/app.js';
import { bookSchema } from '../../src/validators/bookSchemas.js';
import { bookService } from '../../src/services/bookService.js';
import { loanService } from '../../src/services/loanService.js';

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
    rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
  });
  const service = bookService(db);
  return {
    db,
    filename,
    app: createApp(db, { auth: false }),
    service,
    create: (data = {}) => service.create(bookSchema.parse(validBook(data))),
  };
}

export function addLoanFixture(db, bookId, count = 2) {
  const clock = () => new Date('2026-11-08T06:00:00Z');
  const now = clock().toISOString();
  const readerId = Number(
    db
      .prepare(
        `INSERT INTO readers
    (code, full_name, name_search, created_at, updated_at) VALUES (?, ?, ?, ?, ?)`,
      )
      .run('STOCKTEST', 'Độc giả thử nghiệm', 'độc giả thử nghiệm', now, now).lastInsertRowid,
  );
  const service = loanService(db, { clock });
  const openIds = Array.from({ length: count }, () => service.borrow({ readerId, bookId }).id);
  return { service, readerId, openIds };
}
