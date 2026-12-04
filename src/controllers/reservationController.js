import { formatLibraryDateTime } from '../utils/date.js';
import { DomainError } from '../utils/errors.js';
import { idSchema } from '../validators/bookSchemas.js';
import {
  confirmReservationSchema,
  reservationActionSchema,
  reservationListSchema,
} from '../validators/reservationSchemas.js';

function parseId(value) {
  const parsed = idSchema.safeParse(value);
  if (!parsed.success) throw new DomainError('Mã yêu cầu đặt mượn không hợp lệ.', 400);
  return parsed.data;
}

export function reservationController(service) {
  function confirmForm(
    res,
    reservation,
    { values = {}, error = null, copyError = false, status = 200 } = {},
  ) {
    return res.status(status).render('reservations/confirm', {
      pageTitle: `Xác nhận đặt mượn #${reservation.id}`,
      reservation,
      values,
      error,
      copyError,
      formatLibraryDateTime,
    });
  }

  return {
    index(req, res) {
      const parsed = reservationListSchema.safeParse(req.query);
      if (!parsed.success) throw new DomainError('Trạng thái hoặc số trang không hợp lệ.', 400);
      const { status, page } = parsed.data;
      const flash =
        req.query.notice === 'confirmed'
          ? 'Đã xác nhận đặt mượn và tạo lượt mượn cho độc giả.'
          : req.query.notice === 'rejected'
            ? 'Đã từ chối yêu cầu đặt mượn.'
            : null;
      return res.render('reservations/index', {
        ...service.list({ status, page }),
        pageTitle: 'Yêu cầu đặt mượn',
        status,
        flash,
        formatLibraryDateTime,
      });
    },
    confirmPage(req, res) {
      const reservation = service.get(parseId(req.params.id));
      return confirmForm(res, reservation);
    },
    confirm(req, res) {
      const id = parseId(req.params.id);
      const body = req.body ?? {};
      const values = { copyCode: typeof body.copyCode === 'string' ? body.copyCode : '' };
      const parsed = confirmReservationSchema.safeParse(body);
      if (!parsed.success) {
        return confirmForm(res, service.get(id), {
          values,
          error: parsed.error.issues[0]?.message || 'Dữ liệu xác nhận không hợp lệ.',
          status: 422,
        });
      }
      try {
        service.confirm({
          reservationId: id,
          copyCode: parsed.data.copyCode,
          actorUserId: res.locals.currentUser?.id ?? null,
        });
        return res.redirect(303, '/reservations?notice=confirmed');
      } catch (error) {
        if (!(error instanceof DomainError) || (error.status === 404 && error.field !== 'copyCode'))
          throw error;
        return confirmForm(res, service.get(id), {
          values,
          error: error.message,
          copyError: error.field === 'copyCode',
          status: error.status,
        });
      }
    },
    reject(req, res) {
      const id = parseId(req.params.id);
      if (!reservationActionSchema.safeParse(req.body).success) {
        throw new DomainError('Vui lòng xác nhận trước khi từ chối yêu cầu.', 422);
      }
      service.reject({ reservationId: id, actorUserId: res.locals.currentUser?.id ?? null });
      return res.redirect(303, '/reservations?notice=rejected');
    },
  };
}
