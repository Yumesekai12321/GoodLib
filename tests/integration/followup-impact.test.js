import assert from 'node:assert/strict';
import test from 'node:test';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { openDatabase } from '../../src/db/connection.js';
import { loanService } from '../../src/services/loanService.js';
import { policyService } from '../../src/services/policyService.js';
import { readerService } from '../../src/services/readerService.js';
import { reservationService } from '../../src/services/reservationService.js';
import { stockAuditReport } from '../../src/services/stockAudit.js';
import { fixture, validBook } from '../fixtures/database.js';
import { formFields } from '../fixtures/form-fields.js';

function setup(t) {
  const data = fixture(t);
  let instant = '2026-12-07T07:00:00Z';
  const clock = () => new Date(instant);
  const http = request(createApp(data.db, { auth: false, clock }));
  const readers = readerService(data.db, { clock });
  return {
    ...data,
    clock,
    http,
    setClock: (value) => {
      instant = value;
    },
    addReader: (code) => readers.create({ code, full_name: code, email: null, phone: null }),
    stock: (id) =>
      data.db.prepare('SELECT total_quantity, available_quantity FROM books WHERE id=?').get(id),
    copies: (id) =>
      data.db
        .prepare('SELECT code, is_active FROM book_copies WHERE book_id=? ORDER BY id')
        .all(id),
  };
}

const post = (http, path, body) => http.post(path).type('form').send(body);

async function fields(http, path, ...names) {
  return formFields((await http.get(path).expect(200)).text, ...names);
}

test('stale book edit keeps a new copy active and only saves after the revised stock is shown', async (t) => {
  const { db, http, create, stock, copies } = setup(t);
  const bookId = create({ total_quantity: '1' });
  const path = '/books/' + bookId;
  const draft = validBook({ title: 'Tên vừa nhập', total_quantity: '1' });
  const original = await fields(http, path + '/edit', 'bookVersion');
  await post(http, path + '/copies', { code: 'NEW-AFTER-EDIT' }).expect(303);

  await post(http, path, draft).expect(422);
  const conflict = await post(http, path, { ...draft, ...original }).expect(409);
  assert.match(conflict.text, /Thông tin hoặc số lượng đã thay đổi/);
  assert.match(conflict.text, /value="Tên vừa nhập"/);
  assert.match(conflict.text, /name="total_quantity"[^>]*value="2"/);
  assert.deepEqual(stock(bookId), { total_quantity: 2, available_quantity: 2 });

  const refreshed = formFields(conflict.text, 'bookVersion');
  assert.notEqual(refreshed.bookVersion, original.bookVersion);
  await post(http, path, { ...draft, ...refreshed, total_quantity: '2' }).expect(303);
  assert.equal(db.prepare('SELECT title FROM books WHERE id=?').pluck().get(bookId), draft.title);
  assert.ok(copies(bookId).every((copy) => copy.is_active === 1));
});

test('all three checkout forms require a fresh date after the administrator changes loan days', async (t) => {
  const { db, http, create, addReader, clock, stock, copies, setClock } = setup(t);
  const readerId = addReader('CHECKOUT');
  const bookId = create({ total_quantity: '3' });
  const [, { code: scanCode }, { code: batchCode }] = copies(bookId);
  const manualForm = await fields(http, '/loans/new', 'checkoutPreview', 'operationId');
  const scanForm = { checkoutPreview: manualForm.checkoutPreview };
  const batchForm = await fields(http, '/loans/batch', 'checkoutPreview');
  const paths = [
    ['/loans', { readerId, bookId }, manualForm, ['checkoutPreview', 'operationId']],
    ['/loans', { readerCode: 'CHECKOUT', copyCode: scanCode }, scanForm, ['checkoutPreview']],
    [
      '/loans/batch',
      { readerCode: 'CHECKOUT', copyCodes: batchCode },
      batchForm,
      ['checkoutPreview'],
    ],
  ];
  assert.equal(manualForm.checkoutPreview, '2026-12-07:2026-12-21');
  policyService(db, { clock }).update({ loan_days: 7 });
  const retries = [];
  for (const [path, body, oldFields, names] of paths) {
    const conflict = await post(http, path, { ...body, ...oldFields }).expect(409);
    assert.match(conflict.text, /Ngày mượn hoặc hạn trả dự kiến đã thay đổi/);
    const refreshed = formFields(conflict.text, ...names);
    assert.equal(refreshed.checkoutPreview, '2026-12-07:2026-12-14');
    if (oldFields.operationId) assert.equal(refreshed.operationId, oldFields.operationId);
    retries.push([path, { ...body, ...refreshed }]);
  }
  assert.equal(db.prepare('SELECT COUNT(*) FROM loan_slips').pluck().get(), 0);
  assert.equal(stock(bookId).available_quantity, 3);
  for (const [path, body] of retries) await post(http, path, body).expect(303);
  assert.deepEqual(db.prepare('SELECT DISTINCT due_on FROM loans').pluck().all(), ['2026-12-14']);

  // The date used for any later fine is now the date shown on the confirmed form.
  setClock('2026-12-15T07:00:00Z');
  const id = db.prepare('SELECT id FROM loans ORDER BY id LIMIT 1').pluck().get();
  assert.equal(loanService(db, { clock }).previewReturn(id).finePreview, '1:2000');
  assert.equal(db.prepare('SELECT SUM(fine_amount) FROM loans').pluck().get(), 0);
});

test('checkout rejects a preview from before midnight in Vietnam even if the due date stays the same', async (t) => {
  const { db, http, create, addReader, clock, setClock, stock } = setup(t);
  const bookId = create();
  const readerId = addReader('MIDNIGHT');
  setClock('2026-12-07T16:59:59Z');
  const original = await fields(http, '/loans/new', 'checkoutPreview', 'operationId');
  setClock('2026-12-07T17:00:00Z');
  policyService(db, { clock }).update({ loan_days: 13 });
  const conflict = await post(http, '/loans', { ...original, bookId, readerId }).expect(409);
  const changed = formFields(conflict.text, 'checkoutPreview', 'operationId');
  assert.equal(original.checkoutPreview, '2026-12-07:2026-12-21');
  assert.equal(changed.checkoutPreview, '2026-12-08:2026-12-21');
  assert.equal(stock(bookId).available_quantity, 3);
  await post(http, '/loans', { ...changed, bookId, readerId }).expect(303);
  assert.equal(db.prepare('SELECT borrowed_on FROM loans').pluck().get(), '2026-12-08');
});

test('renewal rechecks the policy and prevents a second stale tab from using the next renewal', async (t) => {
  const { db, http, create, addReader, clock } = setup(t);
  const service = loanService(db, { clock });
  const policies = policyService(db, { clock });
  policies.update({ max_renewals: 2 });
  const { id } = service.borrow({ readerId: addReader('RENEW'), bookId: create() });
  const path = '/loans/' + id + '/renew';
  const original = await fields(http, path, 'renewalPreview');

  policies.update({ renewal_days: 7 });
  const invalidated = await post(http, path, { confirm: 'yes', ...original }).expect(409);
  assert.match(invalidated.text, /Hạn trả hoặc số lần gia hạn đã thay đổi/);
  const sameForBothTabs = formFields(invalidated.text, 'renewalPreview');
  assert.equal(sameForBothTabs.renewalPreview, '2026-12-21:2026-12-28:0');
  assert.equal(service.get(id).renew_count, 0);

  await post(http, path, { confirm: 'yes', ...sameForBothTabs }).expect(303);
  const second = await post(http, path, { confirm: 'yes', ...sameForBothTabs }).expect(409);
  assert.equal(service.get(id).renew_count, 1);
  assert.equal(service.get(id).due_on, '2026-12-28');
  assert.equal(formFields(second.text, 'renewalPreview').renewalPreview, '2026-12-28:2027-01-04:1');
  assert.equal(
    db.prepare("SELECT COUNT(*) FROM loan_events WHERE event_type='RENEW'").pluck().get(),
    1,
  );
});

test('manual retry uses the original slip across connections and a later service startup', async (t) => {
  const { db, filename, http, create, addReader, stock, clock } = setup(t);
  const bookId = create();
  const readerId = addReader('REPLAY');
  const otherReaderId = addReader('OTHER');
  const original = {
    bookId,
    readerId,
    ...(await fields(http, '/loans/new', 'checkoutPreview', 'operationId')),
  };
  const connection = openDatabase(filename);
  const client = request(createApp(connection, { auth: false, clock }));
  let existingSlip;
  try {
    const responses = await Promise.all([
      post(http, '/loans', original).expect(303),
      post(client, '/loans', original).expect(303),
    ]);
    const slipId = db.prepare('SELECT id FROM loan_slips').pluck().get();
    existingSlip = '/loans/slips/' + slipId + '?notice=existing';
    assert.equal(responses.filter((r) => r.headers.location === existingSlip).length, 1);
    assert.equal(db.prepare('SELECT COUNT(*) FROM loans').pluck().get(), 1);
    assert.equal(stock(bookId).available_quantity, 2);
  } finally {
    connection.close();
  }
  const reopened = openDatabase(filename);
  try {
    const restarted = request(createApp(reopened, { auth: false, clock }));
    await post(restarted, '/loans', original).expect(303).expect('Location', existingSlip);
    await restarted
      .get(existingSlip)
      .expect(200)
      .expect(/Phiếu này đã được lập trước đó/);
    await post(restarted, '/loans', { ...original, readerId: otherReaderId }).expect(409);
  } finally {
    reopened.close();
  }
  const newForm = await fields(http, '/loans/new', 'checkoutPreview', 'operationId');
  await post(http, '/loans', { bookId, readerId, ...newForm }).expect(303);
  assert.equal(db.prepare('SELECT COUNT(*) FROM loan_slips').pluck().get(), 2);
  assert.equal(stock(bookId).available_quantity, 1);
  assert.deepEqual(stockAuditReport(db), { ok: true, errors: [], warnings: [] });
});

test('an unknown reservation barcode stays on the form and a corrected scan completes once', async (t) => {
  const { db, http, create, addReader, stock, copies, clock } = setup(t);
  const bookId = create({ total_quantity: '1' });
  const reservations = reservationService(db, { clock });
  const hold = reservations.reserve({ readerId: addReader('HOLDER'), bookId });
  const path = '/reservations/' + hold.id + '/confirm';
  const bad = await post(http, path, { confirm: 'yes', copyCode: 'UNREGISTERED' }).expect(404);
  assert.match(bad.text, /name="copyCode" value="UNREGISTERED"[^>]*aria-invalid="true"/);
  assert.match(bad.text, /Không tìm thấy bản sách mã UNREGISTERED/);
  assert.equal(reservations.get(hold.id).status, 'PENDING');
  assert.equal(db.prepare('SELECT COUNT(*) FROM loan_slips').pluck().get(), 0);
  assert.equal(stock(bookId).available_quantity, 1);
  await post(http, path, { confirm: 'yes', copyCode: copies(bookId)[0].code }).expect(303);
  assert.equal(reservations.get(hold.id).status, 'CONFIRMED');
  assert.equal(stock(bookId).available_quantity, 0);
  assert.equal(db.prepare('SELECT COUNT(*) FROM loan_slips').pluck().get(), 1);
  const missing = await post(http, '/reservations/999/confirm', { confirm: 'yes' }).expect(404);
  assert.doesNotMatch(missing.text, /id="reservation-copy-code"/);
});
