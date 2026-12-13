import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { readerSchema } from './readerSchemas.js';

const usernameSchema = z
  .string({ error: 'Cần nhập tên đăng nhập.' })
  .trim()
  .toLowerCase()
  .regex(
    /^[a-z0-9_.-]{3,64}$/,
    'Tên đăng nhập cần 3–64 ký tự a–z, số, dấu chấm, gạch dưới hoặc gạch ngang.',
  );

const passwordSchema = z
  .string({ error: 'Cần nhập mật khẩu.' })
  .refine(
    (value) => !bcrypt.truncates(value) && [...value].length >= 12,
    'Mật khẩu cần ít nhất 12 ký tự và tối đa 72 byte UTF-8.',
  );

const roleSchema = z.enum(['ADMIN', 'LIBRARIAN', 'READER'], {
  error: 'Quyền phải là ADMIN, LIBRARIAN hoặc READER.',
});

const readerModeSchema = z.enum(['existing', 'new']).default('existing');

export const createUserFormSchema = z
  .object({
    username: usernameSchema,
    password: passwordSchema,
    role: roleSchema,
    reader_mode: z.preprocess(
      (value) => (value === undefined || value === '' ? 'existing' : String(value).trim()),
      readerModeSchema,
    ),
    existing_reader_code: z.preprocess(
      (value) => (typeof value === 'string' ? value.trim().toUpperCase() : ''),
      z.string(),
    ),
    new_reader_code: z.preprocess(
      (value) => (typeof value === 'string' ? value.trim().toUpperCase() : ''),
      z.string(),
    ),
    new_reader_name: z.preprocess(
      (value) => (typeof value === 'string' ? value.trim() : ''),
      z.string(),
    ),
  })
  .superRefine((data, ctx) => {
    if (data.role !== 'READER') return;
    if (data.reader_mode === 'existing') {
      const codeCheck = readerSchema.shape.code.safeParse(data.existing_reader_code);
      if (!codeCheck.success) {
        ctx.addIssue({
          code: 'custom',
          path: ['existing_reader_code'],
          message: 'Chọn một thẻ độc giả đang hoạt động chưa có tài khoản.',
        });
      }
      return;
    }
    const codeCheck = readerSchema.shape.code.safeParse(data.new_reader_code);
    if (!codeCheck.success) {
      ctx.addIssue({
        code: 'custom',
        path: ['new_reader_code'],
        message: codeCheck.error.issues[0].message,
      });
    }
    const nameCheck = readerSchema.shape.full_name.safeParse(data.new_reader_name);
    if (!nameCheck.success) {
      ctx.addIssue({
        code: 'custom',
        path: ['new_reader_name'],
        message: nameCheck.error.issues[0].message,
      });
    }
  });

export const toggleUserStatusSchema = z.object({
  action: z.enum(['lock', 'unlock'], { error: 'Thao tác trạng thái không hợp lệ.' }),
});

export function userFieldErrors(error) {
  const errors = {};
  for (const issue of error.issues) {
    const key = issue.path[0] ?? '_form';
    if (!errors[key]) errors[key] = issue.message;
  }
  return errors;
}
