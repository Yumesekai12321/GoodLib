import { bookRepository } from '../repositories/bookRepository.js';
import { bookCopyRepository } from '../repositories/bookCopyRepository.js';
import { searchActiveBooks } from '../repositories/bookSearchRepository.js';
import { normalizeIsbn, normalizeSearch } from '../utils/normalize.js';
import { notFound } from '../utils/errors.js';
import { createBook } from './createBook.js';
import { updateBook } from './updateBook.js';
import { archiveBook } from './archiveBook.js';

export function bookService(db, { clock = () => new Date() } = {}) {
  const repository = bookRepository(db);
  const copies = bookCopyRepository(db);
  return {
    get(id) {
      const book = repository.findActive(id);
      if (!book) throw notFound();
      return book;
    },
    list: (query, page) =>
      searchActiveBooks(
        db,
        normalizeSearch(query),
        normalizeIsbn(query),
        page,
        clock().toISOString(),
      ),
    create: (values) => createBook(db, repository, copies, values),
    update: (id, values, version) => updateBook(db, repository, copies, id, values, clock, version),
    archive: (id) => archiveBook(db, repository, copies, id, clock),
  };
}
