import { policyService } from './policyService.js';
import { findCirculationIssues, findStockIssues } from '../repositories/inventoryRepository.js';

const recoverableIssues = new Set([
  'reader_open_limit',
  'reservation_stock_shortage',
  'inactive_reservation',
]);

export function auditStock(db, { clock = () => new Date() } = {}) {
  return db.transaction(() => {
    const { max_open_loans } = policyService(db).get();
    return [
      ...findStockIssues(db),
      ...findCirculationIssues(db, max_open_loans, clock().toISOString()),
    ];
  })();
}

export function stockAuditReport(db, options) {
  const errors = [];
  const warnings = [];
  for (const issue of auditStock(db, options)) {
    if (recoverableIssues.has(issue.kind)) warnings.push(issue);
    else errors.push(issue);
  }
  return { ok: errors.length === 0, errors, warnings };
}
