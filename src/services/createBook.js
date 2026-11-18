import { normalizeIsbn, normalizeSearch } from '../utils/normalize.js';
import { DomainError } from '../utils/errors.js';
import { assertBookCopyLimit } from './bookCopyService.js';

export function createBook(db, repository, copies, values) {
  assertBookCopyLimit(values.total_quantity);
  return db
    .transaction(() => {
      if (repository.findCode(values.code))
        throw new DomainError('Mã sách đã tồn tại, kể cả sách đã xóa mềm.', 409, 'code');
      const now = new Date().toISOString();
      const id = repository.insert({
        ...values,
        title_search: normalizeSearch(values.title),
        author_search: normalizeSearch(values.author),
        isbn: normalizeIsbn(values.isbn ?? ''),
        available_quantity: values.total_quantity,
        created_at: now,
        updated_at: now,
      });
      if (values.total_quantity > 0) copies.generate(id, values.total_quantity, now);
      return id;
    })
    .immediate();
}
