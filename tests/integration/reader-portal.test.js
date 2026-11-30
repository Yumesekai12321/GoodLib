import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { projectRoot } from '../../src/config/paths.js';
import { openDatabase } from '../../src/db/connection.js';
import { migrate } from '../../src/db/migrate.js';
import { provisionUser } from '../../src/services/authService.js';
import { loanService } from '../../src/services/loanService.js';
import { fixture } from '../fixtures/database.js';

const instant = '2026-11-29T07:00:00.000Z';
const clock = () => new Date(instant);
const password = 'reader fixture password';
const account = { username: 'reader.test', password, role: 'READER', readerCode: 'READ01' };

function addReader(db, code = 'READ01', active = 1) {
  return db
    .prepare(
      `INSERT INTO readers (code, full_name, name_search, is_active, created_at, updated_at)
      VALUES (?, 'Bạn đọc thử nghiệm', 'bạn đọc thử nghiệm', ?, ?, ?) RETURNING id`,
    )
    .pluck()
    .get(code, active, instant, instant);
}

function csrfToken(response) {
  const token = response.text.match(/name="_csrf" value="([0-9a-f]{64})"/)?.[1];
  assert.ok(token, 'Expected a CSRF token');
  return token;
}

async function signIn(app, values = account) {
  const agent = request.agent(app);
  const form = await agent.get('/login').expect(200);
  const response = await agent
    .post('/login')
    .type('form')
    .send({ username: values.username, password: values.password, _csrf: csrfToken(form) });
  return { agent, response };
}

function portalFixture(t) {
  const data = fixture(t);
  return {
    ...data,
    app: createApp(data.db, { sessionSecret: randomBytes(32).toString('hex'), clock }),
  };
}

test('reader accounts require one active reader record and prevent duplicate linking', async (t) => {
  const { db } = fixture(t);
  const readerId = addReader(db);
  addReader(db, 'ARCHIVED', 0);

  await assert.rejects(provisionUser(db, { ...account, readerCode: undefined }), { status: 422 });
  await assert.rejects(provisionUser(db, { ...account, readerCode: 'ARCHIVED' }), { status: 422 });
  await assert.rejects(provisionUser(db, { ...account, readerCode: 'UNKNOWN' }), { status: 422 });
  await assert.rejects(provisionUser(db, { ...account, role: 'LIBRARIAN' }), { status: 422 });

  const { id } = await provisionUser(db, { ...account, readerCode: ' read01 ' });
  assert.equal(db.prepare('SELECT reader_id FROM users WHERE id = ?').pluck().get(id), readerId);
  await assert.rejects(provisionUser(db, { ...account, username: 'reader.other' }), {
    status: 409,
  });
});

test('reader CLI provisions the account by reader code', (t) => {
  const { db, filename } = fixture(t);
  const id = addReader(db);
  const result = spawnSync(
    process.execPath,
    ['scripts/create-user.js', account.username, 'READER', account.readerCode],
    {
      cwd: projectRoot,
      encoding: 'utf8',
      env: { ...process.env, DB_PATH: filename },
      input: `${password}\n`,
    },
  );
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(db.prepare('SELECT role, reader_id FROM users').get(), {
    role: 'READER',
    reader_id: id,
  });
});

test('reader catalog only shows active books, availability and reader navigation', async (t) => {
  const { db, app, create, service } = portalFixture(t);
  const activeId = create({
    code: 'VISIBLE',
    title: 'ĐẤT RỪNG <test>',
    author: 'ĐOÀN GIỎI',
    isbn: '9786041007772',
    total_quantity: '0',
  });
  const archivedId = create({ code: 'HIDDEN', title: 'ĐẤT RỪNG ĐÃ ẨN' });
  service.archive(archivedId);
  addReader(db);
  await request(app).get('/catalog').expect(302).expect('Location', '/login');
  await request(app).get('/my-loans').expect(302).expect('Location', '/login');
  await provisionUser(db, account);
  const { agent, response } = await signIn(app);
  assert.equal(response.status, 303);
  assert.equal(response.headers.location, '/catalog');
  await agent.get('/').expect(302).expect('Location', '/catalog');
  await agent.get('/login').expect(302).expect('Location', '/catalog');

  const catalog = await agent
    .get('/catalog')
    .query({ q: 'đất rừng'.normalize('NFD') })
    .expect(200);
  assert.match(catalog.text, /VISIBLE/);
  assert.match(catalog.text, /ĐẤT RỪNG &lt;test&gt;/);
  assert.doesNotMatch(catalog.text, /<test>/);
  assert.match(catalog.text, /Hết sách/);
  assert.match(catalog.text, /href="\/my-loans"/);
  assert.doesNotMatch(catalog.text, /HIDDEN|href="\/(books|loans|readers)(?:\/|")/);
  for (const q of ['đoàn giỏi'.normalize('NFD'), '978-604-100-7772']) {
    const result = await agent.get('/catalog').query({ q }).expect(200);
    assert.match(result.text, /VISIBLE/);
    assert.doesNotMatch(result.text, /HIDDEN/);
  }
  assert.equal(
    db.prepare('SELECT available_quantity FROM books WHERE id = ?').pluck().get(activeId),
    0,
  );
});

test('reader cannot use staff pages or circulation writes even with a valid CSRF token', async (t) => {
  const { db, app, create } = portalFixture(t);
  const readerId = addReader(db);
  const otherId = addReader(db, 'READ02');
  const bookId = create();
  const { id: loanId } = loanService(db, { clock }).borrow({ readerId: otherId, bookId });
  await provisionUser(db, account);
  const { agent } = await signIn(app);
  const csrf = csrfToken(await agent.get('/catalog').expect(200));

  for (const route of [
    '/books',
    '/books/new',
    `/books/${bookId}/edit`,
    '/readers',
    `/readers/${otherId}/loans`,
    '/loans',
    '/loans/overdue',
    '/loans/batch',
    '/loans/slips/1',
    `/loans/${loanId}/return`,
  ]) {
    const denied = await agent.get(route).expect(403);
    assert.match(denied.text, /href="\/">Về danh mục sách/);
    assert.doesNotMatch(denied.text, /href="\/(books|loans|readers)(?:\/|")/);
  }

  for (const [route, data] of [
    ['/books', { code: 'DENIED', title: 'Không lưu', total_quantity: '1' }],
    [`/books/${bookId}/archive`, { confirm: 'yes' }],
    ['/readers', { code: 'DENIED', full_name: 'Không lưu' }],
    ['/loans', { readerId, bookId }],
    [`/loans/${loanId}/return`, { confirm: 'yes' }],
    [`/loans/${loanId}/renew`, { confirm: 'yes' }],
  ]) {
    await agent
      .post(route)
      .type('form')
      .send({ ...data, _csrf: csrf })
      .expect(403);
  }

  assert.equal(db.prepare('SELECT count(*) FROM loan_events').pluck().get(), 1);
  assert.equal(db.prepare('SELECT returned_on FROM loans WHERE id = ?').pluck().get(loanId), null);
  assert.equal(db.prepare('SELECT count(*) FROM books').pluck().get(), 1);
  assert.equal(db.prepare('SELECT count(*) FROM readers').pluck().get(), 2);
});

test('reader history ignores reader IDs supplied in the URL and filters their own loans', async (t) => {
  const { db, app, create } = portalFixture(t);
  const readerId = addReader(db);
  const otherId = addReader(db, 'READ02');
  const openBook = create({ code: 'OPEN', title: 'Quyển đang mượn' });
  const returnedBook = create({ code: 'RETURNED', title: 'Quyển đã trả' });
  const privateBook = create({ code: 'PRIVATE', title: 'Sách người khác' });
  const borrowing = loanService(db, { clock: () => new Date('2026-06-29T07:00:00Z') });
  borrowing.borrow({ readerId, bookId: openBook });
  const { id: returned } = borrowing.borrow({ readerId, bookId: returnedBook });
  borrowing.borrow({ readerId: otherId, bookId: privateBook });
  loanService(db, { clock }).returnLoan({ loanId: returned });
  await provisionUser(db, account);
  const { agent } = await signIn(app);

  const own = await agent
    .get('/my-loans')
    .query({ readerId: otherId, reader_id: otherId })
    .expect(200);
  assert.match(own.text, /Quyển đang mượn/);
  assert.match(own.text, /Quyển đã trả/);
  assert.match(own.text, /Quá hạn/);
  assert.match(own.text, /2026-07-13/);
  assert.match(own.text, /2026-11-29/);
  assert.doesNotMatch(own.text, /Sách người khác|href="\/(loans|readers)(?:\/|")/);
  const returnedOnly = await agent.get('/my-loans?status=returned').expect(200);
  assert.match(returnedOnly.text, /Quyển đã trả/);
  assert.doesNotMatch(returnedOnly.text, /Quyển đang mượn/);
});

test('deactivating a linked reader revokes an existing session', async (t) => {
  const { db, app } = portalFixture(t);
  const id = addReader(db);
  await provisionUser(db, account);
  const { agent } = await signIn(app);
  const catalog = await agent.get('/catalog').expect(200);
  db.prepare('UPDATE readers SET is_active = 0 WHERE id = ?').run(id);
  await agent.get('/my-loans').expect(302).expect('Location', '/login');
  assert.equal((await signIn(app)).response.status, 401);
  await agent
    .post('/logout')
    .type('form')
    .send({ _csrf: csrfToken(catalog) })
    .expect(303)
    .expect('Location', '/login');
});

test('migration preserves existing staff IDs, sessions and circulation actor references', (t) => {
  const db = openDatabase(':memory:');
  t.after(() => db.close());
  db.exec(
    'CREATE TABLE schema_migrations (version TEXT PRIMARY KEY, applied_at TEXT NOT NULL) STRICT',
  );
  for (const file of ['001_books.sql', '002_readers_loans.sql', '003_users.sql']) {
    db.exec(readFileSync(new URL(`../../db/migrations/${file}`, import.meta.url), 'utf8'));
    db.prepare('INSERT INTO schema_migrations VALUES (?, ?)').run(file, instant);
  }
  const readerId = addReader(db);
  db.exec(`
    INSERT INTO users VALUES (9, 'staff', 'retained-hash', 'ADMIN', 0, '${instant}', '${instant}');
    INSERT INTO sessions VALUES ('retained-session', '{"userId":9}', 1795935600000);
    INSERT INTO books (id, code, title, title_search, total_quantity, available_quantity, created_at, updated_at)
      VALUES (2, 'BOOK', 'Test book', 'test book', 1, 0, '${instant}', '${instant}');
    INSERT INTO loans (id, reader_id, book_id, borrowed_on, due_on, created_at, updated_at)
      VALUES (8, ${readerId}, 2, '2026-07-29', '2026-11-29', '${instant}', '${instant}');
    INSERT INTO loan_events VALUES (7, 8, 'BORROW', NULL, '2026-11-29', 9, '${instant}');
  `);
  migrate(db);
  migrate(db);

  assert.deepEqual(
    db.prepare('SELECT id, role, reader_id, is_active, password_hash FROM users').get(),
    { id: 9, role: 'ADMIN', reader_id: null, is_active: 0, password_hash: 'retained-hash' },
  );
  assert.equal(db.prepare('SELECT data FROM sessions').pluck().get(), '{"userId":9}');
  assert.deepEqual(
    db.prepare('SELECT id, loan_id, actor_user_id, new_due_on FROM loan_events').get(),
    { id: 7, loan_id: 8, actor_user_id: 9, new_due_on: '2026-11-29' },
  );
  assert.deepEqual(
    db.prepare('SELECT id, reader_id, borrowed_on, actor_user_id FROM loan_slips').get(),
    { id: 8, reader_id: readerId, borrowed_on: '2026-07-29', actor_user_id: 9 },
  );
  assert.equal(db.prepare('SELECT loan_slip_id FROM loans').pluck().get(), 8);
  assert.throws(() => db.exec('DELETE FROM users WHERE id = 9'), {
    code: 'SQLITE_CONSTRAINT_TRIGGER',
  });
  assert.throws(
    () => db.exec("INSERT INTO loan_events VALUES (10, 8, 'BORROW', NULL, '2026-11-29', 9, 'now')"),
    { code: 'SQLITE_CONSTRAINT_UNIQUE' },
  );
  assert.deepEqual(db.pragma('foreign_key_check'), []);
});
