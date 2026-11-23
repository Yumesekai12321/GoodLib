import { DomainError } from '../utils/errors.js';
import { listSchema } from '../validators/bookSchemas.js';

export function readerPortalController(books) {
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
  };
}
