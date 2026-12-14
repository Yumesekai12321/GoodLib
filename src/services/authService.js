import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { authRepository } from '../repositories/authRepository.js';
import { normalizeSearch } from '../utils/normalize.js';
import { DomainError } from '../utils/errors.js';
import { readerSchema } from '../validators/readerSchemas.js';

const passwordCost = 12;
// A bcrypt hash of a random value keeps unknown and inactive accounts on the same code path.
const dummyHash = '$2b$12$3pTYiRsFeCcwiYIugbiTZOvNVtVe4GBNvQ.SWD9OCnsKiy4yKXWDS';
const attemptWindow = 15 * 60 * 1_000;
const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(
    /^[a-z0-9_.-]{3,64}$/,
    'Tên đăng nhập cần 3–64 ký tự a–z, số, dấu chấm, gạch dưới hoặc gạch ngang.',
  );
const passwordSchema = z.string().refine((value) => value.length > 0 && !bcrypt.truncates(value));
const provisionSchema = z.object({
  username: usernameSchema,
  password: z
    .string()
    .refine(
      (value) => !bcrypt.truncates(value) && [...value].length >= 12,
      'Mật khẩu cần ít nhất 12 ký tự và tối đa 72 byte UTF-8.',
    ),
  role: z.enum(['ADMIN', 'LIBRARIAN', 'READER'], {
    error: 'Quyền phải là ADMIN, LIBRARIAN hoặc READER.',
  }),
  readerCode: readerSchema.shape.code.optional(),
});

export function needsReaderName(db, readerCode) {
  return !authRepository(db).findReaderByCode(readerCode);
}

export async function provisionUser(db, data) {
  const parsed = provisionSchema.safeParse(data);
  if (!parsed.success) throw new DomainError(parsed.error.issues[0].message, 422);
  const { username, password, role, readerCode } = parsed.data;
  const readerName = typeof data.readerName === 'string' ? data.readerName : undefined;
  if (role === 'READER' && !readerCode)
    throw new DomainError('Cần nhập mã độc giả cho tài khoản bạn đọc.', 422);
  if (role !== 'READER' && readerCode)
    throw new DomainError('Chỉ tài khoản bạn đọc mới dùng mã độc giả.', 422);

  const passwordHash = await bcrypt.hash(password, passwordCost);
  const repository = authRepository(db);
  try {
    return db
      .transaction(() => {
        let readerId = null;
        if (readerCode) {
          const existing = repository.findReaderByCode(readerCode);
          if (existing?.is_active) readerId = existing.id;
          else if (existing) {
            throw new DomainError('Không tìm thấy độc giả đang hoạt động với mã đã nhập.', 422);
          } else {
            const reader = readerSchema.safeParse({
              code: readerCode,
              full_name: readerName ?? '',
              email: '',
              phone: '',
            });
            if (!reader.success) throw new DomainError(reader.error.issues[0].message, 422);
            readerId = repository.createReader({
              code: reader.data.code,
              fullName: reader.data.full_name,
              nameSearch: normalizeSearch(reader.data.full_name),
              email: reader.data.email,
              phone: reader.data.phone,
              timestamp: new Date().toISOString(),
            });
          }
        }
        if (readerId !== null && repository.hasLinkedAccount(readerId))
          throw new DomainError('Độc giả này đã có tài khoản.');
        return repository.createUser({
          username,
          passwordHash,
          role,
          readerId,
          timestamp: new Date().toISOString(),
        });
      })
      .immediate();
  } catch (error) {
    if (error.code === 'SQLITE_CONSTRAINT_UNIQUE') {
      throw new DomainError('Tên đăng nhập đã tồn tại.');
    }
    throw error;
  }
}

export function authService(db) {
  const repository = authRepository(db);
  const reserveAttempt = db.transaction((ip, username, now) => {
    const scopes = [
      [`ip:${ip}`, 30],
      [`user:${ip}:${username}`, 5],
    ];
    repository.removeExpiredAttempts(now);
    let retryAt = 0;
    for (const [bucket, limit] of scopes) {
      const stored = repository.findAttempts(bucket);
      if (stored?.attempts >= limit) retryAt = Math.max(retryAt, stored.expires_at);
    }
    if (retryAt) return Math.ceil((retryAt - now) / 1_000);
    for (const [bucket] of scopes) repository.addAttempt(bucket, now + attemptWindow);
    return null;
  });

  return {
    currentUser(userId) {
      return userId === undefined ? null : (repository.findActiveUser(userId) ?? null);
    },
    async login(ip, data) {
      const username = usernameSchema.safeParse(data?.username);
      const password = passwordSchema.safeParse(data?.password);
      const retryAfter = reserveAttempt.immediate(ip, username.data ?? '', Date.now());
      if (retryAfter) return { retryAfter };
      const account = username.success ? repository.findLoginUser(username.data) : null;
      const matches = await bcrypt.compare(
        password.data ?? '',
        account?.password_hash ?? dummyHash,
      );
      if (!account || !password.success || !matches) return { user: null };
      repository.clearAttempts(`user:${ip}:${account.username}`);
      const { id, role } = account;
      return { user: { id, username: account.username, role } };
    },
  };
}
