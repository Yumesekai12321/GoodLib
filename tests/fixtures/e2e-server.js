import { mkdtempSync, rmSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { openDatabase } from '../../src/db/connection.js';
import { migrate } from '../../src/db/migrate.js';
import { createApp } from '../../src/app.js';
import { seed } from '../../db/seeds/demo.js';
import { provisionUser } from '../../src/services/authService.js';
import { loanService } from '../../src/services/loanService.js';

const folder = mkdtempSync(path.join(tmpdir(), 'goodlib-e2e-'));
const db = openDatabase(path.join(folder, 'browser.db'));
migrate(db);
seed(db);
await provisionUser(db, {
  username: 'goodlib-test',
  password: 'Goodlib-browser-test-2026!',
  role: 'LIBRARIAN',
});
await provisionUser(db, {
  username: 'goodlib-circulation',
  password: 'Goodlib-browser-test-2026!',
  role: 'LIBRARIAN',
});
await provisionUser(db, {
  username: 'goodlib-sprint4-librarian',
  password: 'Goodlib-browser-test-2026!',
  role: 'LIBRARIAN',
});
await provisionUser(db, {
  username: 'goodlib-admin',
  password: 'Goodlib-browser-test-2026!',
  role: 'ADMIN',
});
db.prepare(
  `UPDATE book_copies SET code='SCANVN003' WHERE id=(
  SELECT c.id FROM book_copies c JOIN books b ON b.id=c.book_id WHERE b.code='VN003'
  ORDER BY c.id LIMIT 1
)`,
).run();
const slipCopies = db
  .prepare(
    `SELECT c.id FROM book_copies c JOIN books b ON b.id=c.book_id
    WHERE b.code='VN004' ORDER BY c.id`,
  )
  .pluck()
  .all();
const setCopyCode = db.prepare('UPDATE book_copies SET code=? WHERE id=?');
setCopyCode.run('BATCHVN004A', slipCopies[0]);
setCopyCode.run('BATCHVN004B', slipCopies[1]);
const past = () => new Date('2026-11-14T05:00:00.000Z');
const stamp = past().toISOString();
const readerId = Number(
  db
    .prepare(
      `INSERT INTO readers (code, full_name, name_search, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?)`,
    )
    .run('E2EOVERDUE', 'Độc giả quá hạn', 'độc giả quá hạn', stamp, stamp).lastInsertRowid,
);
const bookId = db.prepare("SELECT id FROM books WHERE code='VN002'").pluck().get();
loanService(db, { clock: past }).borrow({ readerId, bookId });
const differentReader = Number(
  db
    .prepare(
      `INSERT INTO readers
  (code, full_name, name_search, created_at, updated_at) VALUES (?, ?, ?, ?, ?)`,
    )
    .run('E2EOTHER', 'Độc giả khác', 'độc giả khác', stamp, stamp).lastInsertRowid,
);
const otherBook = db.prepare("SELECT id FROM books WHERE code='IT001'").pluck().get();
loanService(db, { clock: past }).borrow({ readerId: differentReader, bookId: otherBook });
const finePast = () => new Date('2026-11-10T05:00:00.000Z');
const fineStamp = finePast().toISOString();
const fineReader = Number(
  db
    .prepare(
      `INSERT INTO readers (code, full_name, name_search, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?)`,
    )
    .run('E2EFINE', 'Độc giả phạt trễ', 'độc giả phạt trễ', fineStamp, fineStamp).lastInsertRowid,
);
loanService(db, { clock: finePast }).borrow({ readerId: fineReader, bookId: otherBook });
db.prepare(
  `INSERT INTO readers (code, full_name, name_search, created_at, updated_at)
  VALUES (?, ?, ?, ?, ?)`,
).run('E2ERESERVE', 'Độc giả đặt mượn', 'độc giả đặt mượn', stamp, stamp);
await provisionUser(db, {
  username: 'goodlib-reserve-reader',
  password: 'Goodlib-browser-test-2026!',
  role: 'READER',
  readerCode: 'E2ERESERVE',
});
await provisionUser(db, {
  username: 'goodlib-reader',
  password: 'Goodlib-browser-test-2026!',
  role: 'READER',
  readerCode: 'E2EOVERDUE',
});
const server = createApp(db, {
  sessionSecret: randomBytes(32).toString('hex'),
  clock: () => new Date('2026-11-29T05:00:00.000Z'),
}).listen(3107, '127.0.0.1');
for (const signal of ['SIGINT', 'SIGTERM'])
  process.on(signal, () =>
    server.close(() => {
      db.close();
      rmSync(folder, { recursive: true, force: true });
      process.exit(0);
    }),
  );
