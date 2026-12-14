export function userRepository(db) {
  const selectAllUsers = db.prepare(`
    SELECT u.id, u.username, u.role, u.is_active, u.reader_id, u.created_at, u.updated_at,
           r.code AS reader_code, r.full_name AS reader_name, r.is_active AS reader_active
    FROM users AS u
    LEFT JOIN readers AS r ON r.id = u.reader_id
    ORDER BY u.id ASC
  `);
  const selectAvailableReaders = db.prepare(`
    SELECT r.id, r.code, r.full_name
    FROM readers AS r
    WHERE r.is_active = 1
      AND NOT EXISTS (SELECT 1 FROM users AS u WHERE u.reader_id = r.id)
    ORDER BY r.code ASC
  `);
  const selectById = db.prepare(`
    SELECT u.id, u.username, u.role, u.is_active, u.reader_id, u.created_at, u.updated_at,
           r.code AS reader_code, r.full_name AS reader_name
    FROM users AS u
    LEFT JOIN readers AS r ON r.id = u.reader_id
    WHERE u.id = ?
  `);
  const selectReaderByCode = db.prepare(
    'SELECT id, code, full_name, is_active FROM readers WHERE code = ?',
  );
  const selectActiveAdminCount = db.prepare(
    "SELECT COUNT(*) AS count FROM users WHERE role = 'ADMIN' AND is_active = 1",
  );
  const updateActiveStatus = db.prepare(
    'UPDATE users SET is_active = ?, updated_at = ? WHERE id = ?',
  );
  const deleteUserSessions = db.prepare(
    "DELETE FROM sessions WHERE json_extract(data, '$.userId') = ?",
  );

  return {
    listUsers: () => selectAllUsers.all(),
    listAvailableReaders: () => selectAvailableReaders.all(),
    findById: (id) => selectById.get(id),
    findReaderByCode: (code) => selectReaderByCode.get(code),
    countActiveAdmins: () => selectActiveAdminCount.get().count,
    setActive: (id, isActive, timestamp) => updateActiveStatus.run(isActive ? 1 : 0, timestamp, id),
    revokeSessions: (userId) => deleteUserSessions.run(userId),
  };
}
