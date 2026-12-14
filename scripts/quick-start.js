import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { projectRoot } from '../src/config/paths.js';
import { openDatabase } from '../src/db/connection.js';
import { migrate } from '../src/db/migrate.js';
import { seed } from '../db/seeds/demo.js';
import { provisionUser } from '../src/services/authService.js';

export const demoAccounts = Object.freeze([
  {
    username: 'admin',
    password: 'AdminGoodLib@2026',
    role: 'ADMIN',
  },
  {
    username: 'librarian',
    password: 'StaffGoodLib@2026',
    role: 'LIBRARIAN',
  },
  {
    username: 'reader',
    password: 'ReaderGoodLib@2026',
    role: 'READER',
    readerCode: 'DOC01',
    readerName: 'Nguyễn Minh Anh',
  },
]);

const defaultEnvTemplate = [
  'HOST=127.0.0.1',
  'PORT=3000',
  'DB_PATH=./data/goodlib.db',
  'SESSION_SECRET=',
  'SESSION_SECURE_COOKIE=false',
  'TRUST_LOOPBACK_PROXY=false',
  '',
].join('\n');

export function parseEnvText(content) {
  const result = {};
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIndex = line.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim();
    let value = line.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    result[key] = value;
  }
  return result;
}

export function ensureEnvFile(rootDir = projectRoot) {
  const envPath = path.join(rootDir, '.env');
  const examplePath = path.join(rootDir, '.env.example');
  let created = false;
  let content;
  if (existsSync(envPath)) {
    content = readFileSync(envPath, 'utf8');
  } else {
    created = true;
    content = existsSync(examplePath) ? readFileSync(examplePath, 'utf8') : defaultEnvTemplate;
  }

  const parsed = parseEnvText(content);
  let generatedSecret = false;
  if (!parsed.SESSION_SECRET || parsed.SESSION_SECRET.trim().length < 32) {
    const secret = randomBytes(32).toString('hex');
    generatedSecret = true;
    parsed.SESSION_SECRET = secret;
    if (/^\s*SESSION_SECRET\s*=/m.test(content)) {
      content = content.replace(/^\s*SESSION_SECRET\s*=.*$/m, `SESSION_SECRET=${secret}`);
    } else {
      const separator = content.endsWith('\n') || content.length === 0 ? '' : '\n';
      content = `${content}${separator}SESSION_SECRET=${secret}\n`;
    }
  }

  if (created || generatedSecret) {
    writeFileSync(envPath, content, 'utf8');
  }

  return { envPath, created, generatedSecret, env: parsed };
}

export async function ensureDemoUsers(db) {
  const existingUsers = db.prepare('SELECT username FROM users').all();
  const demoUsernames = new Set(demoAccounts.map((account) => account.username));
  const hasNonDemoUser = existingUsers.some((row) => !demoUsernames.has(row.username));
  if (hasNonDemoUser) {
    return { seeded: false, accounts: [] };
  }
  const existingSet = new Set(existingUsers.map((row) => row.username));
  const missingAccounts = demoAccounts.filter((account) => !existingSet.has(account.username));
  if (missingAccounts.length === 0) {
    return { seeded: false, accounts: [] };
  }
  for (const account of missingAccounts) {
    if (account.readerCode) {
      const reader = db
        .prepare('SELECT id, is_active FROM readers WHERE code = ?')
        .get(account.readerCode);
      if (reader && !reader.is_active) {
        throw new Error(
          `Không thể khởi tạo tài khoản mẫu ${account.username} vì thẻ độc giả ${account.readerCode} đang ở trạng thái lưu trữ.`,
        );
      }
    }
  }
  const created = [];
  for (const account of missingAccounts) {
    await provisionUser(db, account);
    created.push(account);
  }
  return { seeded: true, accounts: created };
}

export async function prepareQuickStart({
  rootDir = projectRoot,
  dbPath,
  envOverrides = process.env,
} = {}) {
  const envInfo = ensureEnvFile(rootDir);
  const effectiveDbPath =
    dbPath ||
    (envOverrides.DB_PATH && envOverrides.DB_PATH.trim()) ||
    envInfo.env.DB_PATH ||
    './data/goodlib.db';
  const resolvedDbPath = path.isAbsolute(effectiveDbPath)
    ? effectiveDbPath
    : path.resolve(rootDir, effectiveDbPath);

  const host = (envOverrides.HOST && envOverrides.HOST.trim()) || envInfo.env.HOST || '127.0.0.1';
  const port = (envOverrides.PORT && envOverrides.PORT.trim()) || envInfo.env.PORT || '3000';

  const db = openDatabase(resolvedDbPath);
  try {
    migrate(db);
    const seededBooks = seed(db);
    const demoUsers = await ensureDemoUsers(db);
    return {
      envPath: envInfo.envPath,
      createdEnv: envInfo.created,
      generatedSecret: envInfo.generatedSecret,
      dbPath: resolvedDbPath,
      seededBooks,
      seededUsers: demoUsers.seeded,
      accounts: demoUsers.accounts,
      url: `http://${host}:${port}`,
    };
  } finally {
    db.close();
  }
}

async function runCli() {
  const watchMode = process.argv.includes('--watch');
  const summary = await prepareQuickStart();

  console.log('');
  console.log('=== GoodLib Quick Start ===');
  if (summary.createdEnv) console.log('- Đã tạo mới file .env từ cấu hình mẫu.');
  if (summary.generatedSecret) console.log('- Đã sinh SESSION_SECRET ngẫu nhiên 64 ký tự hex.');
  console.log(`- Cơ sở dữ liệu: ${summary.dbPath}`);
  console.log(`- Dữ liệu mẫu sách: +${summary.seededBooks} đầu sách mới (giữ nguyên dữ liệu cũ).`);
  if (summary.seededUsers) {
    console.log('- Đã khởi tạo bộ tài khoản mẫu 3 vai trò:');
    for (const account of summary.accounts) {
      const readerNote = account.readerCode ? ` · thẻ ${account.readerCode}` : '';
      console.log(
        `  * ${account.role.padEnd(9)} | ${account.username} / ${account.password}${readerNote}`,
      );
    }
  } else {
    console.log(
      '- Đã có sẵn tài khoản trong DB (giữ nguyên). Quản trị viên có thể tạo/khóa tại /users.',
    );
  }
  console.log(`- Truy cập ứng dụng tại: ${summary.url} (đăng nhập: ${summary.url}/login)`);
  console.log('===========================');
  console.log('');

  const nodeArgs = ['--env-file-if-exists=.env'];
  if (watchMode) nodeArgs.push('--watch');
  nodeArgs.push('src/server.js');

  const child = spawn(process.execPath, nodeArgs, {
    cwd: projectRoot,
    stdio: 'inherit',
    env: process.env,
  });

  const forwardSignal = (signal) => {
    if (!child.killed) child.kill(signal);
  };
  process.on('SIGINT', () => forwardSignal('SIGINT'));
  process.on('SIGTERM', () => forwardSignal('SIGTERM'));

  child.on('exit', (code, signal) => {
    if (signal) process.exit(1);
    process.exit(code ?? 0);
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runCli().catch((error) => {
    console.error(error?.message || error);
    process.exitCode = 1;
  });
}
