import { diffCalendarDays } from './date.js';

const vndFormatter = new Intl.NumberFormat('vi-VN');

export function calculateOverdueFine({ dueOn, asOfDate, finePerDay, maxFinePerLoan }) {
  if (!dueOn || !asOfDate || asOfDate <= dueOn) {
    return { overdueDays: 0, fineAmount: 0 };
  }
  const overdueDays = diffCalendarDays(dueOn, asOfDate);
  if (overdueDays <= 0) {
    return { overdueDays: 0, fineAmount: 0 };
  }
  const rate = Math.max(0, Number(finePerDay) || 0);
  const cap = Math.max(0, Number(maxFinePerLoan) || 0);
  const raw = overdueDays * rate;
  const fineAmount = cap > 0 ? Math.min(raw, cap) : raw;
  return { overdueDays, fineAmount };
}

export function formatVnd(amount) {
  const safeAmount = Number.isFinite(Number(amount)) ? Math.trunc(Number(amount)) : 0;
  return `${vndFormatter.format(safeAmount)} ₫`;
}
