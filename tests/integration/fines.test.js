import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { openDatabase } from '../../src/db/connection.js';
import { migrate } from '../../src/db/migrate.js';
import { bookService } from '../../src/services/bookService.js';
import { loanService } from '../../src/services/loanService.js';
import { policyService } from '../../src/services/policyService.js';
import { auditStock } from '../../src/services/stockAudit.js';
import { calculateOverdueFine, formatVnd } from '../../src/utils/fine.js';

function fixture(t) {
  const folder = mkdtempSync(path.join(tmpdir(), 'goodlib-fines-'));
  const filename = path.join(folder, 'fines.db');
  const db = openDatabase(filename);
  migrate(db);
  t.after(() => {
    if (db.open) db.close();
    rmSync(folder, { recursive: true, force: true });
  });
  const bookId = bookService(db).create({
    code: 'FINE01',
    title: 'Sách kiểm thử tiền phạt',
    author: 'GoodLib',
    category: 'Văn học',
    published_year: 2026,
    total_quantity: 4,
  });
  const stamp = '2026-11-01T00:00:00.000Z';
  const readerId = Number(
    db
      .prepare(
        'INSERT INTO readers (code, full_name, name_search, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
      )
      .run('R01', 'Độc giả Phạt', 'độc giả phạt', stamp, stamp).lastInsertRowid,
  );
  return { db, bookId, readerId };
}

test('S4-08: calculateOverdueFine handles on-time, capped, uncapped and zero-rate cases', () => {
  assert.deepEqual(
    calculateOverdueFine({
      dueOn: '2026-11-15',
      asOfDate: '2026-11-15',
      finePerDay: 2000,
      maxFinePerLoan: 200000,
    }),
    { overdueDays: 0, fineAmount: 0 },
  );
  assert.deepEqual(
    calculateOverdueFine({
      dueOn: '2026-11-15',
      asOfDate: '2026-11-14',
      finePerDay: 2000,
      maxFinePerLoan: 200000,
    }),
    { overdueDays: 0, fineAmount: 0 },
  );
  assert.deepEqual(
    calculateOverdueFine({
      dueOn: '2026-11-15',
      asOfDate: '2026-11-20',
      finePerDay: 2000,
      maxFinePerLoan: 200000,
    }),
    { overdueDays: 5, fineAmount: 10000 },
  );
  assert.deepEqual(
    calculateOverdueFine({
      dueOn: '2026-10-01',
      asOfDate: '2026-12-20',
      finePerDay: 5000,
      maxFinePerLoan: 100000,
    }),
    { overdueDays: 80, fineAmount: 100000 },
  );
  assert.deepEqual(
    calculateOverdueFine({
      dueOn: '2026-11-01',
      asOfDate: '2026-11-21',
      finePerDay: 2000,
      maxFinePerLoan: 0,
    }),
    { overdueDays: 20, fineAmount: 40000 },
  );
  assert.equal(formatVnd(10000), '10.000 ₫');
});

test('S4-08: returning overdue loan persists fine atomically, previews on confirmation and rejects double return', async (t) => {
  const { db, bookId, readerId } = fixture(t);
  let instant = new Date('2026-11-10T05:00:00Z');
  const loans = loanService(db, { clock: () => instant });
  const { id } = loans.borrow({ readerId, bookId });

  // Advance clock to 5 days after 2026-11-24 due date -> 2026-11-29.
  instant = new Date('2026-11-29T05:00:00Z');
  const http = request(createApp(db, { auth: false, clock: () => instant }));

  const confirmPage = await http.get(`/loans/${id}/return`).expect(200);
  assert.match(confirmPage.text, /Trả sách quá hạn 5 ngày/);
  assert.match(confirmPage.text, /10\.000 ₫/);

  const returned = await http
    .post(`/loans/${id}/return`)
    .type('form')
    .send({ confirm: 'yes' })
    .expect(303);
  assert.equal(returned.headers.location, `/loans?notice=returned&loan=${id}`);

  const listPage = await http.get(returned.headers.location).expect(200);
  assert.match(listPage.text, /Đã trả sách\. Trễ 5 ngày · Tiền phạt: 10\.000 ₫/);

  const saved = loans.get(id);
  assert.equal(saved.returned_on, '2026-11-29');
  assert.equal(saved.overdue_days, 5);
  assert.equal(saved.fine_amount, 10000);
  assert.equal(saved.fine_rate_applied, 2000);
  assert.deepEqual(auditStock(db), []);

  // Double return must fail with 409 and leave fine and stock intact.
  await http.post(`/loans/${id}/return`).type('form').send({ confirm: 'yes' }).expect(409);
  assert.equal(loans.get(id).fine_amount, 10000);
  assert.equal(
    db.prepare('SELECT available_quantity FROM books WHERE id = ?').pluck().get(bookId),
    4,
  );
});

test('S4-08: policy rate change preserves historical fines, updates open estimates and audit flags corrupted open fines', (t) => {
  const { db, bookId, readerId } = fixture(t);
  let instant = new Date('2026-11-10T05:00:00Z');
  const loans = loanService(db, { clock: () => instant });
  const settled = loans.borrow({ readerId, bookId });
  const open = loans.borrow({ readerId, bookId });

  instant = new Date('2026-11-29T05:00:00Z');
  loans.returnLoan({ loanId: settled.id });
  assert.equal(loans.get(settled.id).fine_amount, 10000);

  policyService(db, { clock: () => instant }).update({
    max_open_loans: 5,
    loan_days: 14,
    max_renewals: 1,
    renewal_days: 14,
    fine_per_day: 4000,
    max_fine_per_loan: 200000,
    reservation_hold_hours: 24,
  });

  // Historical loan keeps 10,000 VND, open loan estimates 5 * 4,000 = 20,000 VND.
  const listed = loans.list();
  const settledRow = listed.loans.find((item) => item.id === settled.id);
  const openRow = listed.loans.find((item) => item.id === open.id);
  assert.equal(settledRow.estimated_fine, 10000);
  assert.equal(openRow.estimated_fine, 20000);

  // Audit detects corrupted fine on open loan.
  db.prepare('UPDATE loans SET fine_amount = 5000 WHERE id = ?').run(open.id);
  assert.deepEqual(
    auditStock(db).map((issue) => issue.kind),
    ['open_loan_fine'],
  );
});
