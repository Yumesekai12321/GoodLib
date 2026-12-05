import { z } from 'zod';
import { MAX_OPEN_LOANS } from '../config/loanPolicy.js';
import { idSchema } from './bookSchemas.js';

export const loanListSchema = z.object({
  status: z.enum(['all', 'open', 'returned']).default('all'),
  page: idSchema.pipe(z.number().max(1000000)).default(1),
});

const circulationCode = z
  .string()
  .trim()
  .normalize()
  .toUpperCase()
  .regex(/^[A-Z0-9_-]{1,32}$/);

export const borrowSchema = z.strictObject({
  readerId: idSchema,
  bookId: idSchema,
});

export const scanBorrowSchema = z.strictObject({
  readerCode: circulationCode,
  copyCode: circulationCode,
});

export function createBatchBorrowSchema(maxCopies = MAX_OPEN_LOANS) {
  return z.strictObject({
    readerCode: circulationCode,
    copyCodes: z
      .string()
      .max(maxCopies * 34)
      .transform((value) => value.trim().split(/\s+/u))
      .pipe(z.array(circulationCode).min(1).max(maxCopies)),
  });
}

export const batchBorrowSchema = createBatchBorrowSchema(MAX_OPEN_LOANS);

export const scanReturnSchema = z.strictObject({
  copyCode: circulationCode,
});

export const loanConfirmationSchema = z.strictObject({
  confirm: z.literal('yes'),
});
