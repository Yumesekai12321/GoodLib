import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import express from 'express';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { projectRoot } from '../../src/config/paths.js';
import { openDatabase } from '../../src/db/connection.js';
import { migrate } from '../../src/db/migrate.js';
import { createAuth } from '../../src/middleware/auth.js';
import { errorHandler } from '../../src/middleware/errorHandler.js';
import { provisionUser } from '../../src/services/authService.js';

function fixture(t, makeApp = createApp) {
  const folder = mkdtempSync(path.join(tmpdir(), 'goodlib-auth-'));
  const filename = path.join(folder, 'auth.db');
  let db = openDatabase(filename);
  const options = { sessionSecret: randomBytes(32).toString('hex') };
  migrate(db);
  t.after(() => {
    db.close();
    rmSync(folder, { recursive: true, force: true });
  });
  return {
    db,
    filename,
    app: makeApp(db, options),
    reopenApp() {
      db.close();
      db = openDatabase(filename);
      return makeApp(db, options);
    },
  };
}

test('guest cannot read the catalog or post a book', async (t) => {
  const { db, app } = fixture(t);
  await request(app).get('/books').expect(302).expect('Location', '/login');
  await request(app)
    .post('/books')
    .type('form')
    .send({ code: 'BLOCKED', title: 'Không được thêm', total_quantity: '1' })
    .expect(403);
  assert.equal(db.prepare('SELECT COUNT(*) AS count FROM books').get().count, 0);
});

test('login form creates a session with a CSRF token and private cache policy', async (t) => {
  const { app } = fixture(t);
  const result = await request(app).get('/login').expect(200).expect('Cache-Control', 'no-store');
  assert.match(result.text, /name="_csrf" value="[0-9a-f]{64}"/);
  assert.match(result.headers['set-cookie'][0], /HttpOnly/);
  assert.match(result.headers['set-cookie'][0], /SameSite=Lax/);
});

test('secure session cookies are sent over HTTPS recognized by a trusted proxy', async (t) => {
  const { app } = fixture(t, (db, options) =>
    createApp(db, { ...options, secureCookies: true, trustLoopbackProxy: true }),
  );
  const plain = await request(app).get('/login').expect(200);
  assert.equal(plain.headers['set-cookie'], undefined);
  const secure = await request(app).get('/login').set('X-Forwarded-Proto', 'https').expect(200);
  assert.match(secure.headers['set-cookie'][0], /; Secure/);
});

test('a login without a CSRF token is rejected before checking credentials', async (t) => {
  const { app } = fixture(t);
  await request(app)
    .post('/login')
    .type('form')
    .send({ username: 'staff', password: 'a test password' })
    .expect(403);
});

function cookie(result) {
  return result.headers['set-cookie'][0].split(';')[0];
}

function token(result) {
  const match = result.text.match(/name="_csrf" value="([0-9a-f]{64})"/);
  assert.ok(match, 'response should contain a CSRF token');
  return match[1];
}

const credentials = { username: 'staff', password: 'a test password', role: 'LIBRARIAN' };

async function logIn(app, values = credentials) {
  const form = await request(app).get('/login').expect(200);
  const loggedIn = await request(app)
    .post('/login')
    .set('Cookie', cookie(form))
    .type('form')
    .send({ username: values.username, password: values.password, _csrf: token(form) })
    .expect(303)
    .expect('Location', '/books');
  return { form, loggedIn };
}

test('login rotates the session and a previous session cannot read the catalog', async (t) => {
  const { db, app } = fixture(t);
  await provisionUser(db, credentials);
  const { form, loggedIn } = await logIn(app);
  assert.notEqual(cookie(loggedIn), cookie(form));
  await request(app).get('/books').set('Cookie', cookie(form)).expect(302);
  await request(app).get('/books').set('Cookie', cookie(loggedIn)).expect(200);
});

test('the signed-in session survives reopening SQLite, until it is explicitly logged out', async (t) => {
  const { db, app, reopenApp } = fixture(t);
  await provisionUser(db, credentials);
  const { loggedIn } = await logIn(app);
  const restarted = reopenApp();
  const page = await request(restarted).get('/books').set('Cookie', cookie(loggedIn)).expect(200);
  await request(restarted).post('/logout').set('Cookie', cookie(loggedIn)).expect(403);
  await request(restarted)
    .post('/logout')
    .set('Cookie', cookie(loggedIn))
    .type('form')
    .send({ _csrf: token(page) })
    .expect(303)
    .expect('Location', '/login');
  await request(restarted).get('/books').set('Cookie', cookie(loggedIn)).expect(302);
});

test('SQLite expiration revokes access even when the client still sends the session cookie', async (t) => {
  const { db, app } = fixture(t);
  await provisionUser(db, credentials);
  const { loggedIn } = await logIn(app);
  assert.equal(db.prepare('UPDATE sessions SET expires_at = ?').run(Date.now() - 1).changes, 1);
  await request(app)
    .get('/books')
    .set('Cookie', cookie(loggedIn))
    .expect(302)
    .expect('Location', '/login');
});

test('a prior login token cannot authorize a book mutation', async (t) => {
  const { db, app } = fixture(t);
  await provisionUser(db, credentials);
  const { form, loggedIn } = await logIn(app);
  const data = { code: 'CSRF', title: 'Kiểm tra CSRF', total_quantity: '1' };
  await request(app)
    .post('/books')
    .set('Cookie', cookie(loggedIn))
    .type('form')
    .send({ ...data, _csrf: token(form) })
    .expect(403);
  assert.equal(db.prepare('SELECT COUNT(*) AS count FROM books').get().count, 0);
  const page = await request(app).get('/books/new').set('Cookie', cookie(loggedIn)).expect(200);
  await request(app)
    .post('/books')
    .set('Cookie', cookie(loggedIn))
    .type('form')
    .send({ ...data, _csrf: token(page) })
    .expect(303);
  assert.equal(db.prepare('SELECT COUNT(*) AS count FROM books').get().count, 1);
});

test('the same failed login returns 401 before the persistent limit returns 429', async (t) => {
  const { db, app, reopenApp } = fixture(t);
  await provisionUser(db, credentials);
  const form = await request(app).get('/login').expect(200);
  const attempt = (application, username = credentials.username) =>
    request(application)
      .post('/login')
      .set('Cookie', cookie(form))
      .type('form')
      .send({ username, password: 'invalid password', _csrf: token(form) });
  const unknown = await attempt(app, 'unknown').expect(401);
  const known = await attempt(app).expect(401);
  const invalidMessage = /<p role="alert">([^<]+)<\/p>/;
  assert.ok(unknown.text.match(invalidMessage)?.[1]);
  assert.equal(known.text.match(invalidMessage)?.[1], unknown.text.match(invalidMessage)?.[1]);
  for (let index = 0; index < 4; index++) await attempt(app).expect(401);
  await attempt(reopenApp()).expect(429).expect('Retry-After', /^\d+$/);
});

test('role checks use the current account role and reject an inactive session', async (t) => {
  const { db, app } = fixture(t, (database, options) => {
    const isolated = express();
    isolated.set('view engine', 'ejs');
    isolated.set('views', path.join(projectRoot, 'src/views'));
    const auth = createAuth(database, options);
    isolated.use(express.urlencoded({ extended: false }), auth.session, auth.csrf, auth.routes);
    isolated.get('/admin-area', auth.requireRoles('ADMIN'), (_req, res) => res.sendStatus(200));
    isolated.use(errorHandler);
    return isolated;
  });
  const staff = await provisionUser(db, credentials);
  const { loggedIn } = await logIn(app);
  const adminPage = () => request(app).get('/admin-area').set('Cookie', cookie(loggedIn));
  await adminPage().expect(403);
  db.prepare("UPDATE users SET role = 'ADMIN' WHERE id = ?").run(staff.id);
  await adminPage().expect(200);
  db.prepare('UPDATE users SET is_active = 0 WHERE id = ?').run(staff.id);
  await adminPage().expect(302).expect('Location', '/login');
});

test('password byte limits prevent bcrypt from accepting a truncated login', async (t) => {
  const { db, app } = fixture(t);
  const password = 'ệ'.repeat(24);
  assert.equal(Buffer.byteLength(password), 72);
  await assert.rejects(provisionUser(db, { ...credentials, password: `${password}x` }), {
    status: 422,
  });
  await provisionUser(db, { ...credentials, password });
  await logIn(app, { ...credentials, password });
  const second = await request(app).get('/login').expect(200);
  await request(app)
    .post('/login')
    .set('Cookie', cookie(second))
    .type('form')
    .send({ username: credentials.username, password: `${password}x`, _csrf: token(second) })
    .expect(401);
});

test('provisioning takes a password from stdin and stores a bcrypt hash', (t) => {
  const { db, filename } = fixture(t);
  assert.equal(db.prepare('SELECT COUNT(*) AS count FROM users').get().count, 0);
  const result = spawnSync(process.execPath, ['scripts/create-user.js', 'CLI.Admin', 'ADMIN'], {
    cwd: projectRoot,
    encoding: 'utf8',
    env: { ...process.env, DB_PATH: filename },
    input: `${credentials.password}\n`,
  });
  assert.equal(result.status, 0, result.stderr);
  assert.ok(!result.stdout.includes(credentials.password));
  const user = db.prepare('SELECT username, role, password_hash FROM users').get();
  assert.equal(user.username, 'cli.admin');
  assert.equal(user.role, 'ADMIN');
  assert.match(user.password_hash, /^\$2b\$12\$/);
});
