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

export function diffCalendarDays(startDate, endDate) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate))
    throw new RangeError('Expected ISO calendar dates.');
  const start = new Date(`${startDate}T00:00:00.000Z`);
  const end = new Date(`${endDate}T00:00:00.000Z`);
  if (
    !Number.isFinite(+start) ||
    !Number.isFinite(+end) ||
    start.toISOString().slice(0, 10) !== startDate ||
    end.toISOString().slice(0, 10) !== endDate
  )
    throw new RangeError('Invalid calendar date.');
  return Math.round((end.getTime() - start.getTime()) / 86_400_000);
}

const libraryDateTime = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Asia/Ho_Chi_Minh',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

export function formatLibraryDateTime(isoString) {
  if (!isoString) return '—';
  const instant = new Date(isoString);
  if (!Number.isFinite(+instant)) return String(isoString);
  const parts = Object.fromEntries(
    libraryDateTime.formatToParts(instant).map(({ type, value }) => [type, value]),
  );
  const hour = parts.hour === '24' ? '00' : parts.hour;
  return `${parts.year}-${parts.month}-${parts.day} ${hour}:${parts.minute}`;
}
