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
    .send({ confirm: 'yes', finePreview: '5:10000' })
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
  await http
    .post(`/loans/${id}/return`)
    .type('form')
    .send({ confirm: 'yes', finePreview: '5:10000' })
    .expect(409);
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

function finePreviewFrom(page) {
  const value = page.text.match(/name="finePreview"\s+value="([0-9]+:[0-9]+)"/)?.[1];
  assert.ok(value, 'Expected return preview in form');
  return value;
}

const staleScenarios = [
  {
    name: 'daily rate changes',
    initial: '2026-12-07T08:00:00Z',
    expectedOld: '3:6000',
    expectedNew: '3:12000',
    change: ({ db, clock }) => policyService(db, { clock }).update({ fine_per_day: 4000 }),
    newAmount: 12000,
  },
  {
    name: 'midnight in Vietnam makes the loan overdue',
    initial: '2026-12-04T16:59:59Z',
    expectedOld: '0:0',
    expectedNew: '1:2000',
    change: ({ setClock }) => setClock('2026-12-04T17:00:00Z'),
    newAmount: 2000,
  },
];

for (const scenario of staleScenarios) {
  test('GL-16: will not record a return if the ' + scenario.name + ' after preview', async (t) => {
    const { db, bookId, readerId } = fixture(t);
    let instant = new Date('2026-11-20T08:00:00Z');
    const clock = () => instant;
    const loans = loanService(db, { clock });
    const { id } = loans.borrow({ readerId, bookId });
    instant = new Date(scenario.initial);
    const http = request(createApp(db, { auth: false, clock }));
    const url = '/loans/' + id + '/return';
    const post = (finePreview) => http.post(url).type('form').send({ confirm: 'yes', finePreview });
    const initialPreview = finePreviewFrom(await http.get(url).expect(200));
    assert.equal(initialPreview, scenario.expectedOld);
    await http.post(url).type('form').send({ confirm: 'yes' }).expect(422);

    scenario.change({
      db,
      clock,
      setClock: (value) => {
        instant = new Date(value);
      },
    });
    const refreshed = await post(initialPreview).expect(409);
    assert.match(refreshed.text, /Vui lòng kiểm tra lại và xác nhận trả sách/);
    assert.ok(refreshed.text.includes(formatVnd(scenario.newAmount)));
    assert.equal(finePreviewFrom(refreshed), scenario.expectedNew);
    assert.equal(loans.get(id).returned_on, null);
    assert.equal(loans.get(id).fine_amount, 0);
    assert.equal(
      db.prepare('SELECT available_quantity FROM books WHERE id=?').pluck().get(bookId),
      3,
    );
    assert.equal(
      db.prepare("SELECT count(*) FROM loan_events WHERE event_type='RETURN'").pluck().get(),
      0,
    );

    await post(finePreviewFrom(refreshed)).expect(303);
    assert.equal(loans.get(id).fine_amount, scenario.newAmount);
    assert.equal(
      db.prepare('SELECT available_quantity FROM books WHERE id=?').pluck().get(bookId),
      4,
    );
  });
}
