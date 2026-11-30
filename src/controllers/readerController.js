import { idSchema, listSchema } from '../validators/bookSchemas.js';
import { readerFieldErrors, readerSchema } from '../validators/readerSchemas.js';
import { DomainError } from '../utils/errors.js';

const emptyReader = { code: '', full_name: '', email: '', phone: '' };
const successMessages = {
  created: 'Đã thêm độc giả.',
  updated: 'Đã cập nhật độc giả.',
  archived: 'Đã xóa mềm độc giả.',
};

function parseId(req) {
  const parsed = idSchema.safeParse(req.params.id);
  if (!parsed.success) throw new DomainError('Mã định danh độc giả không hợp lệ.', 400);
  return parsed.data;
}

function form(res, values, errors = {}, id = null, status = 200) {
  return res.status(status).render('readers/form', {
    pageTitle: id ? 'Sửa độc giả' : 'Thêm độc giả',
    values,
    errors,
    id,
  });
}

function archiveForm(res, reader, status = 200, error = null) {
  return res
    .status(status)
    .render('readers/archive', { pageTitle: 'Xác nhận xóa mềm độc giả', reader, error });
}

export function readerController(service) {
  function save(req, res, id = null) {
    if (id) service.get(id);
    const parsed = readerSchema.safeParse(req.body ?? {});
    const values = Object.fromEntries(
      Object.keys(emptyReader).map((key) => [
        key,
        typeof req.body?.[key] === 'string' ? req.body[key] : emptyReader[key],
      ]),
    );
    if (!parsed.success) return form(res, values, readerFieldErrors(parsed.error), id, 422);
    try {
      if (id) service.update(id, parsed.data);
      else service.create(parsed.data);
      return res.redirect(303, `/readers?notice=${id ? 'updated' : 'created'}`);
    } catch (error) {
      if (!(error instanceof DomainError) || !error.field) throw error;
      return form(res, values, { [error.field]: error.message }, id, error.status);
    }
  }

  return {
    index(req, res) {
      const parsed = listSchema.safeParse(req.query);
      if (!parsed.success) {
        throw new DomainError(
          'Từ khóa tối đa 200 ký tự; trang phải là số nguyên dương hợp lệ.',
          400,
        );
      }
      const { q, page } = parsed.data;
      const { notice } = req.query;
      res.render('readers/index', {
        pageTitle: 'Độc giả',
        q,
        ...service.list(q, page),
        flash:
          typeof notice === 'string' && Object.hasOwn(successMessages, notice)
            ? successMessages[notice]
            : null,
      });
    },
    new(req, res) {
      return form(res, emptyReader);
    },
    create(req, res) {
      return save(req, res);
    },
    edit(req, res) {
      const id = parseId(req);
      return form(res, service.get(id), {}, id);
    },
    update(req, res) {
      return save(req, res, parseId(req));
    },
    confirmArchive(req, res) {
      return archiveForm(res, service.get(parseId(req)));
    },
    archive(req, res) {
      const id = parseId(req);
      const reader = service.get(id);
      if (req.body?.confirm !== 'yes') {
        return archiveForm(res, reader, 422, 'Vui lòng xác nhận trước khi xóa mềm.');
      }
      try {
        service.archive(id);
        return res.redirect(303, '/readers?notice=archived');
      } catch (error) {
        if (!(error instanceof DomainError) || error.status !== 409) throw error;
        return archiveForm(res, reader, error.status, error.message);
      }
    },
  };
}
