import { borrowableBookQuantitySql } from './reservationRepository.js';

export function searchActiveBooks(db, query, isbn, page, now, pageSize = 10) {
  // instr treats % and _ literally. Vietnamese case folding happens in application code.
  const isbnMatch =
    isbn.length === 13
      ? 'id IN (SELECT id FROM books WHERE is_active=1 AND isbn=@isbn)'
      : "(@isbn != '' AND instr(isbn, @isbn) > 0)";
  const where = `is_active = 1 AND (instr(lower(code), @q) > 0 OR instr(title_search, @q) > 0
    OR instr(author_search, @q) > 0 OR ${isbnMatch})`;
  const total = db
    .prepare(`SELECT count(*) AS count FROM books WHERE ${where}`)
    .get({ q: query, isbn }).count;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const currentPage = Math.min(page, pages);
  const books = db
    .prepare(
      `SELECT books.*, ${borrowableBookQuantitySql} AS borrowable_quantity
      FROM books WHERE ${where} ORDER BY id DESC LIMIT @limit OFFSET @offset`,
    )
    .all({ q: query, isbn, now, limit: pageSize, offset: (currentPage - 1) * pageSize });
  return { books, pagination: { page: currentPage, pages, total, pageSize } };
}
