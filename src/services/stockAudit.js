import { policyService } from './policyService.js';
import { findCirculationIssues, findStockIssues } from '../repositories/inventoryRepository.js';

export function auditStock(db) {
  return db.transaction(() => {
    const { max_open_loans } = policyService(db).get();
    return [...findStockIssues(db), ...findCirculationIssues(db, max_open_loans)];
  })();
}

export function stockAuditReport(db) {
  const errors = [];
  const warnings = [];
  for (const issue of auditStock(db)) {
    if (issue.kind === 'reader_open_limit') warnings.push(issue);
    else errors.push(issue);
  }
  return { ok: errors.length === 0, errors, warnings };
}
