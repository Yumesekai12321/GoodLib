import {
  bookEditSchema,
  bookSchema,
  idSchema,
  listSchema,
  fieldErrors,
} from '../validators/bookSchemas.js';
import { maxBookCopies } from '../config/catalogPolicy.js';
import { DomainError } from '../utils/errors.js';
import { bookVersion } from '../services/updateBook.js';

const emptyBook = {
  code: '',
  title: '',
  author: '',
  isbn: '',
  category: '',
  published_year: '',
  total_quantity: '0',
};
const successMessages = {
  created: 'Đã thêm sách.',
  updated: 'Đã cập nhật sách.',
  archived: 'Đã lưu trữ sách. Dữ liệu vẫn được lưu.',
};

export function bookController(service) {
  function parseId(req) {
    const result = idSchema.safeParse(req.params.id);
    if (!result.success) throw new DomainError('Mã định danh sách không hợp lệ.', 400);
    return result.data;
  }

  function form(
    res,
    values,
    {
      errors = {},
      id = null,
      status = 200,
      savedStock = null,
      version = savedStock ? bookVersion(savedStock) : null,
      reviewCurrent = false,
    } = {},
  ) {
    return res.status(status).render('books/form', {
      pageTitle: id ? 'Sửa sách' : 'Thêm sách',
      values,
      errors,
      id,
      maxBookCopies,
      savedStock,
      version,
      reviewCurrent,
    });
  }

  function save(req, res, id = null) {
    const savedStock = id ? service.get(id) : null;
    const values = Object.fromEntries(
      Object.keys(emptyBook).map((key) => [
        key,
        typeof req.body?.[key] === 'string' ? req.body[key] : emptyBook[key],
      ]),
    );
    const version = req.body?.bookVersion;
    const result = (id ? bookEditSchema : bookSchema).safeParse(req.body);
    if (!result.success) {
      const errors = fieldErrors(result.error);
      if (id && (errors.bookVersion || version !== bookVersion(savedStock))) {
        delete errors.total_quantity;
        errors._form =
          'Hãy đối chiếu thông tin đang lưu và kiểm tra lại số lượng trước khi tiếp tục.';
        return form(
          res,
          { ...values, total_quantity: savedStock.total_quantity },
          {
            errors,
            id,
            status: 422,
            savedStock,
            reviewCurrent: true,
          },
        );
      }
      return form(res, values, { errors, id, status: 422, savedStock });
    }
    try {
      if (id) {
        const { bookVersion: expectedVersion, ...changes } = result.data;
        service.update(id, changes, expectedVersion);
      } else service.create(result.data);
      return res.redirect(303, `/books?notice=${id ? 'updated' : 'created'}`);
    } catch (error) {
      if (!(error instanceof DomainError) || error.status === 404) throw error;
      if (error.field === 'bookVersion') {
        const current = service.get(id);
        return form(
          res,
          { ...values, total_quantity: current.total_quantity },
          {
            errors: { _form: error.message },
            id,
            status: error.status,
            savedStock: current,
            reviewCurrent: true,
          },
        );
      }
      return form(res, values, {
        errors: { [error.field || '_form']: error.message },
        id,
        status: error.status,
        savedStock,
        version,
      });
    }
  }

  return {
    index(req, res) {
      const parsed = listSchema.safeParse(req.query);
      if (!parsed.success)
        throw new DomainError(
          'Từ khóa tối đa 200 ký tự; trang phải là số nguyên dương hợp lệ.',
          400,
        );
      const { q, page } = parsed.data;
      const data = service.list(q, page);
      res.render('books/index', {
        pageTitle: 'Danh mục sách',
        q,
        ...data,
        flash: Object.hasOwn(successMessages, req.query.notice)
          ? successMessages[req.query.notice]
          : null,
      });
    },
    new(req, res) {
      return form(res, emptyBook);
    },
    create(req, res) {
      return save(req, res);
    },
    edit(req, res) {
      const id = parseId(req);
      const savedStock = service.get(id);
      return form(res, savedStock, { id, savedStock });
    },
    update(req, res) {
      return save(req, res, parseId(req));
    },
    confirmArchive(req, res) {
      res.render('books/archive', {
        pageTitle: 'Xác nhận lưu trữ',
        book: service.get(parseId(req)),
      });
    },
    archive(req, res) {
      const id = parseId(req);
      const book = service.get(id);
      if (req.body?.confirm !== 'yes')
        return res.status(422).render('books/archive', {
          pageTitle: 'Xác nhận lưu trữ',
          book,
          flash: 'Vui lòng xác nhận trước khi lưu trữ.',
        });
      try {
        service.archive(id);
        return res.redirect(303, '/books?notice=archived');
      } catch (error) {
        if (!(error instanceof DomainError)) throw error;
        return res
          .status(error.status)
          .render('books/archive', { pageTitle: 'Xác nhận lưu trữ', book, flash: error.message });
      }
    },
  };
}
