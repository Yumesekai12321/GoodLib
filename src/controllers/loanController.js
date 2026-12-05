import { DomainError } from '../utils/errors.js';
import { formatVnd } from '../utils/fine.js';
import { idSchema } from '../validators/bookSchemas.js';
import {
  borrowSchema,
  createBatchBorrowSchema,
  loanConfirmationSchema,
  loanListSchema,
  scanBorrowSchema,
  scanReturnSchema,
} from '../validators/loanSchemas.js';

function createLabels(maxCopies) {
  return {
    readerId: 'Vui lòng chọn độc giả hợp lệ.',
    bookId: 'Vui lòng chọn sách hợp lệ.',
    readerCode: 'Mã thẻ gồm 1–32 chữ A–Z, số, dấu _ hoặc -.',
    copyCode: 'Mã vạch gồm 1–32 chữ A–Z, số, dấu _ hoặc -.',
    copyCodes: `Nhập từ 1 đến ${maxCopies} mã vạch hợp lệ, mỗi mã một dòng.`,
    _form: 'Biểu mẫu chứa trường không được phép.',
  };
}

function inputValue(value) {
  return typeof value === 'string' ? value : '';
}

function parseId(value, message) {
  const parsed = idSchema.safeParse(value);
  if (!parsed.success) throw new DomainError(message, 400);
  return parsed.data;
}

function borrowErrors(error, labels) {
  const errors = {};
  for (const {
    path: [field],
  } of error.issues) {
    const key = Object.hasOwn(labels, field) ? field : '_form';
    errors[key] = labels[key];
  }
  return errors;
}

export function loanController(service) {
  function labelsForPolicy() {
    return createLabels(service.policy().max_open_loans);
  }

  function list(req, res, { overdue = false, reader = null, returnLookup = null } = {}) {
    const parsed = loanListSchema.safeParse(req.query);
    if (!parsed.success) throw new DomainError('Trạng thái hoặc số trang không hợp lệ.', 400);
    const { status, page } = parsed.data;
    const basePath = reader ? `/readers/${reader.id}/loans` : overdue ? '/loans/overdue' : '/loans';
    const pageTitle = reader ? 'Lịch sử mượn sách' : overdue ? 'Sách quá hạn' : 'Lượt mượn sách';

    let flash = null;
    if (!overdue && !reader && req.query.notice === 'returned') {
      flash = 'Đã trả sách.';
      const id = idSchema.safeParse(req.query.loan);
      if (id.success) {
        try {
          const loan = service.get(id.data);
          if (loan.returned_on !== null && loan.fine_amount > 0) {
            flash = `Đã trả sách. Trễ ${loan.overdue_days} ngày · Tiền phạt: ${formatVnd(loan.fine_amount)}.`;
          }
        } catch (error) {
          if (!(error instanceof DomainError) || error.status !== 404) throw error;
        }
      }
    }
    if (!overdue && !reader && ['borrowed', 'renewed'].includes(req.query.notice)) {
      const id = idSchema.safeParse(req.query.loan);
      if (id.success) {
        try {
          const loan = service.get(id.data);
          if (req.query.notice === 'borrowed')
            flash = `Đã cho mượn sách ${loan.book_code}. Số còn hiện tại: ${loan.available_quantity}.`;
          else if (loan.renew_count > 0)
            flash = `Đã gia hạn lượt mượn. Hạn trả mới: ${loan.due_on}.`;
        } catch (error) {
          if (!(error instanceof DomainError) || error.status !== 404) throw error;
        }
      }
    }

    res.render('loans/index', {
      ...service.list({
        status: overdue ? 'open' : status,
        readerId: reader?.id ?? null,
        overdue,
        page,
      }),
      pageTitle,
      reader,
      overdue,
      status,
      basePath,
      flash,
      returnLookup,
      formatVnd,
    });
  }

  function borrowForm(res, values, errors = {}, status = 200) {
    return res.status(status).render('loans/form', {
      pageTitle: 'Mượn sách',
      values,
      errors,
      ...service.choices(),
      ...service.preview(),
    });
  }

  function batchForm(res, values, errors = {}, status = 200) {
    const preview = service.preview();
    return res.status(status).render('loans/batch', {
      pageTitle: 'Mượn nhiều bản',
      values,
      errors,
      maxCopies: preview.policy.max_open_loans,
      ...preview,
    });
  }

  function returnForm(res, preview, error = null, status = 200) {
    return res.status(status).render('loans/return', {
      pageTitle: 'Xác nhận trả sách',
      ...preview,
      formatVnd,
      error,
    });
  }

  function renewalForm(res, { loan, newDue }, error = null, status = 200) {
    return res.status(status).render('loans/renew', {
      pageTitle: 'Xác nhận gia hạn',
      loan,
      newDue,
      error,
    });
  }

  function loanId(req) {
    return parseId(req.params.id, 'Mã định danh lượt mượn không hợp lệ.');
  }

  return {
    index(req, res) {
      return list(req, res);
    },
    overdue(req, res) {
      return list(req, res, { overdue: true });
    },
    readerHistory(req, res) {
      const id = parseId(req.params.id, 'Mã định danh độc giả không hợp lệ.');
      return list(req, res, { reader: service.reader(id) });
    },
    new(req, res) {
      return borrowForm(res, {});
    },
    newBatch(req, res) {
      return batchForm(res, {});
    },
    borrowBatch(req, res) {
      const body = req.body ?? {};
      const values = {
        readerCode: inputValue(body.readerCode),
        copyCodes: inputValue(body.copyCodes),
      };
      const labels = labelsForPolicy();
      const parsed = createBatchBorrowSchema(service.policy().max_open_loans).safeParse(body);
      if (!parsed.success) return batchForm(res, values, borrowErrors(parsed.error, labels), 422);

      try {
        const { slipId } = service.borrowBatch({
          ...parsed.data,
          actorUserId: res.locals.currentUser?.id ?? null,
        });
        return res.redirect(303, `/loans/slips/${slipId}?notice=borrowed`);
      } catch (error) {
        if (!(error instanceof DomainError)) throw error;
        const key = Object.hasOwn(labels, error.field) ? error.field : '_form';
        return batchForm(res, values, { [key]: error.message }, error.status);
      }
    },
    slip(req, res) {
      const id = parseId(req.params.id, 'Mã định danh phiếu mượn không hợp lệ.');
      const slip = service.getSlip(id);
      return res.render('loans/slip', {
        ...slip,
        formatVnd,
        pageTitle: `Phiếu mượn #${id}`,
        flash:
          req.query.notice === 'borrowed'
            ? `Đã lập phiếu mượn cho ${slip.loans.length} bản.`
            : null,
      });
    },
    borrow(req, res) {
      const body = req.body ?? {};
      const scan = Object.hasOwn(body, 'readerCode') || Object.hasOwn(body, 'copyCode');
      const values = {
        readerId: inputValue(body.readerId),
        bookId: inputValue(body.bookId),
        readerCode: inputValue(body.readerCode),
        copyCode: inputValue(body.copyCode),
      };
      const labels = labelsForPolicy();
      const parsed = (scan ? scanBorrowSchema : borrowSchema).safeParse(body);
      if (!parsed.success) return borrowForm(res, values, borrowErrors(parsed.error, labels), 422);

      try {
        const { id } = service.borrow({
          ...parsed.data,
          actorUserId: res.locals.currentUser?.id ?? null,
        });
        return res.redirect(303, `/loans?notice=borrowed&loan=${id}`);
      } catch (error) {
        if (!(error instanceof DomainError) || (!scan && error.status === 404)) throw error;
        const key = Object.hasOwn(labels, error.field) ? error.field : '_form';
        return borrowForm(res, values, { [key]: error.message }, error.status);
      }
    },
    findReturn(req, res) {
      const copyCode = inputValue(req.query.copyCode);
      const parsed = scanReturnSchema.safeParse(req.query);
      const labels = labelsForPolicy();
      if (!parsed.success)
        return list(req, res.status(422), { returnLookup: { copyCode, error: labels.copyCode } });
      try {
        return returnForm(res, service.previewReturnByCopyCode(parsed.data.copyCode));
      } catch (error) {
        if (!(error instanceof DomainError) || error.status !== 404) throw error;
        return list(req, res.status(404), { returnLookup: { copyCode, error: error.message } });
      }
    },
    confirmReturn(req, res) {
      return returnForm(res, service.previewReturn(loanId(req)));
    },
    returnLoan(req, res) {
      const id = loanId(req);
      if (!loanConfirmationSchema.safeParse(req.body).success)
        return returnForm(
          res,
          service.previewReturn(id),
          'Vui lòng xác nhận trước khi trả sách.',
          422,
        );

      try {
        service.returnLoan({ loanId: id, actorUserId: res.locals.currentUser?.id ?? null });
        return res.redirect(303, `/loans?notice=returned&loan=${id}`);
      } catch (error) {
        if (!(error instanceof DomainError) || error.status === 404) throw error;
        return returnForm(res, service.previewReturn(id), error.message, error.status);
      }
    },
    confirmRenew(req, res) {
      return renewalForm(res, service.renewal(loanId(req)));
    },
    renewLoan(req, res) {
      const id = loanId(req);
      if (!loanConfirmationSchema.safeParse(req.body).success)
        return renewalForm(res, service.renewal(id), 'Vui lòng xác nhận trước khi gia hạn.', 422);

      service.renewLoan({ loanId: id, actorUserId: res.locals.currentUser?.id ?? null });
      return res.redirect(303, `/loans?notice=renewed&loan=${id}`);
    },
    events(req, res) {
      return res.render('loans/events', {
        pageTitle: 'Nhật ký mượn trả',
        ...service.events(loanId(req)),
      });
    },
  };
}
