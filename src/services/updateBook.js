import { createHash } from 'node:crypto';
import { normalizeIsbn, normalizeSearch } from '../utils/normalize.js';
import { DomainError, notFound } from '../utils/errors.js';
import { openLoanCount } from '../repositories/inventoryRepository.js';
import { countActiveBookReservations } from '../repositories/reservationRepository.js';
import { assertBookCopyLimit } from './bookCopyService.js';

export function bookVersion(book) {
  const snapshot = [
    book.id,
    book.code,
    book.title,
    book.author,
    book.isbn,
    book.category,
    book.published_year,
    book.total_quantity,
    book.available_quantity,
    book.updated_at,
  ];
  return createHash('sha256').update(JSON.stringify(snapshot)).digest('hex');
}

export function updateBook(db, repository, copies, id, values, clock, expectedVersion) {
  assertBookCopyLimit(values.total_quantity);
  db.transaction(() => {
    const book = repository.findActive(id);
    if (!book) throw notFound();
    if (expectedVersion !== undefined && expectedVersion !== bookVersion(book))
      throw new DomainError(
        'Thông tin hoặc số lượng đã thay đổi. Hãy đối chiếu dữ liệu hiện tại trước khi lưu lại.',
        409,
        'bookVersion',
      );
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
    const now = clock().toISOString();
    const difference = values.total_quantity - copies.count(id);
    const remaining = values.total_quantity - outstanding;
    if (difference < 0 && remaining < countActiveBookReservations(db, id, now)) {
      throw new DomainError(
        'Không thể giảm tổng số cuốn xuống dưới số đang đặt giữ. Hãy xử lý các lượt đặt mượn trước.',
        409,
        'total_quantity',
      );
    }
    if (difference > 0) copies.generate(id, difference, now);
    if (difference < 0 && copies.archiveAvailable(id, -difference, now).changes !== -difference)
      throw new DomainError('Không đủ cuốn có thể xóa mềm.', 409, 'total_quantity');
    repository.update({
      ...values,
      id,
      title_search: normalizeSearch(values.title),
      author_search: normalizeSearch(values.author),
      isbn: normalizeIsbn(values.isbn ?? book.isbn),
      available_quantity: remaining,
      updated_at: now,
    });
  }).immediate();
}
