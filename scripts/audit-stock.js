import { openDatabase } from '../src/db/connection.js';
import { stockAuditReport } from '../src/services/stockAudit.js';

const db = openDatabase(undefined, { readonly: true });
try {
  const report = stockAuditReport(db);
  console.log(JSON.stringify(report, null, 2));
  if (!report.ok) process.exitCode = 1;
} finally {
  db.close();
}
