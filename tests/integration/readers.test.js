import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { loanService } from '../../src/services/loanService.js';
import { fixture } from '../fixtures/database.js';

const reader = (overrides = {}) => ({
  code: ' rd_01 ',
  full_name: '  ĐỖ ÁNH DƯƠNG  ',
  email: '  reader@example.com  ',
  phone: '  0900123456  ',
  ...overrides,
});

const createReader = async (app, overrides = {}) =>
  request(app)
    .post('/readers')
    .type('form')
    .send(reader(overrides))
    .expect(303)
    .expect('Location', '/readers?notice=created');

test('RD-01: creates, displays, and edits an active reader with normalized input', async (t) => {
  const { app, db } = fixture(t);
  const form = await request(app).get('/readers/new').expect(200);
  assert.match(form.text, /Thêm độc giả/);
  await createReader(app, { full_name: reader().full_name.normalize('NFD') });
  const saved = db.prepare('SELECT * FROM readers').get();
  assert.equal(saved.code, 'RD_01');
  assert.equal(saved.full_name, 'ĐỖ ÁNH DƯƠNG');
  assert.equal(saved.name_search, 'đỗ ánh dương');
  assert.equal(saved.email, 'reader@example.com');
  assert.equal(saved.phone, '0900123456');
  assert.equal(saved.is_active, 1);
  assert.equal(saved.created_at, saved.updated_at);

  const list = await request(app).get('/readers?notice=created').expect(200);
  assert.match(list.text, /Đã thêm độc giả/);
  assert.match(list.text, /ĐỖ ÁNH DƯƠNG/);
  assert.match(list.text, new RegExp(`href="/readers/${saved.id}/loans"`));
  const edit = await request(app).get(`/readers/${saved.id}/edit`).expect(200);
  assert.match(edit.text, /value="reader@example.com"/);
  await request(app)
    .post(`/readers/${saved.id}`)
    .type('form')
    .send(reader({ full_name: '<Độc giả mới>', email: '', phone: '' }))
    .expect(303)
    .expect('Location', '/readers?notice=updated');
  const updated = db.prepare('SELECT * FROM readers').get();
  assert.equal(updated.full_name, '<Độc giả mới>');
  assert.equal(updated.name_search, '<độc giả mới>');
  assert.equal(updated.email, null);
  assert.equal(updated.phone, null);
  assert.equal(updated.created_at, saved.created_at);
  const updatedList = await request(app).get('/readers').expect(200);
  assert.match(updatedList.text, /&lt;Độc giả mới&gt;/);
});

test('RD-01: invalid fields and duplicate codes are rejected without writing', async (t) => {
  const { app, db } = fixture(t);
  await createReader(app);
  const invalid = [
    { code: 'BAD CODE' },
    { full_name: '   ' },
    { full_name: 'x'.repeat(201) },
    { email: 'invalid' },
    { phone: '1'.repeat(51) },
    { is_active: '0' },
    { full_name: ['Name', 'Other'] },
  ];
  for (const overrides of invalid) {
    await request(app).post('/readers').type('form').send(reader(overrides)).expect(422);
  }
  await request(app)
    .post('/readers')
    .type('form')
    .send(reader({ code: 'RD_01' }))
    .expect(409);
  await createReader(app, { code: 'RD02' });
  await request(app)
    .post('/readers/2')
    .type('form')
    .send(reader({ code: 'RD_01' }))
    .expect(409);
  assert.deepEqual(db.prepare('SELECT code FROM readers ORDER BY id').all(), [
    { code: 'RD_01' },
    { code: 'RD02' },
  ]);
});

test('RD-01: archives only confirmed readers with no open loans and reserves their codes', async (t) => {
  const { app, db, create } = fixture(t);
  await createReader(app);
  const bookId = create();
  const confirm = await request(app).get('/readers/1/archive').expect(200);
  assert.match(confirm.text, /ĐỖ ÁNH DƯƠNG/);
  assert.match(confirm.text, /href="\/readers">Hủy/);
  await request(app).post('/readers/1/archive').type('form').send({ confirm: 'no' }).expect(422);

  const circulation = loanService(db, { clock: () => new Date('2026-01-01T01:00:00.000Z') });
  const { id: loanId } = circulation.borrow({ readerId: 1, bookId });
  const blocked = await request(app)
    .post('/readers/1/archive')
    .type('form')
    .send({ confirm: 'yes' })
    .expect(409);
  assert.match(blocked.text, /chưa trả/);
  assert.equal(db.prepare('SELECT is_active FROM readers WHERE id = 1').get().is_active, 1);

  circulation.returnLoan({ loanId });
  await request(app)
    .post('/readers/1/archive')
    .type('form')
    .send({ confirm: 'yes' })
    .expect(303)
    .expect('Location', '/readers?notice=archived');
  assert.equal(db.prepare('SELECT is_active FROM readers WHERE id = 1').get().is_active, 0);
  assert.equal(db.prepare('SELECT reader_id FROM loans WHERE id = ?').get(loanId).reader_id, 1);
  const list = await request(app).get('/readers?q=RD_01').expect(200);
  assert.match(list.text, /Không tìm thấy độc giả phù hợp/);
  const history = await request(app).get('/readers/1/loans').expect(200);
  assert.match(history.text, /Lịch sử mượn sách/);
  assert.match(history.text, /BK001/);
  assert.match(history.text, /Đã trả/);
  await request(app).get('/readers/1/edit').expect(404);
  await request(app).post('/readers/1').type('form').send(reader()).expect(404);
  await request(app).post('/readers').type('form').send(reader()).expect(409);
});

test('reader search matches code and Vietnamese names literally and keeps queries across pages', async (t) => {
  const { app } = fixture(t);
  await createReader(app);
  for (let i = 2; i <= 12; i++) await createReader(app, { code: `RD${i}` });

  for (const q of ['rD_01', '_', 'đỖ Ánh']) {
    const result = await request(app).get('/readers').query({ q }).expect(200);
    assert.match(result.text, /ĐỖ ÁNH DƯƠNG/);
  }
  for (const q of ['do anh', '%', "' OR 1=1 --", 'example.com', '0900']) {
    const result = await request(app).get('/readers').query({ q }).expect(200);
    assert.match(result.text, /Không tìm thấy độc giả phù hợp/);
  }
  const q = 'đỗ ánh'.normalize('NFD');
  const first = await request(app).get('/readers').query({ q }).expect(200);
  assert.equal((first.text.match(/class="reader-code"/g) || []).length, 10);
  assert.match(first.text, /href="\/readers\?q=%C4%91%E1%BB%97%20%C3%A1nh&amp;page=2"/);
  const last = await request(app).get('/readers').query({ q, page: '999' }).expect(200);
  assert.equal((last.text.match(/class="reader-code"/g) || []).length, 2);
  assert.match(last.text, /Trang 2 \/ 2/);
  for (const path of [
    '/readers?page=0',
    '/readers?page=1.5',
    '/readers?q=a&q=b',
    '/readers?q=' + 'a'.repeat(201),
    '/readers/9007199254740992/edit',
  ]) {
    await request(app).get(path).expect(400);
  }
  await request(app).get('/readers/999/edit').expect(404);
});
