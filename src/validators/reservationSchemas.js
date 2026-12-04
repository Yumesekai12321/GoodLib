import { z } from 'zod';
import { idSchema } from './bookSchemas.js';

export const reservationListSchema = z.object({
  status: z
    .enum(['all', 'pending', 'confirmed', 'cancelled', 'rejected', 'expired'])
    .default('all'),
  page: idSchema.pipe(z.number().max(1000000)).default(1),
});

export const reservationActionSchema = z.strictObject({
  confirm: z.literal('yes'),
});

export const confirmReservationSchema = z.strictObject({
  confirm: z.literal('yes'),
  copyCode: z
    .string()
    .trim()
    .normalize()
    .toUpperCase()
    .regex(/^(?:[A-Z0-9_-]{1,32})?$/, 'Mã vạch gồm 1–32 chữ A–Z, số, dấu _ hoặc -.')
    .default(''),
});
