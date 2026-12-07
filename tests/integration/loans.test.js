import test from 'node:test';
import { formFields } from '../fixtures/form-fields.js';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Worker } from 'node:worker_threads';
import { spawnSync } from 'node:child_process';
import request from 'supertest';
import { openDatabase } from '../../src/db/connection.js';
import { migrate } from '../../src/db/migrate.js';
import { bookService } from '../../src/services/bookService.js';
import { auditStock } from '../../src/services/stockAudit.js';
import { reservationService } from '../../src/services/reservationService.js';
import { createApp } from '../../src/app.js';

const clock = () => new Date('2026-10-30T17:05:00Z');

function fixture(t, quantity = 3) {
  const directory = mkdtempSync(path.join(tmpdir(), 'goodlib-loans-'));
  const filename = path.join(directory, 'loans.db');
  const db = openDatabase(filename);
  t.after(() => {
    if (db.open) db.close();
    rmSync(directory, { recursive: true, force: true });
  });
  migrate(db);
  const bookId = bookService(db).create({
    code: 'LOAN001',
    title: 'Sách thử nghiệm',
    author: '',
    category: '',
    published_year: null,
    total_quantity: quantity,
  });
  const addReader = (code) =>
    Number(
      db
        .prepare(
          'INSERT INTO readers(code, full_name, name_search, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
        )
        .run(code, code, code.toLowerCase(), clock().toISOString(), clock().toISOString())
        .lastInsertRowid,
    );
  return { db, filename, bookId, readerId: addReader('READER1'), addReader };
}

const stock = (db) => db.prepare('SELECT available_quantity FROM books').pluck().get();
const events = (db) => db.prepare('SELECT event_type FROM loan_events ORDER BY id').pluck().all();
const loadService = async () => (await import('../../src/services/loanService.js')).loanService;

test('US-01: the fourteen-day term crosses month, year and leap-day boundaries', async () => {
  const { addCalendarDays, libraryDate } = await import('../../src/utils/date.js');
  assert.equal(addCalendarDays('2026-10-31', 14), '2026-11-14');
  assert.equal(addCalendarDays('2026-12-25', 14), '2027-01-08');
  assert.equal(addCalendarDays('2024-02-15', 14), '2024-02-29');
  assert.equal(libraryDate(clock()), '2026-10-31');
});

test('LN-01/07/08: borrow and return persist stock and one event each across reopen', async (t) => {
  const { db, filename, readerId, bookId } = fixture(t);
  const loanService = await loadService();
  const service = loanService(db, { clock });
  const { id, availableQuantity } = service.borrow({ readerId, bookId });
  assert.equal(availableQuantity, 2);
  assert.equal(service.get(id).due_on, '2026-11-14');
  db.close();
  const reopened = openDatabase(filename);
  try {
    const circulation = loanService(reopened, { clock });
    assert.equal(circulation.get(id).borrowed_on, '2026-10-31');
    circulation.returnLoan({ loanId: id });
    assert.throws(() => circulation.returnLoan({ loanId: id }), { status: 409 });
    assert.equal(circulation.get(id).returned_on, '2026-10-31');
    assert.equal(stock(reopened), 3);
    assert.deepEqual(events(reopened), ['BORROW', 'RETURN']);
    assert.deepEqual(auditStock(reopened), []);
  } finally {
    reopened.close();
  }
});

test('US-01: the fifth open loan succeeds and the sixth leaves stock intact', async (t) => {
  const { db, readerId, bookId } = fixture(t, 10);
  const service = (await loadService())(db, { clock });
  for (let i = 0; i < 5; i++) service.borrow({ readerId, bookId });
  assert.throws(() => service.borrow({ readerId, bookId }), { status: 409 });
  assert.equal(stock(db), 5);
  assert.equal(events(db).length, 5);
});

test('US-01: a later checkout is rejected for an overdue borrower but allowed on the due day', async (t) => {
  const { db, readerId, bookId } = fixture(t);
  const loanService = await loadService();
  loanService(db, { clock }).borrow({ readerId, bookId });
  loanService(db, { clock: () => new Date('2026-11-14T05:00:00Z') }).borrow({ readerId, bookId });
  const tomorrow = loanService(db, { clock: () => new Date('2026-11-15T05:00:00Z') });
  assert.throws(() => tomorrow.borrow({ readerId, bookId }), { status: 409, message: /quá hạn/ });
  assert.equal(stock(db), 1);
});

test('US-01/06: scanning selects the exact copy and return releases that same copy', async (t) => {
  const { db, bookId } = fixture(t);
  const service = (await loadService())(db, { clock });
  const copies = db
    .prepare('SELECT code FROM book_copies WHERE book_id=? ORDER BY id')
    .pluck()
    .all(bookId);
  const { id } = service.borrow({ readerCode: ' reader1 ', copyCode: copies[1].toLowerCase() });
  assert.equal(service.get(id).copy_code, copies[1]);
  assert.equal(service.openByCopyCode(copies[1]).id, id);
  assert.throws(() => service.openByCopyCode(copies[0]), { status: 404 });
  assert.throws(() => service.borrow({ readerCode: 'READER1', copyCode: copies[1] }), {
    status: 409,
  });
  service.returnLoan({ loanId: id });
  assert.throws(() => service.openByCopyCode(copies[1]), { status: 404 });
  assert.equal(stock(db), 3);
});

test('US-07: renewal on the due day changes the due date once and records the actor and both dates', async (t) => {
  const { db, readerId, bookId } = fixture(t);
  const start = clock();
  let instant = start;
  const service = (await loadService())(db, { clock: () => instant });
  const { id } = service.borrow({ readerId, bookId });
  const uid = db
    .prepare(
      `INSERT INTO users (username, password_hash, role, created_at, updated_at)
    VALUES ('staff-test', 'unused-fixture-hash', 'ADMIN', ?, ?) RETURNING id`,
    )
    .pluck()
    .get(start.toISOString(), start.toISOString());
  instant = new Date('2026-11-14T05:00:00Z');
  assert.equal(service.renewal(id).newDue, '2026-11-28');
  assert.equal(service.renewLoan({ loanId: id, actorUserId: uid }).dueOn, '2026-11-28');
  assert.throws(() => service.renewLoan({ loanId: id, actorUserId: uid }), { status: 409 });
  const { loan, events: activity } = service.events(id);
  assert.equal(loan.renew_count, 1);
  assert.equal(loan.due_on, '2026-11-28');
  assert.deepEqual(
    activity.map((row) => row.event_type),
    ['BORROW', 'RENEW'],
  );
  const renewal = activity[1];
  assert.equal(renewal.actor_username, 'staff-test');
  assert.equal(renewal.occurred_at, instant.toISOString());
  assert.equal(renewal.previous_due_on, '2026-11-14');
  assert.equal(renewal.new_due_on, '2026-11-28');
  assert.equal(stock(db), 2);
  assert.deepEqual(auditStock(db), []);
});

test('US-07: overdue and returned loans cannot renew, and failed renewal events roll back', async (t) => {
  const { db, readerId, bookId } = fixture(t);
  let instant = clock();
  const service = (await loadService())(db, { clock: () => instant });
  const { id } = service.borrow({ readerId, bookId });
  const returned = service.borrow({ readerId, bookId });
  service.returnLoan({ loanId: returned.id });
  assert.throws(() => service.renewLoan({ loanId: returned.id }), {
    status: 409,
    message: /đã.*trả/,
  });
  db.exec(`CREATE TRIGGER fail_renewal BEFORE INSERT ON loan_events
    WHEN NEW.event_type='RENEW' BEGIN SELECT RAISE(ABORT, 'renewal failure'); END`);
  assert.throws(() => service.renewLoan({ loanId: id }), /renewal failure/);
  assert.equal(service.get(id).renew_count, 0);
  assert.equal(service.get(id).due_on, '2026-11-14');
  instant = new Date('2026-11-15T05:00:00Z');
  assert.throws(() => service.renewLoan({ loanId: id }), { status: 409, message: /quá hạn/ });
  assert.deepEqual(events(db), ['BORROW', 'BORROW', 'RETURN']);
  assert.equal(stock(db), 2);
});

test('LN-04: unavailable or archived records cannot create loans', async (t) => {
  const { db, readerId, bookId } = fixture(t, 0);
  const service = (await loadService())(db, { clock });
  assert.throws(() => service.borrow({ readerId, bookId }), { status: 409 });
  db.exec('UPDATE books SET total_quantity=1, available_quantity=1, is_active=0');
  assert.throws(() => service.borrow({ readerId, bookId }), { status: 409 });
  db.exec('UPDATE books SET is_active=1; UPDATE readers SET is_active=0');
  assert.throws(() => service.borrow({ readerId, bookId }), { status: 409 });
  assert.equal(stock(db), 1);
  assert.deepEqual(events(db), []);
});

test('LN-06: a failed event insert rolls back borrow and return', async (t) => {
  const { db, readerId, bookId } = fixture(t);
  const service = (await loadService())(db, { clock });
  db.exec(`CREATE TRIGGER fail_borrow BEFORE INSERT ON loan_events
    WHEN NEW.event_type='BORROW' BEGIN SELECT RAISE(ABORT, 'event failure'); END`);
  assert.throws(() => service.borrow({ readerId, bookId }), /event failure/);
  assert.equal(stock(db), 3);
  assert.equal(service.list().pagination.total, 0);
  db.exec('DROP TRIGGER fail_borrow');
  const { id } = service.borrow({ readerId, bookId });
  db.exec(`CREATE TRIGGER fail_return BEFORE INSERT ON loan_events
    WHEN NEW.event_type='RETURN' BEGIN SELECT RAISE(ABORT, 'event failure'); END`);
  assert.throws(() => service.returnLoan({ loanId: id }), /event failure/);
  assert.equal(stock(db), 2);
  assert.equal(service.get(id).returned_on, null);
  assert.deepEqual(events(db), ['BORROW']);
});

async function race(filename, operations) {
  const barrier = new SharedArrayBuffer(4);
  const signal = new Int32Array(barrier);
  const workerSource = `
    import { parentPort, workerData } from 'node:worker_threads';
    import { openDatabase } from ${JSON.stringify(new URL('../../src/db/connection.js', import.meta.url).href)};
    import { loanService } from ${JSON.stringify(new URL('../../src/services/loanService.js', import.meta.url).href)};
    const { filename, operation, fields, barrier } = workerData;
    const db = openDatabase(filename);
    try {
      const service = loanService(db, { clock: () => new Date('2026-10-30T17:05:00Z') });
      parentPort.postMessage('ready');
      if (Atomics.wait(new Int32Array(barrier), 0, 0, 10000) === 'timed-out')
        throw new Error('Race barrier timed out');
      service[operation](fields);
      parentPort.postMessage(200);
    } catch (error) {
      parentPort.postMessage(error.status ?? error.message);
    } finally {
      db.close();
    }
  `;
  let ready = 0;
  return Promise.all(
    operations.map(
      ([operation, fields]) =>
        new Promise((resolve, reject) => {
          const worker = new Worker(workerSource, {
            eval: true,
            workerData: { filename, operation, fields, barrier },
          });
          let result;
          worker.on('message', (message) => {
            if (message === 'ready') {
              if (++ready === operations.length) {
                Atomics.store(signal, 0, 1);
                Atomics.notify(signal, 0, operations.length);
              }
            } else result = message;
          });
          worker.on('error', reject);
          worker.on('exit', (code) => {
            if (code || result === undefined) reject(new Error(`Worker exited with ${code}`));
            else resolve(result);
          });
        }),
    ),
  );
}

test('LN-05/08: independent SQLite connections cannot borrow the last copy or return it twice', async (t) => {
  const { db, filename, readerId, bookId, addReader } = fixture(t, 1);
  const second = addReader('READER2');
  assert.deepEqual(
    (
      await race(filename, [
        ['borrow', { readerId, bookId }],
        ['borrow', { readerId: second, bookId }],
      ])
    ).sort(),
    [200, 409],
  );
  assert.equal(stock(db), 0);
  const loanId = db.prepare('SELECT id FROM loans').pluck().get();
  assert.deepEqual(
    (
      await race(filename, [
        ['returnLoan', { loanId }],
        ['returnLoan', { loanId }],
      ])
    ).sort(),
    [200, 409],
  );
  assert.equal(stock(db), 1);
  assert.deepEqual(events(db), ['BORROW', 'RETURN']);
});

test('GL-01: competing connection cannot take the reserved last copy during confirmation', async (t) => {
  const { db, filename, readerId, bookId, addReader } = fixture(t, 1);
  const hold = reservationService(db, { clock }).reserve({ readerId, bookId });
  const other = addReader('READER2');
  const outcomes = await race(filename, [
    ['borrow', { readerId: other, bookId }],
    ['confirmReservation', { reservationId: hold.id }],
  ]);
  assert.deepEqual(outcomes, [409, 200]);
  assert.equal(stock(db), 0);
  assert.equal(db.prepare('SELECT reader_id FROM loans').pluck().get(), readerId);
  assert.deepEqual(events(db), ['BORROW']);
});

test('OV-01: overdue excludes loans due today and completed loans', async (t) => {
  const { db, readerId, bookId } = fixture(t);
  const loanService = await loadService();
  const before = loanService(db, { clock: () => new Date('2026-11-14T07:00:00Z') });
  const today = loanService(db, { clock: () => new Date('2026-11-15T07:00:00Z') });
  const overdue = before.borrow({ readerId, bookId });
  const returned = before.borrow({ readerId, bookId });
  today.borrow({ readerId, bookId });
  before.returnLoan({ loanId: returned.id });
  const service = loanService(db, { clock: () => new Date('2026-11-28T17:00:00Z') });
  assert.deepEqual(
    service.list({ overdue: true }).loans.map((row) => row.id),
    [overdue.id],
  );
  assert.equal(service.list({ overdue: true }).loans[0].days_late, 1);
});

test('loan page count and rows share a snapshot when another connection returns a book', async (t) => {
  const { db, filename, readerId, bookId } = fixture(t);
  const loanService = await loadService();
  const writer = openDatabase(filename);
  try {
    const other = loanService(writer, { clock });
    const { id } = other.borrow({ readerId, bookId });
    const prepare = db.prepare.bind(db);
    t.mock.method(db, 'prepare', (sql) => {
      const statement = prepare(sql);
      if (!sql.startsWith('SELECT count(*) FROM loans l')) return statement;
      return {
        pluck: () => ({
          get(params) {
            const count = statement.pluck().get(params);
            // Commit on the other SQLite connection between the count and the page read.
            other.returnLoan({ loanId: id });
            return count;
          },
        }),
      };
    });
    const page = loanService(db, { clock }).list({ status: 'open' });
    assert.equal(page.pagination.total, 1);
    assert.deepEqual(
      page.loans.map((row) => row.id),
      [id],
    );
    assert.equal(other.get(id).returned_on, '2026-10-31');
  } finally {
    writer.close();
  }
});

test('AUD-01: audit detects an inactive reader with open loans and an inconsistent event history', async (t) => {
  const { db, readerId, bookId } = fixture(t);
  const service = (await loadService())(db, { clock });
  const { id } = service.borrow({ readerId, bookId });
  db.prepare('UPDATE readers SET is_active=0 WHERE id=?').run(readerId);
  db.prepare('DELETE FROM loan_events WHERE loan_id=?').run(id);
  assert.deepEqual(
    auditStock(db)
      .map(({ kind }) => kind)
      .sort(),
    ['inactive_open_loan', 'loan_event_mismatch'],
  );
  assert.equal(service.get(id).returned_on, null);
  assert.equal(stock(db), 2);
});

test('US-03: audit reports catalog stock that diverges from its physical copies', (t) => {
  const { db, bookId } = fixture(t);
  const copy = db.prepare('SELECT id FROM book_copies WHERE book_id=? LIMIT 1').pluck().get(bookId);
  db.prepare('UPDATE book_copies SET is_active=0 WHERE id=?').run(copy);
  assert.deepEqual(
    auditStock(db).map(({ kind }) => kind),
    ['book_copy_count'],
  );
  assert.equal(stock(db), 3);
});

test('US-07: confirmation reports the actual new date when the renewed loan was on another page', async (t) => {
  const { db, readerId, bookId, addReader } = fixture(t, 12);
  const service = (await loadService())(db, { clock });
  const secondReader = addReader('READER2');
  const thirdReader = addReader('READER3');
  const { id } = service.borrow({ readerId, bookId });
  for (const patron of [readerId, secondReader, thirdReader]) {
    for (let i = 0; i < 4 && stock(db) > 0; i++) service.borrow({ readerId: patron, bookId });
  }
  const http = request(createApp(db, { auth: false, clock }));
  const before = service.list();
  assert.ok(!before.loans.some((loan) => loan.id === id));
  const posted = await http
    .post(`/loans/${id}/renew`)
    .type('form')
    .send({
      confirm: 'yes',
      ...formFields((await http.get(`/loans/${id}/renew`).expect(200)).text, 'renewalPreview'),
    })
    .expect(303);
  const page = await http.get(posted.headers.location).expect(200);
  assert.match(page.text, /Hạn trả mới: 2026-11-28/);
});

test('AUD-01: grandfathered open loans above the new limit generate a warning, not a data error', async (t) => {
  const { db, filename, readerId, bookId, addReader } = fixture(t, 6);
  const service = (await loadService())(db, { clock });
  for (let i = 0; i < 5; i++) service.borrow({ readerId, bookId });
  const { id } = service.borrow({ readerId: addReader('READER2'), bookId });
  db.transaction(() => {
    db.prepare(
      'UPDATE loan_slips SET reader_id=? WHERE id=(SELECT loan_slip_id FROM loans WHERE id=?)',
    ).run(readerId, id);
    db.prepare('UPDATE loans SET reader_id=? WHERE id=?').run(readerId, id);
  })();
  const run = spawnSync(process.execPath, ['scripts/audit-stock.js'], {
    env: { ...process.env, DB_PATH: filename },
    encoding: 'utf8',
  });
  assert.equal(run.status, 0, run.stdout + run.stderr);
  const report = JSON.parse(run.stdout);
  assert.equal(report.ok, true);
  assert.deepEqual(report.errors, []);
  assert.deepEqual(
    report.warnings.map((row) => row.kind),
    ['reader_open_limit'],
  );
});
