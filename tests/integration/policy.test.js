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
import { stockAuditReport } from '../../src/services/stockAudit.js';

const clock = () => new Date('2026-12-09T05:00:00Z');

function fixture(t) {
  const folder = mkdtempSync(path.join(tmpdir(), 'goodlib-policy-'));
  const filename = path.join(folder, 'policy.db');
  const db = openDatabase(filename);
  migrate(db);
  t.after(() => {
    if (db.open) db.close();
    rmSync(folder, { recursive: true, force: true });
  });
  return {
    db,
    app: createApp(db, { sessionSecret: randomBytes(32).toString('hex'), clock }),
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

test('S4-07: only ADMIN can view and update circulation policies', async (t) => {
  const { db, app } = fixture(t);
  await provisionUser(db, {
    username: 'admin1',
    password: 'Goodlib-policy-password-1!',
    role: 'ADMIN',
  });
  await provisionUser(db, {
    username: 'librarian1',
    password: 'Goodlib-policy-password-1!',
    role: 'LIBRARIAN',
  });
  db.prepare(
    `INSERT INTO readers (code, full_name, name_search, created_at, updated_at)
     VALUES ('R1', 'Bạn đọc A', 'bạn đọc a', ?, ?)`,
  ).run(clock().toISOString(), clock().toISOString());
  await provisionUser(db, {
    username: 'reader1',
    password: 'Goodlib-policy-password-1!',
    role: 'READER',
    readerCode: 'R1',
  });

  await request(app).get('/settings').expect(302).expect('Location', '/login');
  await request(app).post('/settings').type('form').send({}).expect(403);

  const librarian = await loginAgent(app, 'librarian1', 'Goodlib-policy-password-1!');
  const booksPage = await librarian.get('/books').expect(200);
  assert.doesNotMatch(booksPage.text, /href="\/settings"/);
  await librarian.get('/settings').expect(403);
  await librarian
    .post('/settings')
    .type('form')
    .send({
      max_open_loans: '3',
      loan_days: '7',
      max_renewals: '1',
      renewal_days: '7',
      fine_per_day: '2000',
      max_fine_per_loan: '100000',
      reservation_hold_hours: '24',
      _csrf: csrfFrom(booksPage.text),
    })
    .expect(403);

  const reader = await loginAgent(app, 'reader1', 'Goodlib-policy-password-1!');
  await reader.get('/settings').expect(403);

  const admin = await loginAgent(app, 'admin1', 'Goodlib-policy-password-1!');
  const settingsPage = await admin.get('/settings').expect(200);
  assert.match(settingsPage.text, /href="\/settings"/);

  const updated = await admin
    .post('/settings')
    .type('form')
    .send({
      max_open_loans: '8',
      loan_days: '21',
      max_renewals: '2',
      renewal_days: '10',
      fine_per_day: '5000',
      max_fine_per_loan: '150000',
      reservation_hold_hours: '48',
      _csrf: csrfFrom(settingsPage.text),
    })
    .expect(303);
  assert.equal(updated.headers.location, '/settings?notice=saved');

  const reloaded = await admin.get(updated.headers.location).expect(200);
  assert.match(reloaded.text, /Đã lưu cấu hình quy định mượn trả/);
  assert.match(reloaded.text, /admin1/);

  const persisted = policyService(db).get();
  assert.equal(persisted.max_open_loans, 8);
  assert.equal(persisted.loan_days, 21);
  assert.equal(persisted.max_renewals, 2);
  assert.equal(persisted.renewal_days, 10);
  assert.equal(persisted.fine_per_day, 5000);
  assert.equal(persisted.max_fine_per_loan, 150000);
  assert.equal(persisted.reservation_hold_hours, 48);
});

test('S4-07: policy validation rejects invalid numbers, extra fields and cap smaller than daily fine', async (t) => {
  const { db, app } = fixture(t);
  await provisionUser(db, {
    username: 'admin1',
    password: 'Goodlib-policy-password-1!',
    role: 'ADMIN',
  });
  const admin = await loginAgent(app, 'admin1', 'Goodlib-policy-password-1!');
  const page = await admin.get('/settings').expect(200);
  const csrf = csrfFrom(page.text);

  const invalidCases = [
    {
      max_open_loans: '0',
      loan_days: '14',
      max_renewals: '1',
      renewal_days: '14',
      fine_per_day: '2000',
      max_fine_per_loan: '200000',
      reservation_hold_hours: '24',
    },
    {
      max_open_loans: '5',
      loan_days: '14.5',
      max_renewals: '1',
      renewal_days: '14',
      fine_per_day: '2000',
      max_fine_per_loan: '200000',
      reservation_hold_hours: '24',
    },
    {
      max_open_loans: '5',
      loan_days: '14',
      max_renewals: '1',
      renewal_days: '14',
      fine_per_day: '5000',
      max_fine_per_loan: '3000',
      reservation_hold_hours: '24',
    },
    {
      max_open_loans: '5',
      loan_days: '14',
      max_renewals: '1',
      renewal_days: '14',
      fine_per_day: '2000',
      max_fine_per_loan: '200000',
      reservation_hold_hours: '24',
      unexpected: '1',
    },
    {
      max_open_loans: '5',
      loan_days: '14',
      max_renewals: '1',
      renewal_days: '14',
      fine_per_day: '2000',
      max_fine_per_loan: '200000',
      reservation_hold_hours: '0',
    },
  ];

  for (const payload of invalidCases) {
    await admin
      .post('/settings')
      .type('form')
      .send({ ...payload, _csrf: csrf })
      .expect(422);
  }

  const unchanged = policyService(db).get();
  assert.equal(unchanged.max_open_loans, 5);
  assert.equal(unchanged.loan_days, 14);
  assert.equal(unchanged.fine_per_day, 2000);
});

test('S4-07: updated policies apply dynamically to checkout, batch borrow, renewals and stock audit', (t) => {
  const { db } = fixture(t);
  const bookId = bookService(db).create({
    code: 'POL01',
    title: 'Sách kiểm thử quy định',
    author: 'GoodLib',
    category: 'Tin học',
    published_year: 2026,
    total_quantity: 5,
  });
  const stamp = clock().toISOString();
  const readerId = Number(
    db
      .prepare(
        'INSERT INTO readers (code, full_name, name_search, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
      )
      .run('R01', 'Độc giả 01', 'độc giả 01', stamp, stamp).lastInsertRowid,
  );
  const copyCodes = db
    .prepare('SELECT code FROM book_copies WHERE book_id = ? ORDER BY id')
    .pluck()
    .all(bookId);

  const policies = policyService(db, { clock });
  policies.update({
    max_open_loans: 2,
    loan_days: 7,
    max_renewals: 2,
    renewal_days: 5,
    fine_per_day: 3000,
    max_fine_per_loan: 30000,
    reservation_hold_hours: 24,
  });

  const loans = loanService(db, { clock });
  assert.throws(() => loans.borrowBatch({ readerCode: 'R01', copyCodes: copyCodes.slice(0, 3) }), {
    status: 422,
    message: /1 đến 2/,
  });

  const slip = loans.borrowBatch({ readerCode: 'R01', copyCodes: copyCodes.slice(0, 2) });
  const firstLoan = loans.get(slip.items[0].id);
  assert.equal(firstLoan.due_on, '2026-12-16');

  assert.throws(() => loans.borrow({ readerId, bookId }), { status: 409, message: /tối đa 2/ });

  const firstRenewal = loans.renewLoan({ loanId: firstLoan.id });
  assert.equal(firstRenewal.dueOn, '2026-12-21');
  const secondRenewal = loans.renewLoan({ loanId: firstLoan.id });
  assert.equal(secondRenewal.dueOn, '2026-12-26');
  assert.throws(() => loans.renewLoan({ loanId: firstLoan.id }), {
    status: 409,
    message: /2 lần/,
  });

  // Lower max_open_loans below current open loans => auditStock reports warning, not error.
  policies.update({
    max_open_loans: 1,
    loan_days: 7,
    max_renewals: 0,
    renewal_days: 5,
    fine_per_day: 3000,
    max_fine_per_loan: 30000,
    reservation_hold_hours: 24,
  });
  const secondLoanId = slip.items[1].id;
  assert.throws(() => loans.renewLoan({ loanId: secondLoanId }), {
    status: 409,
    message: /không cho phép gia hạn/,
  });

  const audit = stockAuditReport(db);
  assert.equal(audit.ok, true);
  assert.deepEqual(
    audit.warnings.map((item) => item.kind),
    ['reader_open_limit'],
  );
});
