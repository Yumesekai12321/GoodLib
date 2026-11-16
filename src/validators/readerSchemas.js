import { z } from 'zod';

const text = (max) =>
  z
    .string({ error: 'Vui lòng nhập thông tin dạng văn bản.' })
    .trim()
    .normalize()
    .max(max, `Tối đa ${max} ký tự.`);

const emailAddress = z.email();

export const readerSchema = z
  .object({
    code: text(32)
      .toUpperCase()
      .regex(/^[A-Z0-9_-]{1,32}$/, 'Mã gồm 1–32 chữ A–Z, số, dấu _ hoặc -.'),
    full_name: text(200).min(1, 'Vui lòng nhập họ và tên.'),
    email: text(200)
      .refine((value) => value === '' || emailAddress.safeParse(value).success, {
        error: 'Email không hợp lệ.',
      })
      .transform((value) => value || null)
      .default(null),
    phone: text(50)
      .transform((value) => value || null)
      .default(null),
  })
  .strict();

export function readerFieldErrors(error) {
  const errors = {};
  for (const issue of error.issues) {
    const key = issue.path[0] || '_form';
    errors[key] ??= key === '_form' ? 'Biểu mẫu chứa trường không được phép.' : issue.message;
  }
  return errors;
}
