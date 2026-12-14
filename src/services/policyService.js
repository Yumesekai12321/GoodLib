import { createHash } from 'node:crypto';
import { DEFAULT_LOAN_POLICY } from '../config/loanPolicy.js';
import { policyRepository } from '../repositories/policyRepository.js';
import { DomainError } from '../utils/errors.js';

export function policyVersionToken(policy) {
  return createHash('sha256')
    .update(
      JSON.stringify([
        policy.max_open_loans,
        policy.loan_days,
        policy.max_renewals,
        policy.renewal_days,
        policy.fine_per_day,
        policy.max_fine_per_loan,
        policy.reservation_hold_hours,
        policy.updated_at ?? null,
      ]),
    )
    .digest('hex');
}

export function policyService(db, { clock = () => new Date() } = {}) {
  const repository = policyRepository(db);

  function get() {
    const row = repository.get();
    if (!row) {
      return {
        ...DEFAULT_LOAN_POLICY,
        updated_at: null,
        updated_by_user_id: null,
        updated_by_username: null,
      };
    }
    return row;
  }

  const update = db.transaction((values, { actorUserId = null, expectedVersion = null } = {}) => {
    const current = get();
    if (expectedVersion !== null && expectedVersion !== policyVersionToken(current)) {
      throw new DomainError(
        'Quy định mượn trả đã thay đổi từ một phiên khác. Hãy kiểm tra giá trị mới nhất rồi xác nhận lưu lại.',
        409,
      );
    }
    const updated_at = clock().toISOString();
    repository.update({
      ...current,
      ...values,
      updated_at,
      updated_by_user_id: actorUserId,
    });
    return get();
  }).immediate;

  return { get, update, versionOf: policyVersionToken };
}
