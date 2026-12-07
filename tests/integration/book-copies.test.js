import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { formFields } from '../fixtures/form-fields.js';
import request from 'supertest';
import { openDatabase } from '../../src/db/connection.js';
import { migrate } from '../../src/db/migrate.js';
import { bookCopyService } from '../../src/services/bookCopyService.js';
import { loanService } from '../../src/services/loanService.js';
import { statisticsService } from '../../src/services/statisticsService.js';
import { fixture, validBook } from '../fixtures/database.js';

const now = '2026-11-20T00:00:00.000Z';
const legacyBook = `INSERT INTO books (id, code, title, title_search, author, total_quantity,
  available_quantity, is_active, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;

function legacyDatabase(t) {
  const db = openDatabase(':memory:');
  t.after(() => db.close());
  db.exec('CREATE TABLE schema_migrations (version TEXT PRIMARY KEY, applied_at TEXT NOT NULL)');
  for (const file of ['001_books.sql', '002_readers_loans.sql', '003_users.sql']) {
    db.exec(readFileSync(new URL(`../../db/migrations/${file}`, import.meta.url), 'utf8'));
    db.prepare('INSERT INTO schema_migrations VALUES (?, ?)').run(file, now);
  }
  return db;
}

test('US-03: migration preserves legacy stock snapshots and assigns every legacy loan a copy', (t) => {
  const db = legacyDatabase(t);
  const insertBook = db.prepare(legacyBook);
  insertBook.run(1, 'OPEN', 'Mùa hè', 'mùa hè', 'TÔ HOÀI'.normalize('NFD'), 3, 1, 1, now, now);
  insertBook.run(2, 'PAST', 'Mùa thu', 'mùa thu', '', 0, 0, 1, now, now);
  insertBook.run(3, 'ARCHIVE', 'Mùa đông', 'mùa đông', '', 2, 2, 0, now, now);
  db.prepare(
    `INSERT INTO readers (id, code, full_name, name_search, created_at, updated_at)
      VALUES (1, 'R1', 'Reader', 'reader', ?, ?)`,
  ).run(now, now);
  const insertLoan = db.prepare(`INSERT INTO loans (reader_id, book_id, borrowed_on, due_on,
    returned_on, created_at, updated_at) VALUES (1, ?, '2026-01-01', '2026-05-01', ?, ?, ?)`);
  insertLoan.run(1, null, now, now);
  insertLoan.run(1, null, now, now);
  insertLoan.run(2, '2026-03-02', now, now);

  migrate(db);
  migrate(db);

  assert.deepEqual(
    db.prepare('SELECT book_id, code, is_active FROM book_copies ORDER BY book_id, code').all(),
    [
      { book_id: 1, code: 'COPY-1-1', is_active: 1 },
      { book_id: 1, code: 'COPY-1-2', is_active: 1 },
      { book_id: 1, code: 'COPY-1-3', is_active: 1 },
      { book_id: 2, code: 'COPY-2-1', is_active: 0 },
      { book_id: 3, code: 'COPY-3-1', is_active: 0 },
      { book_id: 3, code: 'COPY-3-2', is_active: 0 },
    ],
  );
  assert.deepEqual(
    db
      .prepare(
        `SELECT c.code, l.returned_on FROM loans l JOIN book_copies c ON c.id=l.book_copy_id
      ORDER BY l.id`,
      )
      .all(),
    [
      { code: 'COPY-1-1', returned_on: null },
      { code: 'COPY-1-2', returned_on: null },
      { code: 'COPY-2-1', returned_on: '2026-03-02' },
    ],
  );
  assert.throws(
    () =>
      db
        .prepare(
          'UPDATE loans SET book_copy_id=(SELECT book_copy_id FROM loans WHERE id=1) WHERE id=2',
        )
        .run(),
    /UNIQUE constraint failed/,
  );
  assert.equal(db.prepare('SELECT author_search FROM books WHERE id=1').pluck().get(), 'tô hoài');
  assert.equal(db.prepare('SELECT total_quantity FROM books WHERE id=3').pluck().get(), 2);
  assert.deepEqual(db.pragma('foreign_key_check'), []);
});

test('US-03: an excessive legacy quantity stops migration without losing the original stock', (t) => {
  const db = legacyDatabase(t);
  db.prepare(legacyBook).run(1, 'LARGE', 'Large', 'large', '', 100001, 100001, 1, now, now);
  assert.throws(() => migrate(db), /book_copy_migration_legacy_quantity_limit/);
  assert.equal(db.prepare('SELECT total_quantity FROM books').pluck().get(), 100001);
  assert.equal(db.prepare('SELECT count(*) FROM schema_migrations').pluck().get(), 3);
  assert.equal(
    db.prepare("SELECT count(*) FROM sqlite_schema WHERE name='book_copies'").pluck().get(),
    0,
  );
});

test('US-03: archived legacy totals above the active catalog cap can migrate intact', (t) => {
  const db = legacyDatabase(t);
  db.prepare(legacyBook).run(
    1,
    'OLD-LARGE',
    'Large',
    'large',
    '',
    2000000000,
    2000000000,
    0,
    now,
    now,
  );
  migrate(db);
  assert.equal(db.prepare('SELECT total_quantity FROM books').pluck().get(), 2000000000);
  assert.equal(db.prepare('SELECT count(*) FROM book_copies WHERE is_active=1').pluck().get(), 0);
});

test('US-03: catalog totals manage physical copies while archiving only available copies', async (t) => {
  const { app, db, create } = fixture(t);
  const id = create();
  const copies = db.prepare(
    'SELECT id, code FROM book_copies WHERE book_id=? AND is_active=1 ORDER BY id',
  );
  assert.equal(copies.all(id).length, 3);
  const borrowed = copies.all(id).at(-1);
  db.prepare(
    `INSERT INTO readers (id, code, full_name, name_search, created_at, updated_at)
      VALUES (1, 'R1', 'Reader', 'reader', ?, ?)`,
  ).run(now, now);
  loanService(db, { clock: () => new Date(now) }).borrow({
    readerCode: 'R1',
    copyCode: borrowed.code,
  });
  await request(app)
    .post(`/books/${id}`)
    .type('form')
    .send({
      ...formFields((await request(app).get(`/books/${id}/edit`).expect(200)).text, 'bookVersion'),
      ...validBook({ total_quantity: '1' }),
    })
    .expect(303);
  assert.deepEqual(copies.all(id), [borrowed]);
  const stock = db.prepare('SELECT total_quantity, available_quantity FROM books WHERE id=?');
  assert.deepEqual(stock.get(id), { total_quantity: 1, available_quantity: 0 });
  await request(app)
    .post(`/books/${id}/copies/${borrowed.id}/archive`)
    .type('form')
    .send({ confirm: 'yes' })
    .expect(409);
  assert.deepEqual(copies.all(id), [borrowed]);
  await request(app)
    .get(`/books/${id}/copies`)
    .expect(200)
    .expect(/Đang mượn/);
});

test('US-03: copies can be added, edited and archived with title-scoped routes and globally unique codes', async (t) => {
  const { app, db, create } = fixture(t);
  const id = create({ total_quantity: '0' });
  const otherId = create({ code: 'BK002', total_quantity: '0' });
  const url = `/books/${id}/copies`;
  await request(app).get(`${url}/new`).expect(200);
  await request(app).post(url).type('form').send({ code: '  barcode-0123  ' }).expect(303);
  const copy = db.prepare('SELECT * FROM book_copies WHERE book_id=?').get(id);
  assert.equal(copy.code, 'BARCODE-0123');
  const stock = db.prepare('SELECT total_quantity, available_quantity FROM books WHERE id=?');
  assert.deepEqual(stock.get(id), { total_quantity: 1, available_quantity: 1 });
  await request(app)
    .get(`${url}/${copy.id}/edit`)
    .expect(200)
    .expect(/BARCODE-0123/);
  await request(app)
    .post(`/books/${otherId}/copies/${copy.id}`)
    .type('form')
    .send({ code: 'WRONG-TITLE' })
    .expect(404);
  await request(app)
    .post(`${url}/${copy.id}`)
    .type('form')
    .send({ code: 'barcode-0456' })
    .expect(303);
  await request(app)
    .get(url)
    .expect(200)
    .expect(/BARCODE-0456/);
  await request(app).post(`${url}/${copy.id}/archive`).type('form').send({}).expect(422);
  await request(app)
    .post(`${url}/${copy.id}/archive`)
    .type('form')
    .send({ confirm: 'yes' })
    .expect(303);
  await request(app)
    .post(`/books/${otherId}/copies`)
    .type('form')
    .send({ code: 'barcode-0456' })
    .expect(409);
  assert.deepEqual(stock.get(id), { total_quantity: 0, available_quantity: 0 });
  assert.equal(db.prepare('SELECT is_active FROM book_copies WHERE id=?').pluck().get(copy.id), 0);
});

test('US-03: failure updating title stock rolls back a physical-copy insert', (t) => {
  const { db, create } = fixture(t);
  const id = create({ total_quantity: '0' });
  db.exec(`CREATE TRIGGER fail_copy_stock BEFORE UPDATE ON books
    BEGIN SELECT RAISE(ABORT, 'injected stock failure'); END`);
  assert.throws(
    () => bookCopyService(db).create(id, { code: 'ROLLBACK' }),
    /injected stock failure/,
  );
  assert.equal(db.prepare('SELECT count(*) FROM book_copies').pluck().get(), 0);
  assert.equal(db.prepare('SELECT total_quantity FROM books').pluck().get(), 0);
});

test('US-09: search finds normalized author and ISBN segments and shows remaining stock', async (t) => {
  const { app, create } = fixture(t);
  const id = create({ author: 'QUÁCH TẤN', isbn: '978-0-306-40615-7', total_quantity: '2' });
  for (const q of ['quách tấn'.normalize('NFD'), '030640615', '978-0 306-40615-7']) {
    const response = await request(app).get('/books').query({ q }).expect(200);
    assert.match(response.text, /class="book-code">BK001/);
    assert.match(response.text, /class="quantity available">2</);
  }
  await request(app)
    .get('/books')
    .query({ q: 'quach tan' })
    .expect(/Không tìm thấy sách phù hợp/);
  await request(app)
    .get('/books')
    .query({ q: '---' })
    .expect(/Không tìm thấy sách phù hợp/);
  await request(app)
    .post('/books')
    .type('form')
    .send(validBook({ code: 'BK002', isbn: '12ABC' }))
    .expect(422);
  await request(app)
    .post(`/books/${id}`)
    .type('form')
    .send({
      ...formFields((await request(app).get(`/books/${id}/edit`).expect(200)).text, 'bookVersion'),
      ...validBook(),
    })
    .expect(303);
  await request(app)
    .get('/books')
    .query({ q: '9780306406157' })
    .expect(/class="book-code">BK001/);
});

test('GL-17: a loan locks its barcode until the copy is returned', async (t) => {
  const { db, app, create } = fixture(t);
  const bookId = create({ total_quantity: '1' });
  const copy = db.prepare('SELECT id, code FROM book_copies WHERE book_id=?').get(bookId);
  const readerId = Number(
    db
      .prepare(
        "INSERT INTO readers (code, full_name, name_search, created_at, updated_at) VALUES ('R-GL17', 'Reader', 'reader', ?, ?)",
      )
      .run(now, now).lastInsertRowid,
  );
  const loans = loanService(db);
  const { id } = loans.borrow({ readerId, bookId });
  const resource = '/books/' + bookId + '/copies/' + copy.id;
  const lockedForm = await request(app)
    .get(resource + '/edit')
    .expect(200);
  assert.match(lockedForm.text, /có thể đổi mã vạch sau khi sách được trả/);
  assert.doesNotMatch(lockedForm.text, /name="code"/);
  await request(app).post(resource).type('form').send({ code: 'NEW-BARCODE' }).expect(409);
  const preview = await request(app)
    .get('/loans/return')
    .query({ copyCode: copy.code })
    .expect(200);
  assert.match(preview.text, /Xác nhận trả sách/);
  assert.equal(loans.get(id).copy_code, copy.code);
  const finePreview = preview.text.match(/name="finePreview"\s+value="([0-9]+:[0-9]+)"/)?.[1];
  assert.ok(finePreview);
  await request(app)
    .post('/loans/' + id + '/return')
    .type('form')
    .send({ confirm: 'yes', finePreview })
    .expect(303);
  await request(app).post(resource).type('form').send({ code: 'NEW-BARCODE' }).expect(303);
  assert.equal(
    db.prepare('SELECT code FROM book_copies WHERE id=?').pluck().get(copy.id),
    'NEW-BARCODE',
  );
});

test('GL-18: upgraded historical returns are counted by dates without assigning retroactive fines', (t) => {
  const db = legacyDatabase(t);
  db.prepare(legacyBook).run(1, 'PAST', 'Legacy', 'legacy', '', 1, 1, 1, now, now);
  db.prepare(
    "INSERT INTO readers (id, code, full_name, name_search, created_at, updated_at) VALUES (1, 'R1', 'Reader', 'reader', ?, ?)",
  ).run(now, now);
  const loan = db.prepare(
    "INSERT INTO loans (reader_id, book_id, borrowed_on, due_on, returned_on, created_at, updated_at) VALUES (1, 1, '2026-11-01', '2026-11-15', ?, ?, ?)",
  );
  loan.run('2026-11-15', now, now);
  loan.run('2026-11-20', now, now);
  migrate(db);
  const { overview } = statisticsService(db, { clock: () => new Date(now) }).dashboard();
  assert.equal(overview.returned_loans, 2);
  assert.equal(overview.returned_late_loans, 1);
  assert.equal(overview.returned_on_time_loans, 1);
  assert.equal(overview.recorded_fine_total, 0);
  assert.deepEqual(db.prepare('SELECT fine_amount FROM loans ORDER BY id').pluck().all(), [0, 0]);
});
