import { formatLibraryDateTime } from '../utils/date.js';
import { DomainError } from '../utils/errors.js';
import { formatVnd } from '../utils/fine.js';
import { idSchema, listSchema } from '../validators/bookSchemas.js';
import { loanListSchema } from '../validators/loanSchemas.js';
import {
  reservationActionSchema,
  reservationListSchema,
} from '../validators/reservationSchemas.js';

export function readerPortalController(books, loans, reservations) {
  function requireReaderId(res) {
    const readerId = res.locals.currentUser.reader_id;
    if (!Number.isSafeInteger(readerId)) throw new DomainError('Bạn không có quyền truy cập.', 403);
    return readerId;
  }

  function renderCatalog(res, readerId, { q = '', page = 1, error = null, status = 200 } = {}) {
    const list = books.list(q, page);
    const state = reservations.catalogState(readerId);
    return res.status(status).render('portal/catalog', {
      ...list,
      ...state,
      pageTitle: 'Danh mục sách',
      q,
      flash: null,
      error,
    });
  }

  return {
    catalog(req, res) {
      const readerId = requireReaderId(res);
      const parsed = listSchema.safeParse(req.query);
      if (!parsed.success)
        throw new DomainError('Từ khóa tối đa 200 ký tự và số trang phải là số nguyên dương.', 400);
      const { q, page } = parsed.data;
      return renderCatalog(res, readerId, { q, page });
    },
    reserve(req, res) {
      const readerId = requireReaderId(res);
      const bookId = idSchema.safeParse(req.params.id);
      if (!bookId.success) throw new DomainError('Mã định danh sách không hợp lệ.', 400);
      try {
        reservations.reserve({ readerId, bookId: bookId.data });
        return res.redirect(303, '/my-reservations?notice=reserved');
      } catch (error) {
        if (!(error instanceof DomainError)) throw error;
        const context = listSchema.safeParse(req.query);
        return renderCatalog(res, readerId, {
          ...(context.success ? context.data : {}),
          error: error.message,
          status: error.status,
        });
      }
    },
    reservations(req, res) {
      const readerId = requireReaderId(res);
      const parsed = reservationListSchema.safeParse(req.query);
      if (!parsed.success) throw new DomainError('Trạng thái hoặc số trang không hợp lệ.', 400);
      const { status, page } = parsed.data;
      const flash =
        req.query.notice === 'reserved'
          ? 'Đã gửi yêu cầu đặt mượn sách.'
          : req.query.notice === 'cancelled'
            ? 'Đã hủy yêu cầu đặt mượn.'
            : null;
      return res.render('portal/reservations', {
        ...reservations.list({ readerId, status, page }),
        pageTitle: 'Đặt mượn của tôi',
        status,
        flash,
        formatLibraryDateTime,
      });
    },
    cancelReservation(req, res) {
      const readerId = requireReaderId(res);
      const id = idSchema.safeParse(req.params.id);
      if (!id.success) throw new DomainError('Mã yêu cầu đặt mượn không hợp lệ.', 400);
      if (!reservationActionSchema.safeParse(req.body).success) {
        throw new DomainError('Vui lòng xác nhận trước khi hủy đặt mượn.', 422);
      }
      reservations.cancelByReader({ reservationId: id.data, readerId });
      return res.redirect(303, '/my-reservations?notice=cancelled');
    },
    history(req, res) {
      const readerId = requireReaderId(res);
      const parsed = loanListSchema.safeParse(req.query);
      if (!parsed.success) throw new DomainError('Trạng thái hoặc số trang không hợp lệ.', 400);
      const { status, page } = parsed.data;
      return res.render('portal/history', {
        ...loans.list({ readerId, status, page }),
        pageTitle: 'Lịch sử mượn của tôi',
        status,
        formatVnd,
      });
    },
  };
}
