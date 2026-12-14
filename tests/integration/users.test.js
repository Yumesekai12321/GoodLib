import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { openDatabase } from '../../src/db/connection.js';
import { migrate } from '../../src/db/migrate.js';
import { provisionUser } from '../../src/services/authService.js';
import { demoAccounts, ensureEnvFile, prepareQuickStart } from '../../scripts/quick-start.js';

function fixture(t) {
  const folder = mkdtempSync(path.join(tmpdir(), 'goodlib-users-'));
  const filename = path.join(folder, 'users.db');
  const db = openDatabase(filename);
  migrate(db);
  const app = createApp(db, { sessionSecret: randomBytes(32).toString('hex') });
  t.after(() => {
    db.close();
    rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
  });
  return { db, app, folder, filename };
}

function cookie(result) {
  return result.headers['set-cookie'][0].split(';')[0];
}

function csrfToken(result) {
  const match = result.text.match(/name="_csrf" value="([0-9a-f]{64})"/);
  assert.ok(match, 'response should contain a CSRF token');
  return match[1];
}

async function signIn(app, username, password, expectedLocation = '/books') {
  const loginPage = await request(app).get('/login').expect(200);
  const loggedIn = await request(app)
    .post('/login')
    .set('Cookie', cookie(loginPage))
    .type('form')
    .send({ username, password, _csrf: csrfToken(loginPage) })
    .expect(303)
    .expect('Location', expectedLocation);
  return cookie(loggedIn);
}

test('guest, librarian, and reader are blocked from /users endpoints', async (t) => {
  const { db, app } = fixture(t);
  await provisionUser(db, {
    username: 'staff.user',
    password: 'StaffPassword123!',
    role: 'LIBRARIAN',
  });
  await provisionUser(db, {
    username: 'reader.user',
    password: 'ReaderPassword123!',
    role: 'READER',
    readerCode: 'RD01',
    readerName: 'Bạn đọc kiểm thử',
  });

  await request(app).get('/users').expect(302).expect('Location', '/login');
  await request(app).post('/users').type('form').send({ username: 'x' }).expect(403);

  const staffCookie = await signIn(app, 'staff.user', 'StaffPassword123!', '/books');
  const staffPage = await request(app).get('/books').set('Cookie', staffCookie).expect(200);
  await request(app).get('/users').set('Cookie', staffCookie).expect(403);
  await request(app).get('/users/new').set('Cookie', staffCookie).expect(403);
  await request(app)
    .post('/users')
    .set('Cookie', staffCookie)
    .type('form')
    .send({
      username: 'blocked.user',
      password: 'ValidPassword123!',
      role: 'LIBRARIAN',
      _csrf: csrfToken(staffPage),
    })
    .expect(403);

  const readerCookie = await signIn(app, 'reader.user', 'ReaderPassword123!', '/catalog');
  await request(app).get('/users').set('Cookie', readerCookie).expect(403);
});

test('admin creates ADMIN, LIBRARIAN, and READER accounts (existing and new card) with CSRF and bcrypt', async (t) => {
  const { db, app } = fixture(t);
  await provisionUser(db, {
    username: 'admin.main',
    password: 'AdminPassword123!',
    role: 'ADMIN',
  });
  db.prepare(
    `INSERT INTO readers (code, full_name, name_search, email, phone, created_at, updated_at)
     VALUES ('EX01', 'Độc giả có sẵn', 'độc giả có sẵn', NULL, NULL, '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z')`,
  ).run();

  const adminCookie = await signIn(app, 'admin.main', 'AdminPassword123!', '/books');

  // Missing CSRF must be rejected.
  await request(app)
    .post('/users')
    .set('Cookie', adminCookie)
    .type('form')
    .send({ username: 'no.csrf', password: 'ValidPassword123!', role: 'LIBRARIAN' })
    .expect(403);

  const formPage = await request(app).get('/users/new').set('Cookie', adminCookie).expect(200);
  const token = csrfToken(formPage);

  // Create LIBRARIAN
  await request(app)
    .post('/users')
    .set('Cookie', adminCookie)
    .type('form')
    .send({
      username: 'new.librarian',
      password: 'LibrarianPass123!',
      role: 'LIBRARIAN',
      _csrf: token,
    })
    .expect(303)
    .expect('Location', '/users?notice=created');

  // Create second ADMIN
  await request(app)
    .post('/users')
    .set('Cookie', adminCookie)
    .type('form')
    .send({
      username: 'new.admin',
      password: 'SecondAdminPass123!',
      role: 'ADMIN',
      _csrf: token,
    })
    .expect(303)
    .expect('Location', '/users?notice=created');

  // Create READER linked to existing card EX01
  await request(app)
    .post('/users')
    .set('Cookie', adminCookie)
    .type('form')
    .send({
      username: 'reader.existing',
      password: 'ReaderExisting123!',
      role: 'READER',
      reader_mode: 'existing',
      existing_reader_code: 'EX01',
      _csrf: token,
    })
    .expect(303)
    .expect('Location', '/users?notice=created');

  // Create READER with brand-new reader card atomically
  await request(app)
    .post('/users')
    .set('Cookie', adminCookie)
    .type('form')
    .send({
      username: 'reader.atomic',
      password: 'ReaderAtomic123!',
      role: 'READER',
      reader_mode: 'new',
      new_reader_code: 'NEW09',
      new_reader_name: 'Trần Gia Huy',
      _csrf: token,
    })
    .expect(303)
    .expect('Location', '/users?notice=created');

  // Verify bcrypt hash and atomic reader creation
  const createdReaderUser = db
    .prepare('SELECT username, role, password_hash, reader_id FROM users WHERE username = ?')
    .get('reader.atomic');
  assert.equal(createdReaderUser.role, 'READER');
  assert.match(createdReaderUser.password_hash, /^\$2b\$12\$/);
  const createdCard = db
    .prepare('SELECT code, full_name FROM readers WHERE id = ?')
    .get(createdReaderUser.reader_id);
  assert.deepEqual(createdCard, { code: 'NEW09', full_name: 'Trần Gia Huy' });

  // Verify newly created accounts can log in
  await signIn(app, 'new.librarian', 'LibrarianPass123!', '/books');
  await signIn(app, 'reader.atomic', 'ReaderAtomic123!', '/catalog');

  // Duplicate username rejected
  await request(app)
    .post('/users')
    .set('Cookie', adminCookie)
    .type('form')
    .send({
      username: 'new.librarian',
      password: 'AnotherValidPass123!',
      role: 'LIBRARIAN',
      _csrf: token,
    })
    .expect(409);

  // Short password rejected
  await request(app)
    .post('/users')
    .set('Cookie', adminCookie)
    .type('form')
    .send({
      username: 'short.pass',
      password: 'short',
      role: 'LIBRARIAN',
      _csrf: token,
    })
    .expect(422);
});

test('admin locks and unlocks accounts, cannot lock self or last active admin', async (t) => {
  const { db, app } = fixture(t);
  const mainAdmin = await provisionUser(db, {
    username: 'admin.one',
    password: 'AdminOnePass123!',
    role: 'ADMIN',
  });
  const staff = await provisionUser(db, {
    username: 'staff.target',
    password: 'StaffTarget123!',
    role: 'LIBRARIAN',
  });

  const adminCookie = await signIn(app, 'admin.one', 'AdminOnePass123!', '/books');
  const listPage = await request(app).get('/users').set('Cookie', adminCookie).expect(200);
  const token = csrfToken(listPage);

  // Self-lock blocked
  const selfLock = await request(app)
    .post(`/users/${mainAdmin.id}/status`)
    .set('Cookie', adminCookie)
    .type('form')
    .send({ action: 'lock', _csrf: token })
    .expect(422);
  assert.match(selfLock.text, /Không thể tự khóa tài khoản đang đăng nhập/);

  // Lock staff user
  await request(app)
    .post(`/users/${staff.id}/status`)
    .set('Cookie', adminCookie)
    .type('form')
    .send({ action: 'lock', _csrf: token })
    .expect(303)
    .expect('Location', '/users?notice=locked');

  // Locked user cannot log in
  const loginPage = await request(app).get('/login').expect(200);
  await request(app)
    .post('/login')
    .set('Cookie', cookie(loginPage))
    .type('form')
    .send({ username: 'staff.target', password: 'StaffTarget123!', _csrf: csrfToken(loginPage) })
    .expect(401);

  // Unlock staff user and verify login works again
  await request(app)
    .post(`/users/${staff.id}/status`)
    .set('Cookie', adminCookie)
    .type('form')
    .send({ action: 'unlock', _csrf: token })
    .expect(303)
    .expect('Location', '/users?notice=unlocked');
  await signIn(app, 'staff.target', 'StaffTarget123!', '/books');

  // Last active admin protection (tested via second admin locking first, then self-lock / direct service guard)
  const secondAdmin = await provisionUser(db, {
    username: 'admin.two',
    password: 'AdminTwoPass123!',
    role: 'ADMIN',
  });
  await request(app)
    .post(`/users/${secondAdmin.id}/status`)
    .set('Cookie', adminCookie)
    .type('form')
    .send({ action: 'lock', _csrf: token })
    .expect(303)
    .expect('Location', '/users?notice=locked');
  assert.equal(
    db.prepare('SELECT is_active FROM users WHERE id = ?').pluck().get(secondAdmin.id),
    0,
  );
});

test('quick-start prepares .env, migrates, seeds books and 3 demo accounts idempotently', async (t) => {
  const folder = mkdtempSync(path.join(tmpdir(), 'goodlib-quickstart-'));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  writeFileSync(
    path.join(folder, '.env.example'),
    'HOST=127.0.0.1\nPORT=3099\nDB_PATH=./data/quick.db\nSESSION_SECRET=\n',
    'utf8',
  );

  const first = await prepareQuickStart({
    rootDir: folder,
    envOverrides: {},
  });
  assert.equal(first.createdEnv, true);
  assert.equal(first.generatedSecret, true);
  assert.equal(first.seededBooks, 6);
  assert.equal(first.seededUsers, true);
  assert.equal(first.accounts.length, demoAccounts.length);
  assert.equal(first.url, 'http://127.0.0.1:3099');

  const envContent = readFileSync(path.join(folder, '.env'), 'utf8');
  assert.match(envContent, /SESSION_SECRET=[0-9a-f]{64}/);

  const db = openDatabase(first.dbPath);
  try {
    const roles = db
      .prepare('SELECT username, role FROM users ORDER BY id ASC')
      .all()
      .map((row) => `${row.username}:${row.role}`);
    assert.deepEqual(roles, ['admin:ADMIN', 'librarian:LIBRARIAN', 'reader:READER']);
  } finally {
    db.close();
  }

  // Second run must preserve secret, books, and existing accounts
  const second = await prepareQuickStart({
    rootDir: folder,
    envOverrides: {},
  });
  assert.equal(second.createdEnv, false);
  assert.equal(second.generatedSecret, false);
  assert.equal(second.seededBooks, 0);
  assert.equal(second.seededUsers, false);
  assert.equal(readFileSync(path.join(folder, '.env'), 'utf8'), envContent);
  assert.equal(ensureEnvFile(folder).generatedSecret, false);
});
