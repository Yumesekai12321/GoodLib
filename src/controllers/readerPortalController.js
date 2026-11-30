import { DomainError } from '../utils/errors.js';
import { listSchema } from '../validators/bookSchemas.js';
import { loanListSchema } from '../validators/loanSchemas.js';

export function readerPortalController(books, loans) {
  return {
    catalog(req, res) {
      const parsed = listSchema.safeParse(req.query);
      if (!parsed.success)
        throw new DomainError('Từ khóa tối đa 200 ký tự và số trang phải là số nguyên dương.', 400);
      const { q, page } = parsed.data;
      return res.render('portal/catalog', {
        ...books.list(q, page),
        pageTitle: 'Danh mục sách',
        q,
      });
    },
    history(req, res) {
      const readerId = res.locals.currentUser.reader_id;
      if (!Number.isSafeInteger(readerId))
        throw new DomainError('Bạn không có quyền truy cập.', 403);
      const parsed = loanListSchema.safeParse(req.query);
      if (!parsed.success) throw new DomainError('Trạng thái hoặc số trang không hợp lệ.', 400);
      const { status, page } = parsed.data;
      return res.render('portal/history', {
        ...loans.list({ readerId, status, page }),
        pageTitle: 'Lịch sử mượn của tôi',
        status,
      });
    },
  };
}
