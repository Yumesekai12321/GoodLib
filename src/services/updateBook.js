import { normalizeIsbn, normalizeSearch } from '../utils/normalize.js';
import { DomainError, notFound } from '../utils/errors.js';
import { openLoanCount } from '../repositories/inventoryRepository.js';
import { assertBookCopyLimit } from './bookCopyService.js';

export function updateBook(db, repository, copies, id, values) {
  assertBookCopyLimit(values.total_quantity);
  db.transaction(() => {
    const book = repository.findActive(id);
    if (!book) throw notFound();
    const existing = repository.findCode(values.code);
    if (existing && existing.id !== id)
      throw new DomainError('Mã sách đã tồn tại, kể cả sách đã xóa mềm.', 409, 'code');
    const outstanding = openLoanCount(db, id);
    if (values.total_quantity < outstanding)
      throw new DomainError(
        `Tổng không được thấp hơn ${outstanding} cuốn chưa trả.`,
        409,
        'total_quantity',
      );
    const now = new Date().toISOString();
    const difference = values.total_quantity - copies.count(id);
    if (difference > 0) copies.generate(id, difference, now);
    if (difference < 0 && copies.archiveAvailable(id, -difference, now).changes !== -difference)
      throw new DomainError('Không đủ cuốn có thể xóa mềm.', 409, 'total_quantity');
    repository.update({
      ...values,
      id,
      title_search: normalizeSearch(values.title),
      author_search: normalizeSearch(values.author),
      isbn: normalizeIsbn(values.isbn ?? book.isbn),
      available_quantity: values.total_quantity - outstanding,
      updated_at: now,
    });
  }).immediate();
}
