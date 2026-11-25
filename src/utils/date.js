const libraryCalendar = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Asia/Ho_Chi_Minh',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const dateString = (year, month, day) =>
  `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

export function libraryDate(instant) {
  const parts = Object.fromEntries(
    libraryCalendar.formatToParts(instant).map(({ type, value }) => [type, value]),
  );
  return dateString(parts.year, parts.month, parts.day);
}

export function addCalendarDays(date, days) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isSafeInteger(days))
    throw new RangeError('Expected an ISO calendar date and integer days.');
  const day = new Date(`${date}T00:00:00.000Z`);
  if (!Number.isFinite(+day) || day.toISOString().slice(0, 10) !== date)
    throw new RangeError('Invalid calendar date.');
  // The input is already a library-local calendar date. Use UTC only for date arithmetic.
  day.setUTCDate(day.getUTCDate() + days);
  if (!Number.isFinite(+day) || day.getUTCFullYear() < 0 || day.getUTCFullYear() > 9999)
    throw new RangeError('Calendar year out of range.');
  return day.toISOString().slice(0, 10);
}
