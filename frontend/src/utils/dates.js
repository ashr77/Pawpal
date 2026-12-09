/**
 * Calendar-date helpers for date-only values ('YYYY-MM-DD').
 *
 * Never use `new Date().toISOString().split('T')[0]` for "today": that is the UTC
 * date, which is still yesterday in Dhaka between 00:00 and 06:00. The backend
 * calculates reminders in Asia/Dhaka, so the UI uses the same time zone.
 */
export const BUSINESS_TIME_ZONE = 'Asia/Dhaka';

/** Today's date in the PawPal business time zone, as YYYY-MM-DD. */
export function todayISO(timeZone = BUSINESS_TIME_ZONE) {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}

/** Accepts 'YYYY-MM-DD' (or an ISO timestamp) and returns just the 'YYYY-MM-DD' part. */
export function toISODate(value) {
  if (!value) return '';
  return String(value).slice(0, 10);
}

/** Whole days from today (business time zone) until `iso`. Negative means it is in the past. */
export function daysUntil(iso, today = todayISO()) {
  const utc = (s) => {
    const [y, m, d] = toISODate(s).split('-').map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((utc(iso) - utc(today)) / 86400000);
}

/** Formats a timestamp (ISO with time) as a date in the business time zone, e.g. "10 Dec 2026". */
export function formatTimestampDate(value, timeZone = BUSINESS_TIME_ZONE) {
  if (!value) return '';
  return new Date(value).toLocaleDateString(undefined, { timeZone, day: 'numeric', month: 'short', year: 'numeric' });
}

/** Approximate age text from a birth date. */
export function ageFrom(dobValue) {
  const iso = toISODate(dobValue);
  if (!iso) return 'Age unknown';
  const [by, bm] = iso.split('-').map(Number);
  const [ty, tm] = todayISO().split('-').map(Number);
  const diffMonths = (ty - by) * 12 + (tm - bm);
  if (diffMonths < 1) return 'Less than 1 month';
  if (diffMonths < 12) return `${diffMonths} month${diffMonths > 1 ? 's' : ''} old`;
  const years = Math.floor(diffMonths / 12);
  const remainingMonths = diffMonths % 12;
  return remainingMonths > 0
    ? `${years} yr${years > 1 ? 's' : ''} ${remainingMonths} mo`
    : `${years} year${years > 1 ? 's' : ''} old`;
}
