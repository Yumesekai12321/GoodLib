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

const checkoutPreview = z.string().regex(/^\d{4}-\d{2}-\d{2}:\d{4}-\d{2}-\d{2}$/);
export const operationIdSchema = z.uuid();

export const borrowSchema = z.strictObject({
  checkoutPreview,
  operationId: operationIdSchema,
  readerId: idSchema,
  bookId: idSchema,
});

export const scanBorrowSchema = z.strictObject({
  checkoutPreview,
  readerCode: circulationCode,
  copyCode: circulationCode,
});

export function createBatchBorrowSchema(maxCopies = MAX_OPEN_LOANS) {
  return z.strictObject({
    checkoutPreview,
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

export const returnConfirmationSchema = z.strictObject({
  confirm: z.literal('yes'),
  finePreview: z.string().regex(/^\d{1,16}:\d{1,16}$/),
});

export const renewalConfirmationSchema = z.strictObject({
  confirm: z.literal('yes'),
  renewalPreview: z.string().regex(/^\d{4}-\d{2}-\d{2}:\d{4}-\d{2}-\d{2}:\d{1,2}$/),
});
