import assert from 'node:assert/strict';
import test from 'node:test';
import { formFields } from '../fixtures/form-fields.js';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { policyService } from '../../src/services/policyService.js';
import { readerService } from '../../src/services/readerService.js';
import { reservationService } from '../../src/services/reservationService.js';
import { stockAuditReport } from '../../src/services/stockAudit.js';
import { fixture, validBook } from '../fixtures/database.js';

function setup(t) {
  const { db, create } = fixture(t);
  let instant = new Date('2026-12-07T08:00:00.000Z');
  const clock = () => instant;
  const readers = readerService(db, { clock });
  const holds = reservationService(db, { clock });
  const http = request(createApp(db, { auth: false, clock }));
  const book = db.prepare(
    'SELECT total_quantity, available_quantity, is_active FROM books WHERE id=?',
  );
  const copy = db.prepare(
    'SELECT id, code, is_active FROM book_copies WHERE book_id=? ORDER BY id',
  );
  return {
    db,
    clock,
    create,
    holds,
    http,
    setClock: (value) => {
      instant = new Date(value);
    },
    addReader: (code) => readers.create({ code, full_name: code, email: '', phone: '' }),
    book: (id) => book.get(id),
    copies: (id) => copy.all(id),
  };
}

const form = (http, route, body) => http.post(route).type('form').send(body);
async function checkout(http, route, body, status) {
  const page = await http.get(route === '/loans' ? '/loans/new' : route).expect(200);
  const fields = formFields(page.text, 'checkoutPreview');
  if (Object.hasOwn(body, 'readerId')) Object.assign(fields, formFields(page.text, 'operationId'));
  return form(http, route, { ...body, ...fields }).expect(status);
}
async function updateBook(http, id, body, status) {
  const path = `/books/${id}`;
  const page = await http.get(path + '/edit').expect(200);
  return form(http, path, { ...body, ...formFields(page.text, 'bookVersion') }).expect(status);
}
const reserveStatus = (db, id) =>
  db.prepare('SELECT status, loan_id FROM reservations WHERE id=?').get(id);

test('GL-01: a hold protects the last copy from all direct checkout paths', async (t) => {
  const { db, create, addReader, holds, http, book, copies } = setup(t);
  const readerId = addReader('OWNER');
  const other = addReader('OTHER');
  const bookId = create({ total_quantity: '1' });
  const [{ code }] = copies(bookId);
  const hold = holds.reserve({ readerId, bookId });

  const blocked = await checkout(http, '/loans', { readerId: other, bookId }, 409);
  assert.match(blocked.text, /đặt giữ/);
  await checkout(http, '/loans', { readerCode: 'OTHER', copyCode: code }, 409);
  await checkout(http, '/loans/batch', { readerCode: 'OTHER', copyCodes: code }, 409);
  assert.equal(book(bookId).available_quantity, 1);
  assert.deepEqual(reserveStatus(db, hold.id), { status: 'PENDING', loan_id: null });

  const path = '/reservations/' + hold.id + '/confirm';
  await form(http, path, { confirm: 'yes', copyCode: code }).expect(303);
  await form(http, path, { confirm: 'yes', copyCode: code }).expect(409);
  const loan = db.prepare('SELECT id, reader_id FROM loans').get();
  assert.equal(db.prepare('SELECT count(*) FROM loans').pluck().get(), 1);
  assert.equal(loan.reader_id, readerId);
  assert.equal(book(bookId).available_quantity, 0);
  assert.deepEqual(reserveStatus(db, hold.id), { status: 'CONFIRMED', loan_id: loan.id });
});

test('GL-01: batch checkout counts each selected copy per title and rolls back the whole request', async (t) => {
  const { db, create, addReader, holds, http, book, copies } = setup(t);
  const owner = addReader('OWNER');
  addReader('OTHER');
  const heldBook = create({ total_quantity: '2' });
  const otherBook = create({ code: 'BK002', total_quantity: '1' });
  const [first, second] = copies(heldBook);
  const [third] = copies(otherBook);
  const hold = holds.reserve({ readerId: owner, bookId: heldBook });

  const borrow = (items, status) =>
    checkout(
      http,
      '/loans/batch',
      {
        readerCode: 'OTHER',
        copyCodes: items.map((item) => item.code).join('\n'),
      },
      status,
    );
  await borrow([third, first, second], 409);
  for (const table of ['loans', 'loan_slips', 'loan_events'])
    assert.equal(
      db
        .prepare('SELECT count(*) FROM ' + table)
        .pluck()
        .get(),
      0,
    );
  assert.equal(book(heldBook).available_quantity, 2);
  assert.equal(book(otherBook).available_quantity, 1);

  await borrow([first, third], 303);
  await form(http, '/reservations/' + hold.id + '/confirm', { confirm: 'yes' }).expect(303);
  assert.equal(book(heldBook).available_quantity, 0);
});

test('GL-02: a hold counts toward the limit and can be converted after an administrator lowers it', async (t) => {
  const { db, clock, create, addReader, holds, http, copies } = setup(t);
  const policies = policyService(db, { clock });
  const readerId = addReader('OWNER');
  const bookId = create();
  const heldBook = create({ code: 'BK002' });
  const otherBook = create({ code: 'BK003' });
  const [other] = copies(otherBook);
  policies.update({ max_open_loans: 2 });
  await checkout(http, '/loans', { readerId, bookId }, 303);
  const hold = holds.reserve({ readerId, bookId: heldBook });

  await checkout(http, '/loans', { readerId, bookId: otherBook }, 409);
  await checkout(http, '/loans', { readerCode: 'OWNER', copyCode: other.code }, 409);
  await checkout(http, '/loans/batch', { readerCode: 'OWNER', copyCodes: other.code }, 409);
  policies.update({ max_open_loans: 1 });
  await form(http, '/reservations/' + hold.id + '/confirm', { confirm: 'yes' }).expect(303);
  await checkout(http, '/loans', { readerId, bookId: otherBook }, 409);
  assert.equal(db.prepare('SELECT count(*) FROM loans WHERE returned_on IS NULL').pluck().get(), 2);
  assert.equal(reserveStatus(db, hold.id).status, 'CONFIRMED');
});

test('GL-01/03: cancellation, rejection and exact expiry release holds without increasing stock', async (t) => {
  const { db, create, addReader, holds, http, book, setClock } = setup(t);
  const owner = addReader('OWNER');
  const borrower = addReader('OTHER');
  for (const [index, release] of ['cancel', 'reject', 'expire'].entries()) {
    const bookId = create({ code: 'RELEASE' + index, total_quantity: '1' });
    const hold = holds.reserve({ readerId: owner, bookId });
    if (release === 'cancel') holds.cancelByReader({ reservationId: hold.id, readerId: owner });
    if (release === 'reject') holds.reject({ reservationId: hold.id });
    if (release === 'expire') setClock(hold.expires_at);
    assert.equal(book(bookId).available_quantity, 1);
    // Direct checkout must ignore an expired PENDING row even before the reservation page is opened.
    await checkout(http, '/loans', { readerId: borrower, bookId }, 303);
    assert.equal(book(bookId).available_quantity, 0);
    if (release === 'expire') assert.equal(holds.get(hold.id).status, 'EXPIRED');
    assert.equal(reserveStatus(db, hold.id).loan_id, null);
  }
});

test('GL-03: stock may be reduced only as far as existing holds allow and archives cannot strand them', async (t) => {
  const { db, create, addReader, holds, http, book, copies, setClock } = setup(t);
  const owner = addReader('OWNER');
  const bookId = create({ total_quantity: '3' });
  const hold = holds.reserve({ readerId: owner, bookId });

  await updateBook(http, bookId, validBook({ total_quantity: '2' }), 303);
  const [removed] = copies(bookId).filter((copy) => copy.is_active);
  await form(http, '/books/' + bookId + '/copies/' + removed.id + '/archive', {
    confirm: 'yes',
  }).expect(303);
  const [remaining] = copies(bookId).filter((copy) => copy.is_active);
  const bookArchive = '/books/' + bookId + '/archive';
  const copyArchive = '/books/' + bookId + '/copies/' + remaining.id + '/archive';
  const readerArchive = '/readers/' + owner + '/archive';

  await updateBook(http, bookId, validBook({ total_quantity: '0' }), 409);
  for (const path of [bookArchive, copyArchive, readerArchive]) {
    await form(http, path, { confirm: 'yes' })
      .expect(409)
      .expect(/đặt giữ/);
  }
  assert.deepEqual(book(bookId), { total_quantity: 1, available_quantity: 1, is_active: 1 });
  assert.equal(db.prepare('SELECT is_active FROM readers WHERE id=?').pluck().get(owner), 1);
  assert.equal(reserveStatus(db, hold.id).status, 'PENDING');

  setClock(hold.expires_at);
  for (const path of [copyArchive, bookArchive, readerArchive]) {
    await form(http, path, { confirm: 'yes' }).expect(303);
  }
});

test('GL-01/02: a failed reservation confirmation rolls back the loan, stock, slip and event', (t) => {
  const { db, create, addReader, holds, book } = setup(t);
  const readerId = addReader('OWNER');
  const bookId = create({ total_quantity: '1' });
  const hold = holds.reserve({ readerId, bookId });
  db.exec(
    "CREATE TRIGGER fail_confirmation BEFORE UPDATE OF status ON reservations WHEN NEW.status='CONFIRMED' BEGIN SELECT RAISE(ABORT, 'confirmation failed'); END",
  );
  assert.throws(() => holds.confirm({ reservationId: hold.id }), /confirmation failed/);
  assert.equal(book(bookId).available_quantity, 1);
  assert.deepEqual(reserveStatus(db, hold.id), { status: 'PENDING', loan_id: null });
  for (const table of ['loans', 'loan_slips', 'loan_events'])
    assert.equal(
      db
        .prepare('SELECT count(*) FROM ' + table)
        .pluck()
        .get(),
      0,
    );
});

test('GL-03: audit reports existing oversubscribed and inactive holds without rewriting them', (t) => {
  const { db, create, addReader, holds, clock, setClock } = setup(t);
  const owner = addReader('OWNER');
  const other = addReader('OTHER');
  const bookId = create({ total_quantity: '1' });
  const hold = holds.reserve({ readerId: owner, bookId });
  db.prepare(
    "INSERT INTO reservations (reader_id, book_id, status, requested_at, expires_at, created_at, updated_at) VALUES (?, ?, 'PENDING', ?, ?, ?, ?)",
  ).run(other, bookId, hold.requested_at, hold.expires_at, hold.created_at, hold.updated_at);
  db.prepare('UPDATE readers SET is_active=0 WHERE id=?').run(owner);

  const report = stockAuditReport(db, { clock });
  assert.equal(report.ok, true);
  assert.deepEqual(report.warnings.map((issue) => issue.kind).sort(), [
    'inactive_reservation',
    'reservation_stock_shortage',
  ]);
  setClock(hold.expires_at);
  assert.deepEqual(stockAuditReport(db, { clock }).warnings, []);
  assert.equal(reserveStatus(db, hold.id).status, 'PENDING');
});
