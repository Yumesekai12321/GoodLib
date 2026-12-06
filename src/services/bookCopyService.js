import { maxBookCopies } from '../config/catalogPolicy.js';
import { bookCopyRepository } from '../repositories/bookCopyRepository.js';
import { bookRepository } from '../repositories/bookRepository.js';
import { openLoanCount } from '../repositories/inventoryRepository.js';
import { countActiveBookReservations } from '../repositories/reservationRepository.js';
import { DomainError, notFound } from '../utils/errors.js';

export function assertBookCopyLimit(total) {
  if (total > maxBookCopies)
    throw new DomainError(`Mỗi đầu sách có tối đa ${maxBookCopies} cuốn.`, 422, 'total_quantity');
}

export function bookCopyService(db, { clock = () => new Date() } = {}) {
  const books = bookRepository(db);
  const copies = bookCopyRepository(db);

  function getBook(bookId) {
    const book = books.findActive(bookId);
    if (!book) throw notFound();
    return book;
  }

  function getCopy(bookId, id) {
    const book = getBook(bookId);
    const copy = copies.findActive(bookId, id);
    if (!copy) throw new DomainError('Không tìm thấy cuốn sách đang hoạt động.', 404);
    return { book, copy };
  }

  function assertUniqueCode(code, id) {
    const found = copies.findCode(code);
    if (found && found.id !== id)
      throw new DomainError('Mã cuốn đã tồn tại, kể cả cuốn đã xóa mềm.', 409, 'code');
  }

  function updateStock(bookId, total, now) {
    const available = total - openLoanCount(db, bookId);
    if (available < 0) throw new DomainError('Tổng số cuốn không thể thấp hơn số cuốn chưa trả.');
    books.updateStock(bookId, total, available, now);
  }

  return {
    getBook,
    getCopy,
    list(bookId, requestedPage) {
      const book = getBook(bookId);
      const pageSize = 20;
      const pages = Math.max(1, Math.ceil(book.total_quantity / pageSize));
      const page = Math.min(requestedPage, pages);
      return { book, copies: copies.list(bookId, pageSize, (page - 1) * pageSize), page, pages };
    },
    create(bookId, { code }) {
      db.transaction(() => {
        getBook(bookId);
        const total = copies.count(bookId) + 1;
        assertBookCopyLimit(total);
        assertUniqueCode(code);
        const now = new Date().toISOString();
        copies.insert(bookId, code, now);
        updateStock(bookId, total, now);
      }).immediate();
    },
    update(bookId, id, { code }) {
      db.transaction(() => {
        const { copy } = getCopy(bookId, id);
        if (copy.on_loan)
          throw new DomainError('Không thể đổi mã vạch khi cuốn sách đang được mượn.', 409, 'code');
        assertUniqueCode(code, id);
        copies.update(id, code, new Date().toISOString());
      }).immediate();
    },
    archive(bookId, id) {
      db.transaction(() => {
        const { book, copy } = getCopy(bookId, id);
        if (copy.on_loan) throw new DomainError('Không thể xóa mềm cuốn sách chưa trả.');
        const now = clock().toISOString();
        if (book.available_quantity - 1 < countActiveBookReservations(db, bookId, now)) {
          throw new DomainError(
            'Không thể xóa mềm cuốn sách vì số cuốn còn lại không đủ cho các lượt đặt giữ.',
          );
        }
        copies.archive(id, now);
        updateStock(bookId, copies.count(bookId), now);
      }).immediate();
    },
  };
}
