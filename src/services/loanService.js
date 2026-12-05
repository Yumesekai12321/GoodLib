import { loanRepository } from '../repositories/loanRepository.js';
import { policyService } from './policyService.js';
import { addCalendarDays, diffCalendarDays, libraryDate } from '../utils/date.js';
import { DomainError } from '../utils/errors.js';
import { calculateOverdueFine } from '../utils/fine.js';

const normalizeCode = (code) => (typeof code === 'string' ? code.trim().toUpperCase() : '');

export function loanService(db, { clock = () => new Date() } = {}) {
  const repository = loanRepository(db);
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
    const book = repository.findBook(scanned?.book_id ?? bookId);
    if (!book) throw new DomainError('Không tìm thấy sách.', 404, field);
    if (!book.is_active) throw new DomainError('Sách đã được lưu trữ.', 409, field);
    if (scanned && (!scanned.is_active || scanned.in_use))
      throw new DomainError(`Bản sách ${code} hiện không sẵn để mượn.`, 409, field);
    const copy = scanned ?? repository.freeCopy(book.id);
    if (!copy) throw new DomainError('Sách đã hết bản có thể mượn.', 409, field);
    return { bookId: book.id, copyId: copy.id };
  }

  const checkout = db.transaction(
    ({ readerId, readerCode, bookId, copyCodes = null, copyField, actorUserId = null }) => {
      const policy = policies.get();
      const instant = clock();
      const now = instant.toISOString();
      const borrowed = libraryDate(instant);
      const due = addCalendarDays(borrowed, policy.loan_days);
      const readerField = copyCodes ? 'readerCode' : 'readerId';
      const patron = copyCodes
        ? repository.readerByCode(readerCode)
        : repository.findReader(readerId);
      if (!patron) throw new DomainError('Không tìm thấy độc giả.', 404, readerField);
      if (!patron.is_active) throw new DomainError('Độc giả đã được lưu trữ.', 409, readerField);
      const copies = copyCodes ?? [null];
      const selected = copies.map((code) => availableCopy(bookId, code, copyField));
      if (repository.countOpen(patron.id) + selected.length > policy.max_open_loans)
        throw new DomainError(
          `Độc giả được mượn tối đa ${policy.max_open_loans} bản chưa trả.`,
          409,
          readerField,
        );
      if (repository.isReaderOverdue(patron.id, borrowed))
        throw new DomainError(
          'Độc giả còn sách quá hạn. Hãy trả sách trước khi mượn thêm.',
          409,
          readerField,
        );
      const slip = { readerId: patron.id, borrowed, actorUserId, now };
      const slipId = repository.insertSlip(slip);
      const items = selected.map((copy) => {
        const availableQuantity = repository.take({ bookId: copy.bookId, now });
        if (availableQuantity === undefined)
          throw new DomainError('Sách đã hết bản có thể mượn.', 409, copyField);
        const id = repository.insert({ ...slip, ...copy, slipId, due });
        repository.event({ loanId: id, type: 'BORROW', newDue: due, actorUserId, now });
        return { id, availableQuantity };
      });
      return { slipId, items };
    },
  ).immediate;

  function borrow({ readerId, bookId, readerCode, copyCode, actorUserId }) {
    if (readerCode !== undefined || copyCode !== undefined) {
      const result = checkout({
        readerCode: normalizeCode(readerCode),
        copyCodes: [normalizeCode(copyCode)],
        copyField: 'copyCode',
        actorUserId,
      });
      return result.items[0];
    }
    return checkout({ readerId, bookId, copyField: 'bookId', actorUserId }).items[0];
  }

  function borrowBatch({ readerCode, copyCodes, actorUserId }) {
    const policy = policies.get();
    const codes = Array.isArray(copyCodes) ? copyCodes.map(normalizeCode) : [];
    if (!codes.length || codes.length > policy.max_open_loans || codes.some((code) => !code))
      throw new DomainError(
        `Nhập từ 1 đến ${policy.max_open_loans} mã bản sách hợp lệ.`,
        422,
        'copyCodes',
      );
    if (new Set(codes).size !== codes.length)
      throw new DomainError('Mỗi mã bản chỉ xuất hiện một lần trong phiếu.', 422, 'copyCodes');
    return checkout({
      readerCode: normalizeCode(readerCode),
      copyCodes: codes,
      copyField: 'copyCodes',
      actorUserId,
    });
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
    return { loan, newDue: addCalendarDays(loan.due_on, policy.renewal_days), policy };
  }

  const renewLoan = db.transaction(({ loanId, actorUserId = null }) => {
    const instant = clock();
    const now = instant.toISOString();
    const today = libraryDate(instant);
    const policy = policies.get();
    const { loan, newDue } = previewRenewal(loanId, today, policy);
    if (repository.renew({ loanId, newDue, now, today, limit: policy.max_renewals }).changes !== 1)
      throw new DomainError('Không thể gia hạn lượt mượn này.', 409);
    repository.event({ loanId, type: 'RENEW', previousDue: loan.due_on, newDue, actorUserId, now });
    return { dueOn: newDue };
  }).immediate;

  const events = db.transaction((id) => ({ loan: get(id), events: repository.activity(id) }));

  function buildReturnPreview(loan) {
    const today = libraryDate(clock());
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
    return { loan, today, policy, overdueDays, fineAmount };
  }

  const previewReturn = db.transaction((id) => buildReturnPreview(get(id)));

  const previewReturnByCopyCode = db.transaction((code) => {
    const loan = repository.openByCopyCode(normalizeCode(code));
    if (!loan) throw new DomainError('Bản sách này không có lượt mượn đang mở.', 404, 'copyCode');
    return buildReturnPreview(loan);
  });

  const returnLoan = db.transaction(({ loanId, actorUserId = null }) => {
    const loan = get(loanId);
    if (loan.returned_on !== null) throw new DomainError('Lượt mượn đã được trả.', 409);
    const instant = clock();
    const now = instant.toISOString();
    const today = libraryDate(instant);
    if (today < loan.borrowed_on)
      throw new DomainError('Ngày trả sớm hơn ngày mượn. Kiểm tra ngày hệ thống.', 409);
    const policy = policies.get();
    const { overdueDays, fineAmount } = calculateOverdueFine({
      dueOn: loan.due_on,
      asOfDate: today,
      finePerDay: policy.fine_per_day,
      maxFinePerLoan: policy.max_fine_per_loan,
    });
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
    choices: repository.choices,
    policy: () => policies.get(),
    preview() {
      const policy = policies.get();
      const borrowed_on = libraryDate(clock());
      return { borrowed_on, due_on: addCalendarDays(borrowed_on, policy.loan_days), policy };
    },
    list,
    reader,
    get,
    borrow,
    borrowBatch,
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
