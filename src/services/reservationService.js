import { loanRepository } from '../repositories/loanRepository.js';
import { reservationRepository } from '../repositories/reservationRepository.js';
import { loanService } from './loanService.js';
import { policyService } from './policyService.js';
import { libraryDate } from '../utils/date.js';
import { DomainError } from '../utils/errors.js';

const normalizeCode = (code) => (typeof code === 'string' ? code.trim().toUpperCase() : '');

export function reservationService(db, { clock = () => new Date() } = {}) {
  const repo = reservationRepository(db);
  const loansRepo = loanRepository(db);
  const policies = policyService(db, { clock });
  const loans = loanService(db, { clock });

  const reserve = db.transaction(({ readerId, bookId }) => {
    const instant = clock();
    const now = instant.toISOString();
    const today = libraryDate(instant);
    repo.expireOverdue(now);

    const patron = repo.findReader(readerId);
    if (!patron) throw new DomainError('Không tìm thấy độc giả.', 404);
    if (!patron.is_active) throw new DomainError('Độc giả đã được lưu trữ.', 409);

    const book = repo.findBook(bookId);
    if (!book) throw new DomainError('Không tìm thấy sách.', 404);
    if (!book.is_active) throw new DomainError('Sách đã được lưu trữ.', 409);

    if (loansRepo.isReaderOverdue(readerId, today)) {
      throw new DomainError(
        'Bạn đọc đang có sách quá hạn. Hãy trả sách trước khi đặt mượn thêm.',
        409,
      );
    }

    const policy = policies.get();
    const usedSlots = loansRepo.countOpen(readerId) + repo.countPendingForReader(readerId);
    if (usedSlots >= policy.max_open_loans) {
      throw new DomainError(
        `Đã đạt giới hạn tối đa ${policy.max_open_loans} bản đang mượn hoặc đang đặt giữ.`,
        409,
      );
    }

    const freeForHold = book.available_quantity - repo.countPendingForBook(bookId);
    if (freeForHold <= 0) {
      throw new DomainError('Đầu sách hiện đã hết bản khả dụng để đặt giữ.', 409);
    }

    const expiresAt = new Date(
      instant.getTime() + policy.reservation_hold_hours * 3_600_000,
    ).toISOString();
    try {
      const id = repo.insert({
        readerId,
        bookId,
        requestedAt: now,
        expiresAt,
        now,
      });
      return repo.get(id);
    } catch (error) {
      if (error.code === 'SQLITE_CONSTRAINT_UNIQUE') {
        throw new DomainError('Bạn đã có yêu cầu đặt mượn đang chờ cho đầu sách này.', 409);
      }
      throw error;
    }
  }).immediate;

  const cancelByReader = db.transaction(({ reservationId, readerId }) => {
    const now = clock().toISOString();
    repo.expireOverdue(now);
    const existing = repo.get(reservationId);
    if (!existing || existing.reader_id !== readerId) {
      throw new DomainError('Không tìm thấy yêu cầu đặt mượn.', 404);
    }
    if (existing.status === 'EXPIRED') {
      throw new DomainError('Yêu cầu đặt mượn đã hết hạn.', 409);
    }
    if (existing.status !== 'PENDING') {
      throw new DomainError('Chỉ có thể hủy yêu cầu đang chờ xác nhận.', 409);
    }
    if (repo.cancel({ id: reservationId, readerId, now }).changes !== 1) {
      throw new DomainError('Không thể hủy yêu cầu đặt mượn.', 409);
    }
  }).immediate;

  const confirm = db.transaction(({ reservationId, copyCode = '', actorUserId = null }) => {
    const now = clock().toISOString();
    repo.expireOverdue(now);
    const existing = repo.get(reservationId);
    if (!existing) throw new DomainError('Không tìm thấy yêu cầu đặt mượn.', 404);
    if (existing.status === 'EXPIRED') {
      throw new DomainError('Yêu cầu đặt mượn đã hết hạn và không thể xác nhận.', 409);
    }
    if (existing.status !== 'PENDING') {
      throw new DomainError('Yêu cầu đặt mượn không ở trạng thái chờ xác nhận.', 409);
    }

    const normalizedCopy = normalizeCode(copyCode);
    let borrowed;
    if (normalizedCopy) {
      const copy = repo.copyByCode(normalizedCopy);
      if (!copy)
        throw new DomainError(`Không tìm thấy bản sách mã ${normalizedCopy}.`, 404, 'copyCode');
      if (copy.book_id !== existing.book_id) {
        throw new DomainError(
          'Mã vạch bản sách không thuộc đầu sách đã đặt mượn.',
          409,
          'copyCode',
        );
      }
      borrowed = loans.borrow({
        readerCode: existing.reader_code,
        copyCode: normalizedCopy,
        actorUserId,
      });
    } else {
      borrowed = loans.borrow({
        readerId: existing.reader_id,
        bookId: existing.book_id,
        actorUserId,
      });
    }

    if (
      repo.confirm({
        id: reservationId,
        loanId: borrowed.id,
        actorUserId,
        now,
      }).changes !== 1
    ) {
      throw new DomainError('Không thể cập nhật trạng thái đặt mượn.', 409);
    }
    return { reservationId, loanId: borrowed.id };
  }).immediate;

  const reject = db.transaction(({ reservationId, actorUserId = null }) => {
    const now = clock().toISOString();
    repo.expireOverdue(now);
    const existing = repo.get(reservationId);
    if (!existing) throw new DomainError('Không tìm thấy yêu cầu đặt mượn.', 404);
    if (existing.status === 'EXPIRED') {
      throw new DomainError('Yêu cầu đặt mượn đã tự động hết hạn.', 409);
    }
    if (existing.status !== 'PENDING') {
      throw new DomainError('Chỉ có thể từ chối yêu cầu đang chờ xác nhận.', 409);
    }
    if (repo.reject({ id: reservationId, actorUserId, now }).changes !== 1) {
      throw new DomainError('Không thể từ chối yêu cầu đặt mượn.', 409);
    }
  }).immediate;

  const get = db.transaction((id) => {
    repo.expireOverdue(clock().toISOString());
    const reservation = repo.get(id);
    if (!reservation) throw new DomainError('Không tìm thấy yêu cầu đặt mượn.', 404);
    return reservation;
  });

  const list = db.transaction(({ status = 'all', readerId = null, page = 1 } = {}) => {
    repo.expireOverdue(clock().toISOString());
    return repo.list({ status, readerId, page, pageSize: 10 });
  });

  const catalogState = db.transaction((readerId, bookIds) => {
    repo.expireOverdue(clock().toISOString());
    return {
      pendingBookIds: repo.pendingBookIdsForReader(readerId),
      pendingCounts: repo.pendingCountsForBooks(bookIds),
      policy: policies.get(),
    };
  });

  return {
    reserve,
    cancelByReader,
    confirm,
    reject,
    get,
    list,
    catalogState,
  };
}
