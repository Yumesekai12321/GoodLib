import { loanRepository } from '../repositories/loanRepository.js';
import {
  countActiveBookReservations,
  countActiveReaderReservations,
  reservationRepository,
} from '../repositories/reservationRepository.js';
import { policyService } from './policyService.js';
import { addCalendarDays, diffCalendarDays, libraryDate } from '../utils/date.js';
import { DomainError } from '../utils/errors.js';
import { calculateOverdueFine } from '../utils/fine.js';

const normalizeCode = (code) => (typeof code === 'string' ? code.trim().toUpperCase() : '');

export function loanService(db, { clock = () => new Date(), eventBus = null } = {}) {
  const repository = loanRepository(db);
  const reservations = reservationRepository(db);
  const policies = policyService(db, { clock });

  function reader(id) {
    const record = repository.findReader(id);
    if (!record) throw new DomainError('Không tìm thấy độc giả.', 404);
    return record;
  }

  function get(id) {
    const loan = repository.get(id);
    if (!loan) throw new DomainError('Không tìm thấy lượt mượn.', 404);
    return loan;
  }

  function availableCopy(bookId, code, field) {
    const scanned = code === null ? null : repository.copyByCode(code);
    if (code !== null && !scanned)
      throw new DomainError(`Không tìm thấy bản sách mã ${code}.`, 404, field);
    if (scanned && bookId !== undefined && scanned.book_id !== bookId)
      throw new DomainError('Mã vạch bản sách không thuộc đầu sách đã đặt mượn.', 409, field);
    const book = repository.findBook(scanned?.book_id ?? bookId);
    if (!book) throw new DomainError('Không tìm thấy sách.', 404, field);
    if (!book.is_active)
      throw new DomainError(`Đầu sách ${book.code} đã được lưu trữ.`, 409, field);
    if (scanned && (!scanned.is_active || scanned.in_use))
      throw new DomainError(`Bản sách ${code} hiện không sẵn để mượn.`, 409, field);
    const copy = scanned ?? repository.freeCopy(book.id);
    if (!copy) throw new DomainError('Sách đã hết bản có thể mượn.', 409, field);
    return {
      bookId: book.id,
      bookCode: book.code,
      copyId: copy.id,
      inStock: book.available_quantity,
    };
  }

  function previewCheckout(instant, policy) {
    const borrowed_on = libraryDate(instant);
    const due_on = addCalendarDays(borrowed_on, policy.loan_days);
    return { borrowed_on, due_on, checkoutPreview: `${borrowed_on}:${due_on}`, policy };
  }

  const checkout = db.transaction(
    ({
      readerId,
      readerCode,
      bookId,
      copyCodes = null,
      copyField,
      actorUserId = null,
      reservationId = null,
      checkoutPreview,
      operationId = null,
    }) => {
      const existing = operationId ? repository.findCheckout(operationId) : null;
      if (existing) {
        if (
          existing.actor_user_id !== actorUserId ||
          existing.reader_id !== readerId ||
          existing.book_id !== bookId
        )
          throw new DomainError(
            'Biểu mẫu này đã được dùng để lập phiếu khác. Hãy mở biểu mẫu mượn mới.',
            409,
            'operationId',
          );
        return {
          items: [
            {
              id: existing.id,
              availableQuantity: existing.available_quantity,
              existingSlipId: existing.slip_id,
            },
          ],
        };
      }
      const policy = policies.get();
      const instant = clock();
      const now = instant.toISOString();
      const current = previewCheckout(instant, policy);
      const { borrowed_on: borrowed, due_on: due } = current;
      if (checkoutPreview !== undefined && checkoutPreview !== current.checkoutPreview)
        throw new DomainError(
          'Ngày mượn hoặc hạn trả dự kiến đã thay đổi. Hãy xem ngày mới và xác nhận lại.',
          409,
          'checkoutPreview',
        );
      let reservation = null;
      if (reservationId !== null) {
        reservations.expireOverdue(now);
        reservation = reservations.get(reservationId);
        if (!reservation) throw new DomainError('Không tìm thấy yêu cầu đặt mượn.', 404);
        if (reservation.status === 'EXPIRED')
          throw new DomainError('Yêu cầu đặt mượn đã hết hạn và không thể xác nhận.', 409);
        if (reservation.status !== 'PENDING')
          throw new DomainError('Yêu cầu đặt mượn không ở trạng thái chờ xác nhận.', 409);
      }

      const readerField = readerCode === undefined ? 'readerId' : 'readerCode';
      const patron =
        readerCode === undefined
          ? repository.findReader(reservation?.reader_id ?? readerId)
          : repository.readerByCode(readerCode);
      if (!patron) throw new DomainError('Không tìm thấy độc giả.', 404, readerField);
      if (!patron.is_active) throw new DomainError('Độc giả đã được lưu trữ.', 409, readerField);
      const copies = copyCodes ?? [null];
      const selected = copies.map((code) =>
        availableCopy(reservation?.book_id ?? bookId, code, copyField),
      );
      const requestedByBook = new Map();
      for (const copy of selected) {
        const group = requestedByBook.get(copy.bookId) ?? {
          bookCode: copy.bookCode,
          requested: 0,
          inStock: copy.inStock,
        };
        group.requested += 1;
        requestedByBook.set(copy.bookId, group);
      }
      for (const [id, { bookCode, requested, inStock }] of requestedByBook) {
        if (requested > inStock)
          throw new DomainError('Sách đã hết bản có thể mượn.', 409, copyField);
        const reserved = countActiveBookReservations(db, id, now);
        // Confirmation uses the single slot already reserved by this request.
        const reservingForThisLoan = reservation?.book_id === id ? 1 : 0;
        if (requested > inStock - reserved + reservingForThisLoan)
          throw new DomainError(
            `Đầu sách ${bookCode} còn ${Math.max(0, inStock - reserved + reservingForThisLoan)} bản có thể mượn vì có lượt đặt giữ (cần ${requested} bản).`,
            409,
            copyField,
          );
      }

      if (!reservation) {
        const usedSlots =
          repository.countOpen(patron.id) + countActiveReaderReservations(db, patron.id, now);
        if (usedSlots + selected.length > policy.max_open_loans)
          throw new DomainError(
            `Độc giả được mượn tối đa ${policy.max_open_loans} bản chưa trả hoặc đang đặt giữ.`,
            409,
            readerField,
          );
      }
      if (repository.isReaderOverdue(patron.id, borrowed))
        throw new DomainError(
          'Độc giả còn sách quá hạn. Hãy trả sách trước khi mượn thêm.',
          409,
          readerField,
        );
      const slip = { readerId: patron.id, borrowed, actorUserId, now, operationId };
      const slipId = repository.insertSlip(slip);
      const items = selected.map((copy) => {
        const availableQuantity = repository.take({ bookId: copy.bookId, now });
        if (availableQuantity === undefined)
          throw new DomainError('Sách đã hết bản có thể mượn.', 409, copyField);
        const id = repository.insert({ ...slip, ...copy, slipId, due });
        repository.event({ loanId: id, type: 'BORROW', newDue: due, actorUserId, now });
        return { id, availableQuantity };
      });
      if (
        reservation &&
        reservations.confirm({ id: reservation.id, loanId: items[0].id, actorUserId, now })
          .changes !== 1
      ) {
        throw new DomainError('Không thể cập nhật trạng thái đặt mượn.', 409);
      }
      return { slipId, items };
    },
  ).immediate;

  function confirmReservation({ reservationId, copyCode = '', actorUserId }) {
    const code = normalizeCode(copyCode);
    const result = checkout({
      reservationId,
      copyCodes: code ? [code] : null,
      copyField: code ? 'copyCode' : 'bookId',
      actorUserId,
    });
    const [loan] = result.items;
    eventBus?.publish('loan.borrowed', {
      slipId: result.slipId,
      loanIds: [loan.id],
      actorUserId: actorUserId ?? null,
    });
    eventBus?.publish('reservation.confirmed', {
      reservationId,
      loanId: loan.id,
      actorUserId: actorUserId ?? null,
    });
    return { reservationId, loanId: loan.id };
  }

  function borrow({
    readerId,
    bookId,
    readerCode,
    copyCode,
    actorUserId,
    checkoutPreview,
    operationId,
  }) {
    if (readerCode !== undefined || copyCode !== undefined) {
      const result = checkout({
        readerCode: normalizeCode(readerCode),
        copyCodes: [normalizeCode(copyCode)],
        copyField: 'copyCode',
        actorUserId,
        checkoutPreview,
      });
      eventBus?.publish('loan.borrowed', {
        slipId: result.slipId,
        loanIds: result.items.map((item) => item.id),
        actorUserId: actorUserId ?? null,
      });
      return result.items[0];
    }
    const result = checkout({
      readerId,
      bookId,
      copyField: 'bookId',
      actorUserId,
      checkoutPreview,
      operationId,
    });
    if (!result.items[0]?.existingSlipId) {
      eventBus?.publish('loan.borrowed', {
        slipId: result.slipId,
        loanIds: result.items.map((item) => item.id),
        actorUserId: actorUserId ?? null,
      });
    }
    return result.items[0];
  }

  function borrowBatch({ readerCode, copyCodes, actorUserId, checkoutPreview }) {
    const policy = policies.get();
    const codes = Array.isArray(copyCodes) ? copyCodes.map(normalizeCode) : [];
    if (!codes.length || codes.length > policy.max_open_loans || codes.some((code) => !code))
      throw new DomainError(
        `Nhập từ 1 đến ${policy.max_open_loans} mã bản sách hợp lệ.`,
        422,
        'copyCodes',
      );
    const scanned = new Set();
    for (const code of codes) {
      if (scanned.has(code))
        throw new DomainError(
          `Mã bản ${code} bị trùng. Mỗi mã chỉ được nhập một lần.`,
          422,
          'copyCodes',
        );
      scanned.add(code);
    }
    const result = checkout({
      readerCode: normalizeCode(readerCode),
      copyCodes: codes,
      copyField: 'copyCodes',
      actorUserId,
      checkoutPreview,
    });
    eventBus?.publish('loan.borrowed', {
      slipId: result.slipId,
      loanIds: result.items.map((item) => item.id),
      actorUserId: actorUserId ?? null,
    });
    return result;
  }

  function enrichLoan(loan, today, policy) {
    if (loan.returned_on !== null) {
      return {
        ...loan,
        effective_days_late: loan.overdue_days ?? 0,
        estimated_fine: loan.fine_amount ?? 0,
      };
    }
    const { overdueDays, fineAmount } = calculateOverdueFine({
      dueOn: loan.due_on,
      asOfDate: today,
      finePerDay: policy.fine_per_day,
      maxFinePerLoan: policy.max_fine_per_loan,
    });
    return {
      ...loan,
      effective_days_late: overdueDays,
      estimated_fine: fineAmount,
    };
  }

  const getSlip = db.transaction((id) => {
    const slip = repository.getSlip(id);
    if (!slip) throw new DomainError('Không tìm thấy phiếu mượn.', 404);
    const today = libraryDate(clock());
    const policy = policies.get();
    const loans = repository.slipLoans(id).map((loan) => {
      const days_late =
        loan.returned_on === null && loan.due_on < today ? diffCalendarDays(loan.due_on, today) : 0;
      return enrichLoan({ ...loan, days_late }, today, policy);
    });
    return { slip, loans, today, policy };
  });

  function previewRenewal(loanId, today, policy = policies.get()) {
    const loan = get(loanId);
    if (loan.returned_on !== null) throw new DomainError('Lượt mượn đã được trả.', 409);
    if (loan.due_on < today)
      throw new DomainError('Lượt mượn đã quá hạn nên không thể gia hạn.', 409);
    if (loan.renew_count >= policy.max_renewals) {
      throw new DomainError(
        policy.max_renewals === 0
          ? 'Quy định hiện tại không cho phép gia hạn lượt mượn.'
          : `Lượt mượn đã đạt giới hạn gia hạn (${policy.max_renewals} lần).`,
        409,
      );
    }
    const newDue = addCalendarDays(loan.due_on, policy.renewal_days);
    const renewalPreview = `${loan.due_on}:${newDue}:${loan.renew_count}`;
    return { loan, newDue, policy, renewalPreview };
  }

  const commitRenew = db.transaction(({ loanId, actorUserId = null, renewalPreview }) => {
    const instant = clock();
    const now = instant.toISOString();
    const today = libraryDate(instant);
    const policy = policies.get();
    const current = previewRenewal(loanId, today, policy);
    const { loan, newDue } = current;
    if (renewalPreview !== undefined && renewalPreview !== current.renewalPreview)
      throw new DomainError(
        'Hạn trả hoặc số lần gia hạn đã thay đổi. Hãy kiểm tra và xác nhận lại.',
        409,
        'renewalPreview',
      );
    if (repository.renew({ loanId, newDue, now, today, limit: policy.max_renewals }).changes !== 1)
      throw new DomainError('Không thể gia hạn lượt mượn này.', 409);
    repository.event({ loanId, type: 'RENEW', previousDue: loan.due_on, newDue, actorUserId, now });
    return { dueOn: newDue };
  }).immediate;

  function renewLoan(input) {
    const result = commitRenew(input);
    eventBus?.publish('loan.renewed', {
      loanId: input.loanId,
      dueOn: result.dueOn,
      actorUserId: input.actorUserId ?? null,
    });
    return result;
  }

  const events = db.transaction((id) => ({ loan: get(id), events: repository.activity(id) }));

  function buildReturnPreview(loan, instant = clock()) {
    const today = libraryDate(instant);
    const policy = policies.get();
    if (loan.returned_on !== null) {
      return {
        loan,
        today,
        policy,
        overdueDays: loan.overdue_days ?? 0,
        fineAmount: loan.fine_amount ?? 0,
      };
    }
    const { overdueDays, fineAmount } = calculateOverdueFine({
      dueOn: loan.due_on,
      asOfDate: today,
      finePerDay: policy.fine_per_day,
      maxFinePerLoan: policy.max_fine_per_loan,
    });
    return {
      loan,
      today,
      policy,
      overdueDays,
      fineAmount,
      finePreview: `${overdueDays}:${fineAmount}`,
    };
  }

  const previewReturn = db.transaction((id) => buildReturnPreview(get(id)));

  const previewReturnByCopyCode = db.transaction((code) => {
    const loan = repository.openByCopyCode(normalizeCode(code));
    if (!loan) throw new DomainError('Bản sách này không có lượt mượn đang mở.', 404, 'copyCode');
    return buildReturnPreview(loan);
  });

  const commitReturn = db.transaction(({ loanId, actorUserId = null, finePreview }) => {
    const loan = get(loanId);
    if (loan.returned_on !== null) throw new DomainError('Lượt mượn đã được trả.', 409);
    const instant = clock();
    const now = instant.toISOString();
    const current = buildReturnPreview(loan, instant);
    const { today, policy, overdueDays, fineAmount } = current;
    if (today < loan.borrowed_on)
      throw new DomainError('Ngày trả sớm hơn ngày mượn. Kiểm tra ngày hệ thống.', 409);
    if (finePreview !== undefined && finePreview !== current.finePreview)
      throw new DomainError(
        'Số ngày trễ hoặc tiền phạt đã thay đổi. Vui lòng kiểm tra lại và xác nhận trả sách.',
        409,
      );
    const fineRateApplied = overdueDays > 0 ? policy.fine_per_day : 0;
    if (
      repository.markReturned({
        loanId,
        today,
        now,
        overdueDays,
        fineAmount,
        fineRateApplied,
      }).changes !== 1
    )
      throw new DomainError('Lượt mượn đã được trả.', 409);
    if (repository.restore({ bookId: loan.book_id, now }).changes !== 1)
      throw new Error(`Stock invariant failed on return for loan ${loanId}.`);
    repository.event({ loanId, type: 'RETURN', actorUserId, now });
    return { loanId, overdueDays, fineAmount, fineRateApplied };
  }).immediate;

  function returnLoan(input) {
    const result = commitReturn(input);
    eventBus?.publish('loan.returned', {
      loanId: result.loanId,
      overdueDays: result.overdueDays,
      fineAmount: result.fineAmount,
      actorUserId: input.actorUserId ?? null,
    });
    return result;
  }

  const list = db.transaction(
    ({ status = 'all', readerId = null, overdue = false, page = 1 } = {}) => {
      const today = libraryDate(clock());
      const policy = policies.get();
      const result = repository.list({ status, readerId, overdue, page, today, pageSize: 10 });
      return {
        ...result,
        loans: result.loans.map((loan) => enrichLoan(loan, today, policy)),
        today,
        policy,
      };
    },
  );

  return {
    choices: () => repository.choices(clock().toISOString()),
    policy: () => policies.get(),
    preview: () => previewCheckout(clock(), policies.get()),
    list,
    reader,
    get,
    borrow,
    borrowBatch,
    confirmReservation,
    getSlip,
    returnLoan,
    previewReturn,
    previewReturnByCopyCode,
    openByCopyCode(code) {
      const loan = repository.openByCopyCode(normalizeCode(code));
      if (!loan) throw new DomainError('Bản sách này không có lượt mượn đang mở.', 404, 'copyCode');
      return loan;
    },
    renewal: (id) => previewRenewal(id, libraryDate(clock())),
    renewLoan,
    events,
  };
}
