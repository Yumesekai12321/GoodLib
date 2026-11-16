export function readerRepository(db) {
  const findActive = db.prepare('SELECT * FROM readers WHERE id = ? AND is_active = 1');
  const findCode = db.prepare('SELECT id FROM readers WHERE code = ?');
  const insert = db.prepare(`INSERT INTO readers
    (code, full_name, name_search, email, phone, created_at, updated_at)
    VALUES (@code, @full_name, @name_search, @email, @phone, @created_at, @updated_at)`);
  const update = db.prepare(`UPDATE readers
    SET code = @code, full_name = @full_name, name_search = @name_search,
        email = @email, phone = @phone, updated_at = @updated_at
    WHERE id = @id AND is_active = 1`);
  const archive = db.prepare('UPDATE readers SET is_active = 0, updated_at = ? WHERE id = ?');
  const hasOpenLoans = db.prepare(
    'SELECT 1 FROM loans WHERE reader_id = ? AND returned_on IS NULL LIMIT 1',
  );
  const searchFilter =
    'is_active = 1 AND (instr(lower(code), @query) > 0 OR instr(name_search, @query) > 0)';
  const count = db.prepare(`SELECT count(*) AS total FROM readers WHERE ${searchFilter}`);
  const search = db.prepare(`SELECT id, code, full_name, email, phone FROM readers
    WHERE ${searchFilter} ORDER BY id DESC LIMIT @limit OFFSET @offset`);

  return {
    findActive: (id) => findActive.get(id),
    findCode: (code) => findCode.get(code),
    insert: (reader) => Number(insert.run(reader).lastInsertRowid),
    update: (reader) => update.run(reader),
    archive: (id, timestamp) => archive.run(timestamp, id),
    hasOpenLoans: (id) => Boolean(hasOpenLoans.get(id)),
    count: (query) => count.get({ query }).total,
    search: (query, limit, offset) => search.all({ query, limit, offset }),
  };
}
