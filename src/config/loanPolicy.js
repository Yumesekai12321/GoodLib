export const MAX_OPEN_LOANS = 5;
export const LOAN_DAYS = 14;
export const MAX_RENEWALS = 1;
export const RENEWAL_DAYS = 14;
export const FINE_PER_DAY = 2000;
export const MAX_FINE_PER_LOAN = 200000;
export const RESERVATION_HOLD_HOURS = 24;

export const DEFAULT_LOAN_POLICY = Object.freeze({
  max_open_loans: MAX_OPEN_LOANS,
  loan_days: LOAN_DAYS,
  max_renewals: MAX_RENEWALS,
  renewal_days: RENEWAL_DAYS,
  fine_per_day: FINE_PER_DAY,
  max_fine_per_loan: MAX_FINE_PER_LOAN,
  reservation_hold_hours: RESERVATION_HOLD_HOURS,
});
