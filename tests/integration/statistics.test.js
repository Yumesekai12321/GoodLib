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
import { statisticsService } from '../../src/services/statisticsService.js';

function fixture(t, instant = new Date('2026-11-29T05:00:00Z')) {
  const folder = mkdtempSync(path.join(tmpdir(), 'goodlib-stats-'));
  const filename = path.join(folder, 'stats.db');
  const db = openDatabase(filename);
  migrate(db);
  t.after(() => {
    if (db.open) db.close();
    rmSync(folder, { recursive: true, force: true });
  });
  return {
    db,
    app: createApp(db, { sessionSecret: randomBytes(32).toString('hex'), clock: () => instant }),
  };
}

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

test('S4-01: ADMIN and LIBRARIAN can view statistics while READER and guests are blocked', async (t) => {
  const { db, app } = fixture(t);
  await provisionUser(db, {
    username: 'admin1',
    password: 'Goodlib-stats-password-1!',
    role: 'ADMIN',
  });
  await provisionUser(db, {
    username: 'librarian1',
    password: 'Goodlib-stats-password-1!',
    role: 'LIBRARIAN',
  });
  db.prepare(
    `INSERT INTO readers (code, full_name, name_search, created_at, updated_at)
     VALUES ('R1', 'Bạn đọc A', 'bạn đọc a', '2026-11-01T00:00:00Z', '2026-11-01T00:00:00Z')`,
  ).run();
  await provisionUser(db, {
    username: 'reader1',
    password: 'Goodlib-stats-password-1!',
    role: 'READER',
    readerCode: 'R1',
  });

  await request(app).get('/statistics').expect(302).expect('Location', '/login');
  const reader = await loginAgent(app, 'reader1', 'Goodlib-stats-password-1!');
  await reader.get('/statistics').expect(403);

  const librarian = await loginAgent(app, 'librarian1', 'Goodlib-stats-password-1!');
  await librarian.get('/statistics').expect(200);

  const admin = await loginAgent(app, 'admin1', 'Goodlib-stats-password-1!');
  await admin.get('/statistics').expect(200);
});

test('S4-01: statistics dashboard computes accurate metrics, fines, rankings and CSP-clean SVG chart', async (t) => {
  let instant = new Date('2026-11-10T05:00:00Z');
  const { db } = fixture(t, instant);
  const books = bookService(db);
  const b1 = books.create({
    code: 'ST01',
    title: 'Sách Văn Học',
    author: 'Tác giả A',
    category: 'Văn học',
    published_year: 2020,
    total_quantity: 4,
  });
  const b2 = books.create({
    code: 'ST02',
    title: 'Sách Tin Học',
    author: 'Tác giả B',
    category: 'Tin học',
    published_year: 2024,
    total_quantity: 2,
  });
  const b3 = books.create({
    code: 'ST03',
    title: 'Sách Đã Lưu Trữ',
    author: '',
    category: '',
    published_year: null,
    total_quantity: 1,
  });
  books.archive(b3);

  const stamp = instant.toISOString();
  const addReader = (code) =>
    Number(
      db
        .prepare(
          'INSERT INTO readers (code, full_name, name_search, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
        )
        .run(code, code, code.toLowerCase(), stamp, stamp).lastInsertRowid,
    );
  const r1 = addReader('R01');
  const r2 = addReader('R02');

  const loans = loanService(db, { clock: () => instant });
  const returnedLate = loans.borrow({ readerId: r1, bookId: b1 });
  loans.borrow({ readerId: r1, bookId: b1 }); // open overdue (due 2026-11-24)

  // Return 5 days late on 2026-11-29 -> 10,000 VND recorded.
  instant = new Date('2026-11-29T05:00:00Z');
  loans.returnLoan({ loanId: returnedLate.id });

  // Borrow one on-time open loan on 2026-11-29.
  loans.borrow({ readerId: r2, bookId: b2 });

  const dashboard = statisticsService(db, { clock: () => instant }).dashboard();
  assert.equal(dashboard.overview.active_books, 2);
  assert.equal(dashboard.overview.archived_books, 1);
  assert.equal(dashboard.overview.total_copies, 6);
  assert.equal(dashboard.overview.available_copies, 4);
  assert.equal(dashboard.overview.borrowed_copies, 2);
  assert.equal(dashboard.overview.active_readers, 2);
  assert.equal(dashboard.overview.total_loans, 3);
  assert.equal(dashboard.overview.open_loans, 2);
  assert.equal(dashboard.overview.returned_loans, 1);
  assert.equal(dashboard.overview.overdue_loans, 1);
  assert.equal(dashboard.overview.returned_late_loans, 1);
  assert.equal(dashboard.overview.recorded_fine_total, 10000);
  assert.equal(dashboard.overview.estimated_overdue_fine_total, 10000);
  assert.equal(dashboard.topBooks[0].code, 'ST01');
  assert.equal(dashboard.topBooks[0].loan_count, 2);
  assert.equal(dashboard.overdueLoans.length, 1);
  assert.equal(dashboard.overdueLoans[0].days_late, 5);
  assert.equal(dashboard.overdueLoans[0].estimated_fine, 10000);

  const http = request(createApp(db, { auth: false, clock: () => instant }));
  const html = (await http.get('/statistics').expect(200)).text;
  assert.match(html, /Thống kê/);
  assert.match(html, /Tiền phạt đã ghi nhận/);
  assert.doesNotMatch(html, /Tiền phạt đã thu/);
  assert.match(html, /10\.000 ₫/);
  assert.match(html, /<svg class="stats-chart"/);
  assert.doesNotMatch(html, /\sstyle="/);
});
