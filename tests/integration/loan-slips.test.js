import assert from 'node:assert/strict';
import test from 'node:test';
import { formFields } from '../fixtures/form-fields.js';
import request from 'supertest';
import { fixture } from '../fixtures/database.js';
import { createApp } from '../../src/app.js';
import { loanService } from '../../src/services/loanService.js';
import { stockAuditReport } from '../../src/services/stockAudit.js';

const clock = () => new Date('2026-11-29T05:00:00Z');
const stock = (db) => db.prepare('SELECT available_quantity FROM books').pluck().get();
const codesFor = (db, bookId) =>
  db.prepare('SELECT code FROM book_copies WHERE book_id=? ORDER BY id').pluck().all(bookId);

async function setup(t, quantity = 3) {
  const { db, create } = fixture(t);
  const http = request(createApp(db, { auth: false, clock }));
  const bookId = create({ total_quantity: String(quantity) });
  await http
    .post('/readers')
    .type('form')
    .send({ code: 'SLIP01', full_name: 'Độc giả phiếu mượn', email: '', phone: '' })
    .expect(303);
  const fields = formFields((await http.get('/loans/batch').expect(200)).text, 'checkoutPreview');
  return { db, http, fields, bookId, codes: codesFor(db, bookId) };
}

test('US-01/06: one checkout slip contains two copies and each copy is returned separately', async (t) => {
  const { db, http, fields, codes } = await setup(t);
  const post = await http
    .post('/loans/batch')
    .type('form')
    .send({ ...fields, readerCode: 'SLIP01', copyCodes: codes.slice(0, 2).join('\n') })
    .expect(303);
  assert.match(post.headers.location, /^\/loans\/slips\/\d+\?notice=borrowed$/);
  const slip = await http.get(post.headers.location).expect(200);
  for (const code of codes.slice(0, 2)) assert.ok(slip.text.includes(code));
  const loans = db.prepare('SELECT * FROM loans ORDER BY id').all();
  assert.equal(loans.length, 2);
  assert.equal(loans[0].loan_slip_id, loans[1].loan_slip_id);
  assert.throws(
    () => db.prepare('UPDATE loans SET loan_slip_id=NULL WHERE id=?').run(loans[0].id),
    /loan_slip_mismatch/,
  );
  assert.equal(loans[0].due_on, '2026-12-13');
  assert.equal(stock(db), 1);
  await http
    .post(`/loans/${loans[0].id}/return`)
    .type('form')
    .send({ confirm: 'yes', finePreview: '0:0' })
    .expect(303);
  assert.equal(stock(db), 2);
  assert.equal(
    db.prepare('SELECT returned_on FROM loans WHERE id=?').pluck().get(loans[1].id),
    null,
  );
  assert.deepEqual(stockAuditReport(db), { ok: true, errors: [], warnings: [] });
});

test('US-01: a rejected copy or write error leaves no partial checkout slip', async (t) => {
  const { db, http, fields, codes } = await setup(t);
  const post = (copyCodes) =>
    http
      .post('/loans/batch')
      .type('form')
      .send({ ...fields, readerCode: 'SLIP01', copyCodes });
  await post(`${codes[0]}\nUNKNOWN-COPY`).expect(404);
  await post(`${codes[0]}\n${codes[0].toLowerCase()}`).expect(422);
  await http
    .post('/loans/batch')
    .type('form')
    .send({ ...fields, readerCode: 'SLIP01', copyCodes: codes[0], openLoanCount: '-1' })
    .expect(422)
    .expect(/trường không được phép/);
  const service = loanService(db, { clock });
  db.exec(`CREATE TRIGGER fail_second_event BEFORE INSERT ON loan_events
    WHEN (SELECT count(*) FROM loan_events) > 0 BEGIN SELECT RAISE(ABORT, 'batch event failure'); END`);
  assert.throws(
    () => service.borrowBatch({ readerCode: 'SLIP01', copyCodes: codes.slice(0, 2) }),
    /batch event failure/,
  );
  for (const table of ['loan_slips', 'loans', 'loan_events'])
    assert.equal(db.prepare(`SELECT count(*) FROM ${table}`).pluck().get(), 0);
  assert.equal(stock(db), 3);
});

test('US-01: the five-copy limit counts items across slips and rejects a batch in full', async (t) => {
  const { db, http, fields, codes } = await setup(t, 7);
  await http
    .post('/loans/batch')
    .type('form')
    .send({ ...fields, readerCode: 'SLIP01', copyCodes: codes.slice(0, 4).join('\n') })
    .expect(303);
  const rejected = await http
    .post('/loans/batch')
    .type('form')
    .send({ ...fields, readerCode: 'SLIP01', copyCodes: codes.slice(4, 6).join('\n') })
    .expect(409);
  assert.match(rejected.text, /tối đa 5/);
  await http
    .post('/loans/batch')
    .type('form')
    .send({ ...fields, readerCode: 'SLIP01', copyCodes: `${codes[4]}\nUNKNOWN-COPY` })
    .expect(404)
    .expect(/Không tìm thấy bản sách mã UNKNOWN-COPY/);
  assert.equal(stock(db), 3);
  assert.equal(db.prepare('SELECT count(*) FROM loan_slips').pluck().get(), 1);
});
