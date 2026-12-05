import { DomainError, notFound } from '../utils/errors.js';
import { openLoanCount } from '../repositories/inventoryRepository.js';
import { countActiveBookReservations } from '../repositories/reservationRepository.js';

export function archiveBook(db, repository, copies, id, clock) {
  db.transaction(() => {
    if (!repository.findActive(id)) throw notFound();
    if (openLoanCount(db, id) > 0)
      throw new DomainError('Không thể xóa mềm sách còn cuốn chưa trả.');
    const now = clock().toISOString();
    if (countActiveBookReservations(db, id, now) > 0)
      throw new DomainError(
        'Không thể xóa mềm đầu sách đang được đặt giữ. Hãy xử lý các lượt đặt mượn trước.',
      );
    copies.archiveForBook(id, now);
    repository.archive(id, now);
  }).immediate();
}
