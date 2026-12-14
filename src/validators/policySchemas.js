import { z } from 'zod';

const integer = (min, max, message) =>
  z
    .string({ error: message })
    .trim()
    .regex(/^\d+$/, message)
    .transform(Number)
    .pipe(z.number().int().min(min, message).max(max, message));

export const policySchema = z
  .strictObject({
    max_open_loans: integer(1, 50, 'Số bản mượn tối đa phải là số nguyên từ 1 đến 50.'),
    loan_days: integer(1, 365, 'Số ngày mượn mặc định phải là số nguyên từ 1 đến 365.'),
    max_renewals: integer(0, 10, 'Số lần gia hạn tối đa phải là số nguyên từ 0 đến 10.'),
    renewal_days: integer(1, 365, 'Số ngày gia hạn thêm phải là số nguyên từ 1 đến 365.'),
    fine_per_day: integer(0, 1000000, 'Tiền phạt mỗi ngày phải là số nguyên từ 0 đến 1.000.000.'),
    max_fine_per_loan: integer(
      0,
      10000000,
      'Mức phạt tối đa phải là số nguyên từ 0 đến 10.000.000.',
    ),
    reservation_hold_hours: integer(
      1,
      168,
      'Thời gian giữ đặt mượn phải là số nguyên từ 1 đến 168 giờ.',
    ),
    policyVersion: z
      .string()
      .regex(/^[0-9a-f]{64}$/, 'Hãy tải lại trang để lấy phiên bản cấu hình mới nhất.')
      .optional(),
  })
  .refine(
    (data) =>
      data.fine_per_day === 0 ||
      data.max_fine_per_loan === 0 ||
      data.max_fine_per_loan >= data.fine_per_day,
    {
      path: ['max_fine_per_loan'],
      message:
        'Mức phạt tối đa không được nhỏ hơn tiền phạt mỗi ngày (hoặc đặt 0 để không giới hạn).',
    },
  );

export function policyFieldErrors(error) {
  const errors = {};
  for (const issue of error.issues) {
    const key = issue.path[0] || '_form';
    errors[key] ??= key === '_form' ? 'Biểu mẫu chứa trường không được phép.' : issue.message;
  }
  return errors;
}
