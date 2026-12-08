import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { openDatabase } from '../../src/db/connection.js';
import { migrate } from '../../src/db/migrate.js';
import { provisionUser } from '../../src/services/authService.js';
import { bookService } from '../../src/services/bookService.js';
import { loanService } from '../../src/services/loanService.js';
import { policyService } from '../../src/services/policyService.js';
import { reservationService } from '../../src/services/reservationService.js';
import { auditStock } from '../../src/services/stockAudit.js';

function csrfFrom(html) {
  const token = html.match(/name="_csrf"\s+value="([0-9a-f]+)"/)?.[1];
  assert.ok(token, 'Expected CSRF token in HTML');
  return token;
}

async function loginAgent(app, username, password) {
  const agent = request.agent(app);
  const loginPage = await agent.get('/login').expect(200);
  await agent
    .post('/login')
    .type('form')
    .send({ username, password, _csrf: csrfFrom(loginPage.text) })
    .expect(303);
  return agent;
}

function fixture(t, initialInstant = new Date('2026-12-01T02:00:00Z')) {
  let instant = initialInstant;
  const clock = () => instant;
  const folder = mkdtempSync(path.join(tmpdir(), 'goodlib-reserve-'));
  const filename = path.join(folder, 'reserve.db');
  const db = openDatabase(filename);
  migrate(db);
  t.after(() => {
    if (db.open) db.close();
    rmSync(folder, { recursive: true, force: true });
  });
  const stamp = initialInstant.toISOString();
  const addReader = (code) =>
    Number(
      db
        .prepare(
          'INSERT INTO readers (code, full_name, name_search, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
        )
        .run(code, `Bạn đọc ${code}`, `bạn đọc ${code.toLowerCase()}`, stamp, stamp)
        .lastInsertRowid,
    );
  return {
    db,
    clock,
    setClock(next) {
      instant = next;
    },
    addReader,
    app: createApp(db, { sessionSecret: randomBytes(32).toString('hex'), clock }),
  };
}

test('HQK-RSV-01: reader reserves from catalog, views expiry and cancels, while staff confirm anytime before expiry', async (t) => {
  const { db, app, clock, setClock, addReader } = fixture(t);
  const books = bookService(db);
  const b1 = books.create({
    code: 'RSV01',
    title: 'Đắc nhân tâm',
    author: 'Dale Carnegie',
    category: 'Kỹ năng',
    published_year: 2020,
    total_quantity: 2,
  });
  const b2 = books.create({
    code: 'RSV02',
    title: 'Nhà giả kim',
    author: 'Paulo Coelho',
    category: 'Văn học',
    published_year: 2021,
    total_quantity: 1,
  });
  addReader('R01');
  addReader('R02');

  await provisionUser(db, {
    username: 'reader1',
    password: 'Goodlib-reserve-password-1!',
    role: 'READER',
    readerCode: 'R01',
  });
  await provisionUser(db, {
    username: 'reader2',
    password: 'Goodlib-reserve-password-1!',
    role: 'READER',
    readerCode: 'R02',
  });
  await provisionUser(db, {
    username: 'librarian1',
    password: 'Goodlib-reserve-password-1!',
    role: 'LIBRARIAN',
  });

  const reader1 = await loginAgent(app, 'reader1', 'Goodlib-reserve-password-1!');
  await reader1.get('/reservations').expect(403);

  const catalog = await reader1.get('/catalog').expect(200);
  const csrfR1 = csrfFrom(catalog.text);
  assert.match(catalog.text, /href="\/my-reservations"/);

  // Reader 1 reserves RSV01 (hold = 24h from 2026-12-01T02:00:00Z -> expires 2026-12-02T02:00:00Z).
  const resPost = await reader1
    .post(`/catalog/${b1}/reserve`)
    .type('form')
    .send({ _csrf: csrfR1 })
    .expect(303);
  assert.equal(resPost.headers.location, '/my-reservations?notice=reserved');

  const myRes = await reader1.get(resPost.headers.location).expect(200);
  assert.match(myRes.text, /Đã gửi yêu cầu đặt mượn sách/);
  assert.match(myRes.text, /2026-12-02 09:00/); // +07:00 local display

  // Duplicate pending reservation on same book is rejected (409).
  await reader1.post(`/catalog/${b1}/reserve`).type('form').send({ _csrf: csrfR1 }).expect(409);

  // Reader 1 reserves RSV02 (only 1 copy) and cancels it.
  await reader1.post(`/catalog/${b2}/reserve`).type('form').send({ _csrf: csrfR1 }).expect(303);
  const rsv2Id = db
    .prepare("SELECT id FROM reservations WHERE book_id = ? AND status = 'PENDING'")
    .pluck()
    .get(b2);

  // Reader 2 cannot reserve RSV02 while Reader 1 holds the only copy, nor cancel Reader 1's request.
  const reader2 = await loginAgent(app, 'reader2', 'Goodlib-reserve-password-1!');
  const csrfR2 = csrfFrom((await reader2.get('/catalog').expect(200)).text);
  for (let i = 0; i < 10; i++) {
    books.create({
      code: 'FILTER' + i,
      title: 'Nhà sách thử nghiệm ' + i,
      author: '',
      category: '',
      published_year: 2025,
      total_quantity: 1,
    });
  }
  const conflict = await reader2
    .post('/catalog/' + b2 + '/reserve')
    .query({ q: 'Nhà', page: 2 })
    .type('form')
    .send({ _csrf: csrfR2 })
    .expect(409);
  assert.match(conflict.text, /name="q" value="Nhà"/);
  assert.match(conflict.text, /Trang 2 \/ 2/);
  assert.match(conflict.text, /Đã giữ hết/);
  assert.match(conflict.text, /class="quantity">1<\/span>/);
  assert.match(conflict.text, /class="quantity available">0<\/span>/);
  assert.doesNotMatch(conflict.text, /aria-label="Đặt mượn RSV02"/);
  assert.match(conflict.text, /href="\/catalog" aria-current="page"/);
  await reader2
    .post(`/my-reservations/${rsv2Id}/cancel`)
    .type('form')
    .send({ confirm: 'yes', _csrf: csrfR2 })
    .expect(404);

  // Reader 1 cancels RSV02 -> slot frees immediately for Reader 2.
  await reader1
    .post(`/my-reservations/${rsv2Id}/cancel`)
    .type('form')
    .send({ confirm: 'yes', _csrf: csrfR1 })
    .expect(303);
  await reader2.post(`/catalog/${b2}/reserve`).type('form').send({ _csrf: csrfR2 }).expect(303);

  // Librarian confirms Reader 1's RSV01 10 minutes later (anytime before expiry, not waiting for next morning).
  setClock(new Date('2026-12-01T02:10:00Z'));
  const rsv1Id = db
    .prepare("SELECT id FROM reservations WHERE book_id = ? AND status = 'PENDING'")
    .pluck()
    .get(b1);
  const librarian = await loginAgent(app, 'librarian1', 'Goodlib-reserve-password-1!');
  const borrowForm = await librarian.get('/loans/new').expect(200);
  assert.match(
    borrowForm.text,
    /<option value="\d+" disabled>RSV02 · Nhà giả kim \(đã giữ hết\)<\/option>/,
  );
  const confirmPage = await librarian.get(`/reservations/${rsv1Id}/confirm`).expect(200);
  const copyCode = db
    .prepare('SELECT code FROM book_copies WHERE book_id = ? ORDER BY id LIMIT 1')
    .pluck()
    .get(b1);

  const confirmed = await librarian
    .post(`/reservations/${rsv1Id}/confirm`)
    .type('form')
    .send({ confirm: 'yes', copyCode, _csrf: csrfFrom(confirmPage.text) })
    .expect(303);
  assert.equal(confirmed.headers.location, '/reservations?notice=confirmed');

  const row = reservationService(db, { clock }).get(rsv1Id);
  assert.equal(row.status, 'CONFIRMED');
  assert.ok(row.loan_id);
  assert.equal(row.copy_code, copyCode);
  assert.equal(db.prepare('SELECT available_quantity FROM books WHERE id = ?').pluck().get(b1), 1);
  assert.deepEqual(auditStock(db), []);
});

test('HQK-RSV-02: expired reservations automatically transition to EXPIRED, cannot be confirmed and release hold slots', async (t) => {
  const { db, app, clock, setClock, addReader } = fixture(t);
  const books = bookService(db);
  const b1 = books.create({
    code: 'EXP01',
    title: 'Sách hết hạn giữ',
    author: '',
    category: '',
    published_year: 2025,
    total_quantity: 1,
  });
  const r1 = addReader('R01');
  const r2 = addReader('R02');

  policyService(db, { clock }).update({
    max_open_loans: 5,
    loan_days: 14,
    max_renewals: 1,
    renewal_days: 14,
    fine_per_day: 2000,
    max_fine_per_loan: 200000,
    reservation_hold_hours: 4,
  });

  const reservations = reservationService(db, { clock });
  const created = reservations.reserve({ readerId: r1, bookId: b1 });
  assert.equal(created.expires_at, '2026-12-01T06:00:00.000Z');

  // Reader 2 is blocked while hold is active.
  assert.throws(() => reservations.reserve({ readerId: r2, bookId: b1 }), { status: 409 });

  const timedBooks = bookService(db, { clock });
  assert.equal(timedBooks.list('EXP01', 1).books[0].borrowable_quantity, 0);

  // At the exact expiry time, the slot is already available again.
  setClock(new Date('2026-12-01T06:00:00Z'));
  assert.equal(timedBooks.list('EXP01', 1).books[0].borrowable_quantity, 1);
  await provisionUser(db, {
    username: 'librarian1',
    password: 'Goodlib-reserve-password-1!',
    role: 'LIBRARIAN',
  });
  const librarian = await loginAgent(app, 'librarian1', 'Goodlib-reserve-password-1!');
  const listPage = await librarian.get('/reservations').expect(200);
  assert.match(listPage.text, /Hết hạn/);

  const confirmPage = await librarian.get(`/reservations/${created.id}/confirm`).expect(200);
  await librarian
    .post(`/reservations/${created.id}/confirm`)
    .type('form')
    .send({ confirm: 'yes', copyCode: '', _csrf: csrfFrom(confirmPage.text) })
    .expect(409);

  const r2Hold = reservations.reserve({ readerId: r2, bookId: b1 });
  assert.equal(r2Hold.status, 'PENDING');
  assert.equal(reservations.get(created.id).status, 'EXPIRED');
});

test('HQK-RSV-03: reservation enforces combined loan+hold limit, overdue block, rejection and DB audit', async (t) => {
  const { db, clock, setClock, addReader } = fixture(t);
  const books = bookService(db);
  const b1 = books.create({
    code: 'LIM01',
    title: 'Sách kiểm tra hạn mức',
    author: '',
    category: '',
    published_year: 2025,
    total_quantity: 5,
  });
  const b2 = books.create({
    code: 'LIM02',
    title: 'Sách 2',
    author: '',
    category: '',
    published_year: 2025,
    total_quantity: 2,
  });
  const b3 = books.create({
    code: 'LIM03',
    title: 'Sách quá hạn',
    author: '',
    category: '',
    published_year: 2025,
    total_quantity: 2,
  });
  const r1 = addReader('R01');
  const r2 = addReader('R02');

  policyService(db, { clock }).update({
    max_open_loans: 2,
    loan_days: 7,
    max_renewals: 1,
    renewal_days: 7,
    fine_per_day: 2000,
    max_fine_per_loan: 200000,
    reservation_hold_hours: 24,
  });

  const loans = loanService(db, { clock });
  const reservations = reservationService(db, { clock });

  // R01 has 1 open loan + 1 pending reservation => total 2 = max_open_loans => 2nd reservation fails.
  loans.borrow({ readerId: r1, bookId: b1 });
  const pending = reservations.reserve({ readerId: r1, bookId: b1 });
  assert.throws(() => reservations.reserve({ readerId: r1, bookId: b2 }), {
    status: 409,
    message: /tối đa 2/,
  });

  // Staff rejects R01's pending reservation -> status REJECTED.
  reservations.reject({ reservationId: pending.id });
  assert.equal(reservations.get(pending.id).status, 'REJECTED');

  // R02 borrows on 2026-12-01 (due 2026-12-08); after 2026-12-09 overdue reader cannot reserve.
  loans.borrow({ readerId: r2, bookId: b3 });
  setClock(new Date('2026-12-09T02:00:00Z'));
  assert.throws(() => reservations.reserve({ readerId: r2, bookId: b2 }), {
    status: 409,
    message: /quá hạn/,
  });

  assert.deepEqual(auditStock(db), []);
});
