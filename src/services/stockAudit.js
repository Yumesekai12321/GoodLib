import { MAX_OPEN_LOANS } from '../config/loanPolicy.js';
import { findCirculationIssues, findStockIssues } from '../repositories/inventoryRepository.js';

export function auditStock(db) {
  return db.transaction(() => [
    ...findStockIssues(db),
    ...findCirculationIssues(db, MAX_OPEN_LOANS),
  ])();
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
