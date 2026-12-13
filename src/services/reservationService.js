import { loanRepository } from '../repositories/loanRepository.js';
import {
  countActiveBookReservations,
  countActiveReaderReservations,
  reservationRepository,
} from '../repositories/reservationRepository.js';
import { loanService } from './loanService.js';
import { policyService } from './policyService.js';
import { libraryDate } from '../utils/date.js';
import { DomainError } from '../utils/errors.js';

export function reservationService(db, { clock = () => new Date(), eventBus = null } = {}) {
  const repo = reservationRepository(db);
  const loansRepo = loanRepository(db);
  const policies = policyService(db, { clock });
  const loans = loanService(db, { clock, eventBus });

  const commitReserve = db.transaction(({ readerId, bookId }) => {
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
    const usedSlots =
      loansRepo.countOpen(readerId) + countActiveReaderReservations(db, readerId, now);
    if (usedSlots >= policy.max_open_loans) {
      throw new DomainError(
        `Đã đạt giới hạn tối đa ${policy.max_open_loans} bản đang mượn hoặc đang đặt giữ.`,
        409,
      );
    }

    const freeForHold = book.available_quantity - countActiveBookReservations(db, bookId, now);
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

  const commitCancelByReader = db.transaction(({ reservationId, readerId }) => {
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

  const commitReject = db.transaction(({ reservationId, actorUserId = null }) => {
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

  function reserve(input) {
    const created = commitReserve(input);
    eventBus?.publish('reservation.created', {
      reservationId: created.id,
      readerId: created.reader_id,
      bookId: created.book_id,
      expiresAt: created.expires_at,
    });
    return created;
  }

  function cancelByReader(input) {
    commitCancelByReader(input);
    eventBus?.publish('reservation.cancelled', {
      reservationId: input.reservationId,
      readerId: input.readerId,
    });
  }

  function reject(input) {
    commitReject(input);
    eventBus?.publish('reservation.rejected', {
      reservationId: input.reservationId,
      actorUserId: input.actorUserId ?? null,
    });
  }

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

  const catalogState = db.transaction((readerId) => ({
    pendingBookIds: repo.pendingBookIdsForReader(readerId, clock().toISOString()),
    policy: policies.get(),
  }));

  return {
    reserve,
    cancelByReader,
    confirm: loans.confirmReservation,
    reject,
    get,
    list,
    catalogState,
  };
}
