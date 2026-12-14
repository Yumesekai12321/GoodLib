export function authRepository(db) {
  const insertUser = db.prepare(`
    INSERT INTO users (username, password_hash, role, reader_id, created_at, updated_at)
    VALUES (@username, @passwordHash, @role, @readerId, @timestamp, @timestamp)
    RETURNING id, username, role
  `);
  const readerByCode = db.prepare('SELECT id, is_active FROM readers WHERE code = ?');
  const insertReader = db.prepare(`
    INSERT INTO readers (code, full_name, name_search, email, phone, created_at, updated_at)
    VALUES (@code, @fullName, @nameSearch, @email, @phone, @timestamp, @timestamp)
    RETURNING id
  `);
  const linkedAccount = db.prepare('SELECT 1 FROM users WHERE reader_id = ?');
  const activeAccounts = `FROM users AS u
    LEFT JOIN readers AS r ON r.id = u.reader_id
    WHERE u.is_active = 1 AND (u.role <> 'READER' OR r.is_active = 1)`;
  const loginUser = db.prepare(`
    SELECT u.id, u.username, u.role, u.password_hash ${activeAccounts} AND u.username = ?
  `);
  const activeUser = db.prepare(`
    SELECT u.id, u.username, u.role, u.reader_id ${activeAccounts} AND u.id = ?
  `);
  const deleteExpiredAttempts = db.prepare('DELETE FROM login_attempts WHERE expires_at <= ?');
  const findAttempts = db.prepare(
    'SELECT attempts, expires_at FROM login_attempts WHERE bucket = ?',
  );
  const addAttempt = db.prepare(`
    INSERT INTO login_attempts (bucket, attempts, expires_at) VALUES (?, 1, ?)
    ON CONFLICT(bucket) DO UPDATE SET attempts = attempts + 1
  `);
  const clearAttempts = db.prepare('DELETE FROM login_attempts WHERE bucket = ?');

  return {
    createUser: (values) => insertUser.get(values),
    findReaderByCode: (code) => readerByCode.get(code),
    createReader: (values) => insertReader.get(values).id,
    hasLinkedAccount: (readerId) => Boolean(linkedAccount.get(readerId)),
    findLoginUser: (username) => loginUser.get(username),
    findActiveUser: (id) => activeUser.get(id),
    removeExpiredAttempts: (now) => deleteExpiredAttempts.run(now),
    findAttempts: (bucket) => findAttempts.get(bucket),
    addAttempt: (bucket, expiresAt) => addAttempt.run(bucket, expiresAt),
    clearAttempts: (bucket) => clearAttempts.run(bucket),
  };
}

export function sessionRepository(db) {
  const find = db.prepare('SELECT data FROM sessions WHERE id = ? AND expires_at > ?');
  const upsert = db.prepare(`
    INSERT INTO sessions (id, data, expires_at) VALUES (?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET data = excluded.data, expires_at = excluded.expires_at
  `);
  const deleteExpired = db.prepare('DELETE FROM sessions WHERE expires_at <= ?');
  const remove = db.prepare('DELETE FROM sessions WHERE id = ?');

  return {
    find: (id, now) => find.get(id, now)?.data,
    upsert: (id, data, expiresAt) => upsert.run(id, data, expiresAt),
    removeExpired: (now) => deleteExpired.run(now),
    remove: (id) => remove.run(id),
  };
}
