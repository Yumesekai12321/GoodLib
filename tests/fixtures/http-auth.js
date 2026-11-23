import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { openDatabase } from '../../src/db/connection.js';
import { migrate } from '../../src/db/migrate.js';
import { provisionUser } from '../../src/services/authService.js';

export function testSessionEnvironment() {
  return {
    NODE_ENV: 'test',
    SESSION_SECRET: randomBytes(32).toString('hex'),
    SESSION_SECURE_COOKIE: 'false',
    TRUST_LOOPBACK_PROXY: 'false',
  };
}

export async function provisionHttpAccount(filename) {
  const credentials = { username: 'fixture', password: randomBytes(24).toString('hex') };
  const db = openDatabase(filename);
  try {
    migrate(db);
    await provisionUser(db, { ...credentials, role: 'LIBRARIAN' });
    return credentials;
  } finally {
    db.close();
  }
}

export function createHttpClient(baseURL) {
  let cookie = '';
  let csrf;
  const tokenFrom = (html) => {
    const token = html.match(/name="_csrf"\s+value="([0-9a-f]+)"/)?.[1];
    assert.ok(token, 'Expected a CSRF token in the rendered form.');
    return token;
  };
  async function request(route, values) {
    const response = await fetch(baseURL + route, {
      headers: cookie ? { cookie } : {},
      ...(values && { method: 'POST', body: new URLSearchParams({ ...values, _csrf: csrf }) }),
      redirect: 'manual',
      signal: AbortSignal.timeout(10000),
    });
    const setCookie = response.headers
      .getSetCookie()
      .filter((header) => header.startsWith('goodlib.sid='))
      .at(-1);
    if (setCookie) cookie = setCookie.split(';', 1)[0];
    return response;
  }

  return {
    request,
    async login(credentials) {
      const login = await request('/login');
      assert.equal(login.status, 200);
      csrf = tokenFrom(await login.text());
      const response = await request('/login', credentials);
      assert.equal(response.status, 303);
      assert.equal(response.headers.get('location'), '/books');
      await response.text();
      const form = await request('/books/new');
      assert.equal(form.status, 200);
      csrf = tokenFrom(await form.text());
    },
  };
}
