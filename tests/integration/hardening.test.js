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
import { createDomainEventBus } from '../../src/events/domainEventBus.js';
import { provisionUser } from '../../src/services/authService.js';
import { policyService } from '../../src/services/policyService.js';
import { ensureDemoUsers } from '../../scripts/quick-start.js';

function fixture(t, extraAppOptions = {}) {
  const folder = mkdtempSync(path.join(tmpdir(), 'goodlib-hardening-'));
  const filename = path.join(folder, 'hardening.db');
  const db = openDatabase(filename);
  migrate(db);
  const app = createApp(db, {
    sessionSecret: randomBytes(32).toString('hex'),
    ...extraAppOptions,
  });
  t.after(() => {
    if (db.open) db.close();
    rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
  });
  return { db, app, folder, filename };
}

function cookie(result) {
  return result.headers['set-cookie'][0].split(';')[0];
}

function fieldValue(html, name) {
  const match = html.match(new RegExp(`name="${name}" value="([^"]+)"`));
  assert.ok(match, `expected hidden field ${name}`);
  return match[1];
}

async function signIn(app, username, password, expectedLocation = '/books') {
  const form = await request(app).get('/login').expect(200);
  const res = await request(app)
    .post('/login')
    .set('Cookie', cookie(form))
    .type('form')
    .send({ username, password, _csrf: fieldValue(form.text, '_csrf') })
    .expect(303)
    .expect('Location', expectedLocation);
  return cookie(res);
}

test('HARD-01: stale /settings form submission returns 409 and does not overwrite newer policy', async (t) => {
  const { db, app } = fixture(t);
  await provisionUser(db, {
    username: 'admin.a',
    password: 'AdminPassword123!',
    role: 'ADMIN',
  });
  await provisionUser(db, {
    username: 'admin.b',
    password: 'AdminPassword123!',
    role: 'ADMIN',
  });

  const cookieA = await signIn(app, 'admin.a', 'AdminPassword123!');
  const cookieB = await signIn(app, 'admin.b', 'AdminPassword123!');

  const pageA = await request(app).get('/settings').set('Cookie', cookieA).expect(200);
  const pageB = await request(app).get('/settings').set('Cookie', cookieB).expect(200);

  await request(app)
    .post('/settings')
    .set('Cookie', cookieA)
    .type('form')
    .send({
      max_open_loans: '5',
      loan_days: '21',
      max_renewals: '1',
      renewal_days: '14',
      fine_per_day: '2000',
      max_fine_per_loan: '200000',
      reservation_hold_hours: '24',
      policyVersion: fieldValue(pageA.text, 'policyVersion'),
      _csrf: fieldValue(pageA.text, '_csrf'),
    })
    .expect(303);

  const conflict = await request(app)
    .post('/settings')
    .set('Cookie', cookieB)
    .type('form')
    .send({
      max_open_loans: '5',
      loan_days: '14',
      max_renewals: '1',
      renewal_days: '14',
      fine_per_day: '3000',
      max_fine_per_loan: '200000',
      reservation_hold_hours: '24',
      policyVersion: fieldValue(pageB.text, 'policyVersion'),
      _csrf: fieldValue(pageB.text, '_csrf'),
    })
    .expect(409);

  assert.match(conflict.text, /Quy định mượn trả đã thay đổi/);
  assert.match(conflict.text, /value="21"/);
  assert.equal(policyService(db).get().loan_days, 21);
  assert.equal(policyService(db).get().fine_per_day, 2000);
});

test('HARD-02: locking an account revokes active sessions so unlocking requires re-login', async (t) => {
  const { db, app } = fixture(t);
  await provisionUser(db, {
    username: 'admin.lock',
    password: 'AdminPassword123!',
    role: 'ADMIN',
  });
  const staff = await provisionUser(db, {
    username: 'staff.lock',
    password: 'StaffPassword123!',
    role: 'LIBRARIAN',
  });

  const adminCookie = await signIn(app, 'admin.lock', 'AdminPassword123!');
  const staffCookie = await signIn(app, 'staff.lock', 'StaffPassword123!');

  await request(app).get('/loans').set('Cookie', staffCookie).expect(200);

  const usersPage = await request(app).get('/users').set('Cookie', adminCookie).expect(200);
  await request(app)
    .post(`/users/${staff.id}/status`)
    .set('Cookie', adminCookie)
    .type('form')
    .send({ action: 'lock', _csrf: fieldValue(usersPage.text, '_csrf') })
    .expect(303);

  await request(app)
    .get('/loans')
    .set('Cookie', staffCookie)
    .expect(302)
    .expect('Location', '/login');

  const usersAfterLock = await request(app).get('/users').set('Cookie', adminCookie).expect(200);
  await request(app)
    .post(`/users/${staff.id}/status`)
    .set('Cookie', adminCookie)
    .type('form')
    .send({ action: 'unlock', _csrf: fieldValue(usersAfterLock.text, '_csrf') })
    .expect(303);

  // Old session cookie must remain invalid after unlock.
  await request(app)
    .get('/loans')
    .set('Cookie', staffCookie)
    .expect(302)
    .expect('Location', '/login');
});

test('HARD-03: ensureDemoUsers fails before partial writes when DOC01 is archived and recovers once active', async (t) => {
  const { db } = fixture(t);
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO readers (code, full_name, name_search, is_active, created_at, updated_at)
     VALUES ('DOC01', 'Thẻ cũ', 'thẻ cũ', 0, ?, ?)`,
  ).run(now, now);

  await assert.rejects(() => ensureDemoUsers(db), /DOC01/);
  assert.equal(db.prepare('SELECT COUNT(*) AS count FROM users').get().count, 0);

  db.prepare("UPDATE readers SET is_active = 1 WHERE code = 'DOC01'").run();
  const result = await ensureDemoUsers(db);
  assert.equal(result.seeded, true);
  assert.equal(result.accounts.length, 3);
  assert.equal(db.prepare('SELECT COUNT(*) AS count FROM users').get().count, 3);
});

test('HARD-04: successful logins reset per-user attempt counter so repeated valid logins do not trigger 429', async (t) => {
  const { db, app } = fixture(t);
  await provisionUser(db, {
    username: 'demo.staff',
    password: 'StaffPassword123!',
    role: 'LIBRARIAN',
  });

  for (let i = 0; i < 6; i++) {
    await signIn(app, 'demo.staff', 'StaffPassword123!', '/books');
  }
});

test('HARD-05: DomainEventBus isolates failing observers so subsequent observers still run', () => {
  const errors = [];
  const delivered = [];
  const bus = createDomainEventBus({
    onError: (err) => errors.push(err.message),
  });

  bus.subscribe('loan.borrowed', () => {
    throw new Error('simulated observer failure');
  });
  bus.subscribe('loan.borrowed', (event) => {
    delivered.push(event.payload.loanId);
  });

  bus.publish('loan.borrowed', { loanId: 42 });
  assert.deepEqual(errors, ['simulated observer failure']);
  assert.deepEqual(delivered, [42]);
});

test('HARD-06: ISBN-13 check digit rejects bad checksum and archived reader card shows blocked status on /users', async (t) => {
  const { db, app } = fixture(t);
  await provisionUser(db, {
    username: 'admin.chk',
    password: 'AdminPassword123!',
    role: 'ADMIN',
  });
  await provisionUser(db, {
    username: 'reader.arch',
    password: 'ReaderPassword123!',
    role: 'READER',
    readerCode: 'ARC01',
    readerName: 'Bạn đọc sẽ ẩn',
  });

  const adminCookie = await signIn(app, 'admin.chk', 'AdminPassword123!');
  const bookForm = await request(app).get('/books/new').set('Cookie', adminCookie).expect(200);
  const csrf = fieldValue(bookForm.text, '_csrf');

  const badIsbn = await request(app)
    .post('/books')
    .set('Cookie', adminCookie)
    .type('form')
    .send({
      code: 'ISBNBAD',
      title: 'Sách sai ISBN',
      author: 'Tác giả',
      isbn: '9780306406158',
      category: 'Test',
      published_year: '2026',
      total_quantity: '1',
      _csrf: csrf,
    })
    .expect(422);
  assert.match(badIsbn.text, /chữ số kiểm tra/);

  await request(app)
    .post('/books')
    .set('Cookie', adminCookie)
    .type('form')
    .send({
      code: 'ISBNOK',
      title: 'Sách đúng ISBN',
      author: 'Tác giả',
      isbn: '978-0-306-40615-7',
      category: 'Test',
      published_year: '2026',
      total_quantity: '1',
      _csrf: csrf,
    })
    .expect(303);

  db.prepare("UPDATE readers SET is_active = 0 WHERE code = 'ARC01'").run();
  const usersPage = await request(app).get('/users').set('Cookie', adminCookie).expect(200);
  assert.match(usersPage.text, /Bị chặn \(thẻ đã ẩn\)/);
});
