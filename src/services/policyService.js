import { DEFAULT_LOAN_POLICY } from '../config/loanPolicy.js';
import { policyRepository } from '../repositories/policyRepository.js';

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

  const update = db.transaction((values, { actorUserId = null } = {}) => {
    const current = get();
    const updated_at = clock().toISOString();
    repository.update({
      ...current,
      ...values,
      updated_at,
      updated_by_user_id: actorUserId,
    });
    return get();
  }).immediate;

  return { get, update };
}
