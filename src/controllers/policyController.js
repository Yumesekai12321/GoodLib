import { policyFieldErrors, policySchema } from '../validators/policySchemas.js';
import { policyVersionToken } from '../services/policyService.js';

const fieldNames = [
  'max_open_loans',
  'loan_days',
  'max_renewals',
  'renewal_days',
  'fine_per_day',
  'max_fine_per_loan',
  'reservation_hold_hours',
];

function formValues(source) {
  const values = {};
  for (const name of fieldNames) {
    const raw = source?.[name];
    values[name] = raw === undefined || raw === null ? '' : String(raw);
  }
  return values;
}

export function policyController(service) {
  function renderForm(res, { values, errors = {}, flash = null, policy, status = 200 }) {
    return res.status(status).render('settings/index', {
      pageTitle: 'Quy định mượn trả',
      values,
      errors,
      flash,
      policy,
      policyVersion: policyVersionToken(policy),
    });
  }

  return {
    edit(req, res) {
      const policy = service.get();
      return renderForm(res, {
        values: formValues(policy),
        flash: req.query.notice === 'saved' ? 'Đã lưu cấu hình quy định mượn trả.' : null,
        policy,
      });
    },
    update(req, res) {
      const policy = service.get();
      const body = req.body ?? {};
      const parsed = policySchema.safeParse(body);
      if (!parsed.success) {
        return renderForm(res, {
          values: formValues(body),
          errors: policyFieldErrors(parsed.error),
          policy,
          status: 422,
        });
      }
      const { policyVersion, ...policyValues } = parsed.data;
      try {
        service.update(policyValues, {
          actorUserId: res.locals.currentUser?.id ?? null,
          expectedVersion: policyVersion ?? null,
        });
      } catch (error) {
        if (error.status === 409) {
          const latest = service.get();
          return renderForm(res, {
            values: formValues(latest),
            errors: { _form: error.message },
            policy: latest,
            status: 409,
          });
        }
        throw error;
      }
      return res.redirect(303, '/settings?notice=saved');
    },
  };
}
