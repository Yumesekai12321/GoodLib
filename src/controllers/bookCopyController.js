import { bookCopySchema, fieldErrors, idSchema, listSchema } from '../validators/bookSchemas.js';
import { DomainError } from '../utils/errors.js';

const notices = {
  created: 'Đã thêm cuốn sách.',
  updated: 'Đã cập nhật mã cuốn.',
  archived: 'Đã xóa mềm cuốn sách.',
};

export function bookCopyController(service) {
  function parseId(value) {
    const result = idSchema.safeParse(value);
    if (!result.success) throw new DomainError('Mã định danh sách hoặc cuốn không hợp lệ.', 400);
    return result.data;
  }

  function form(res, book, id, values, errors = {}, status = 200, locked = false) {
    return res.status(status).render('books/copy-form', {
      pageTitle: id ? 'Sửa cuốn sách' : 'Thêm cuốn sách',
      book,
      id,
      values,
      errors,
      locked,
    });
  }

  function save(req, res, id = null) {
    const bookId = parseId(req.params.id);
    const book = id ? service.getCopy(bookId, id).book : service.getBook(bookId);
    const result = bookCopySchema.safeParse(req.body);
    const values = { code: typeof req.body?.code === 'string' ? req.body.code : '' };
    if (!result.success) return form(res, book, id, values, fieldErrors(result.error), 422);
    try {
      if (id) service.update(bookId, id, result.data);
      else service.create(bookId, result.data);
      return res.redirect(303, `/books/${bookId}/copies?notice=${id ? 'updated' : 'created'}`);
    } catch (error) {
      if (!(error instanceof DomainError) || error.status === 404) throw error;
      const field = error.field === 'code' ? 'code' : '_form';
      return form(res, book, id, values, { [field]: error.message }, error.status);
    }
  }

  function archiveForm(res, bookId, id, status = 200, flash = null) {
    return res.status(status).render('books/copy-archive', {
      pageTitle: 'Xác nhận xóa mềm cuốn sách',
      ...service.getCopy(bookId, id),
      flash,
    });
  }

  return {
    index(req, res) {
      const parsed = listSchema.safeParse(req.query);
      if (!parsed.success) throw new DomainError('Trang phải là số nguyên dương hợp lệ.', 400);
      const data = service.list(parseId(req.params.id), parsed.data.page);
      res.render('books/copies', {
        pageTitle: 'Các cuốn sách',
        ...data,
        flash: Object.hasOwn(notices, req.query.notice) ? notices[req.query.notice] : null,
      });
    },
    new(req, res) {
      return form(res, service.getBook(parseId(req.params.id)), null, { code: '' });
    },
    create(req, res) {
      return save(req, res);
    },
    edit(req, res) {
      const id = parseId(req.params.copyId);
      const { book, copy } = service.getCopy(parseId(req.params.id), id);
      return form(res, book, id, copy, {}, 200, Boolean(copy.on_loan));
    },
    update(req, res) {
      return save(req, res, parseId(req.params.copyId));
    },
    confirmArchive(req, res) {
      return archiveForm(res, parseId(req.params.id), parseId(req.params.copyId));
    },
    archive(req, res) {
      const bookId = parseId(req.params.id);
      const id = parseId(req.params.copyId);
      if (req.body?.confirm !== 'yes')
        return archiveForm(res, bookId, id, 422, 'Vui lòng xác nhận trước khi xóa mềm.');
      try {
        service.archive(bookId, id);
        return res.redirect(303, `/books/${bookId}/copies?notice=archived`);
      } catch (error) {
        if (!(error instanceof DomainError) || error.status === 404) throw error;
        return archiveForm(res, bookId, id, error.status, error.message);
      }
    },
  };
}
