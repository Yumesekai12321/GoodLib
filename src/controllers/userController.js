import { DomainError } from '../utils/errors.js';
import { formatLibraryDateTime } from '../utils/date.js';
import {
  createUserFormSchema,
  toggleUserStatusSchema,
  userFieldErrors,
} from '../validators/userSchemas.js';

const fieldNames = [
  'username',
  'role',
  'reader_mode',
  'existing_reader_code',
  'new_reader_code',
  'new_reader_name',
];

const notices = {
  created: 'Đã tạo tài khoản mới.',
  locked: 'Đã khóa tài khoản.',
  unlocked: 'Đã mở khóa tài khoản.',
};

function formValues(source = {}) {
  const values = {};
  for (const name of fieldNames) {
    const raw = source?.[name];
    values[name] = raw === undefined || raw === null ? '' : String(raw);
  }
  if (!values.role) values.role = 'LIBRARIAN';
  if (!values.reader_mode) values.reader_mode = 'existing';
  return values;
}

function parseUserId(raw) {
  if (!/^[1-9]\d*$/.test(String(raw ?? ''))) {
    throw new DomainError('Mã tài khoản không hợp lệ.', 400);
  }
  return Number(raw);
}

export function userController(service) {
  function renderList(res, { flash = null, errorMessage = null, status = 200 } = {}) {
    const { users } = service.list();
    return res.status(status).render('users/index', {
      pageTitle: 'Quản lý tài khoản',
      users,
      flash,
      errorMessage,
      formatLibraryDateTime,
    });
  }

  function renderCreateForm(res, { values, errors = {}, status = 200 } = {}) {
    const availableReaders = service.listAvailableReaders();
    return res.status(status).render('users/form', {
      pageTitle: 'Tạo tài khoản mới',
      values,
      errors,
      availableReaders,
    });
  }

  return {
    index(req, res) {
      return renderList(res, { flash: notices[req.query.notice] ?? null });
    },
    newForm(req, res) {
      const availableReaders = service.listAvailableReaders();
      const defaultMode = availableReaders.length ? 'existing' : 'new';
      return renderCreateForm(res, {
        values: formValues({ role: 'LIBRARIAN', reader_mode: defaultMode }),
      });
    },
    async create(req, res, next) {
      const body = req.body ?? {};
      const parsed = createUserFormSchema.safeParse(body);
      if (!parsed.success) {
        return renderCreateForm(res, {
          values: formValues(body),
          errors: userFieldErrors(parsed.error),
          status: 422,
        });
      }
      try {
        await service.create(parsed.data);
        return res.redirect(303, '/users?notice=created');
      } catch (error) {
        if (error instanceof DomainError) {
          return renderCreateForm(res, {
            values: formValues(body),
            errors: { _form: error.message },
            status: error.status === 409 ? 409 : 422,
          });
        }
        return next(error);
      }
    },
    toggleStatus(req, res, next) {
      try {
        const targetId = parseUserId(req.params.id);
        const parsed = toggleUserStatusSchema.safeParse(req.body ?? {});
        if (!parsed.success) {
          return renderList(res, {
            errorMessage: parsed.error.issues[0].message,
            status: 422,
          });
        }
        const shouldActivate = parsed.data.action === 'unlock';
        service.setActive(targetId, shouldActivate, {
          actorUserId: res.locals.currentUser?.id ?? null,
        });
        return res.redirect(303, `/users?notice=${shouldActivate ? 'unlocked' : 'locked'}`);
      } catch (error) {
        if (error instanceof DomainError) {
          return renderList(res, {
            errorMessage: error.message,
            status: error.status,
          });
        }
        return next(error);
      }
    },
  };
}
