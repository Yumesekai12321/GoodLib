import { openDatabase } from './db/connection.js';
import { migrate } from './db/migrate.js';
import { createApp } from './app.js';
import { stockAuditReport } from './services/stockAudit.js';

const db = openDatabase();
try {
  migrate(db);
  const audit = stockAuditReport(db);
  if (!audit.ok)
    throw new Error(
      `Stock audit failed: ${JSON.stringify(audit.errors)}. Run npm run db:audit; no data was repaired.`,
    );
  if (audit.warnings.length)
    console.warn(
      `Stock audit warnings: ${JSON.stringify(audit.warnings)}. Check outstanding loans and holds.`,
    );
  const host = process.env.HOST || '127.0.0.1';
  const port = Number(process.env.PORT || 3000);
  if (!Number.isInteger(port) || port < 1 || port > 65535)
    throw new Error('PORT must be an integer from 1 to 65535.');
  const app = createApp(db, {
    sessionSecret: process.env.SESSION_SECRET,
    secureCookies:
      process.env.NODE_ENV === 'production' || process.env.SESSION_SECURE_COOKIE === 'true',
    trustLoopbackProxy: process.env.TRUST_LOOPBACK_PROXY === 'true',
  });
  const server = app.listen(port, host, () => console.log(`GoodLib: http://${host}:${port}/login`));
  server.on('error', (error) => {
    console.error(error);
    db.close();
    process.exitCode = 1;
  });
  for (const signal of ['SIGINT', 'SIGTERM'])
    process.on(signal, () =>
      server.close(() => {
        db.close();
        process.exit(0);
      }),
    );
} catch (error) {
  db.close();
  throw error;
}
