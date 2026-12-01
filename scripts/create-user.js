import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { openDatabase } from '../src/db/connection.js';
import { migrate } from '../src/db/migrate.js';
import { needsReaderName, provisionUser } from '../src/services/authService.js';

async function main() {
  const args = process.argv.slice(2);
  const [username, role, readerCode] = args;
  const expectedArgs = role === 'READER' ? 3 : 2;
  if (args.length !== expectedArgs)
    throw new Error(
      'Cách dùng\n  npm run db:create-user -- <tên đăng nhập> <ADMIN|LIBRARIAN>\n  npm run db:create-user -- <tên đăng nhập> READER <mã độc giả>',
    );
  const db = openDatabase();
  const terminal = Boolean(process.stdin.isTTY);
  const hiddenOutput = new Writable({
    write(_chunk, _encoding, callback) {
      callback();
    },
  });
  const input = terminal
    ? createInterface({ input: process.stdin, output: hiddenOutput, terminal: true })
    : null;
  try {
    migrate(db);
    let pipedLines = [];
    if (!terminal) {
      process.stdin.setEncoding('utf8');
      let pipedInput = '';
      for await (const chunk of process.stdin) pipedInput += chunk;
      pipedLines = pipedInput.split(/\r?\n/);
    }
    const cancellation = new AbortController();
    if (terminal) {
      input.once('close', () => cancellation.abort());
      input.once('SIGINT', () => {
        process.exitCode = 130;
        input.close();
      });
    }
    const ask = async (prompt) => {
      try {
        return await input.question(prompt, { signal: cancellation.signal });
      } catch (error) {
        if (error.name !== 'AbortError') throw error;
      }
    };
    const password = terminal
      ? (process.stderr.write('Mật khẩu: '), await ask(''))
      : (process.stderr.write('Mật khẩu: '), pipedLines[0]);
    if (terminal) process.stderr.write('\n');
    if (!password) throw new Error('Cần nhập mật khẩu qua bàn phím hoặc stdin.');
    const needsName = role === 'READER' && needsReaderName(db, readerCode);
    if (needsName && terminal) input.output = process.stderr;
    const readerName = needsName
      ? terminal
        ? (process.stderr.write('Họ và tên độc giả mới: '), await ask(''))
        : (process.stderr.write('Họ và tên độc giả mới: '), pipedLines[1])
      : undefined;
    const user = await provisionUser(db, { username, password, role, readerCode, readerName });
    console.log(`Đã tạo tài khoản ${user.username} (${user.role}).`);
  } finally {
    input?.close();
    db.close();
  }
}

try {
  await main();
} catch (error) {
  if (process.exitCode !== 130) console.error(error.message);
  process.exitCode ||= 1;
}
