import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { openDatabase } from '../src/db/connection.js';
import { migrate } from '../src/db/migrate.js';
import { provisionUser } from '../src/services/authService.js';

async function readPassword() {
  const terminal = Boolean(process.stdin.isTTY);
  const hiddenOutput = new Writable({
    write(_chunk, _encoding, callback) {
      callback();
    },
  });
  const input = createInterface({ input: process.stdin, output: hiddenOutput, terminal });
  try {
    if (terminal) {
      process.stderr.write('Mật khẩu: ');
      const cancellation = new AbortController();
      input.once('close', () => cancellation.abort());
      input.once('SIGINT', () => {
        process.exitCode = 130;
        cancellation.abort();
      });
      try {
        return await input.question('', { signal: cancellation.signal });
      } catch (error) {
        if (error.name !== 'AbortError') throw error;
      }
    }
    for await (const line of input) return line;
  } finally {
    input.close();
    if (terminal) process.stderr.write('\n');
  }
}

async function main() {
  const args = process.argv.slice(2);
  const [username, role, readerCode] = args;
  const expectedArgs = role === 'READER' ? 3 : 2;
  if (args.length !== expectedArgs)
    throw new Error(
      'Cách dùng\n  npm run db:create-user -- <tên đăng nhập> <ADMIN|LIBRARIAN>\n  npm run db:create-user -- <tên đăng nhập> READER <mã độc giả>',
    );
  const password = await readPassword();
  if (!password) throw new Error('Cần nhập mật khẩu qua bàn phím hoặc stdin.');
  const db = openDatabase();
  try {
    migrate(db);
    const user = await provisionUser(db, { username, password, role, readerCode });
    console.log(`Đã tạo tài khoản ${user.username} (${user.role}).`);
  } finally {
    db.close();
  }
}

try {
  await main();
} catch (error) {
  if (process.exitCode !== 130) console.error(error.message);
  process.exitCode ||= 1;
}
