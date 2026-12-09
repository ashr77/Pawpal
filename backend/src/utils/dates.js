/**
 * Calendar-date helpers (date-only values, no time of day, no time zone).
 *
 * PawPal stores pet birth dates and health-record dates as PostgreSQL DATE and
 * exchanges them as 'YYYY-MM-DD' strings. They are never converted through a JS
 * Date at midnight UTC, because that shifts the day for users east of UTC
 * (Dhaka is UTC+6), which caused the "one day early" bug.
 */

/** Business time zone for calendar-based reminders (PawPal operates in Bangladesh). */
const BUSINESS_TIME_ZONE = 'Asia/Dhaka';

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

function isLeapYear(y) {
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
}

/** True only for a real calendar date written as YYYY-MM-DD (rejects 2026-02-30, 2025-02-29, 2026-13-01). */
function isValidCalendarDate(value) {
  if (typeof value !== 'string') return false;
  const m = ISO_DATE.exec(value);
  if (!m) return false;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (y < 1900 || y > 2100 || mo < 1 || mo > 12 || d < 1) return false;
  const days = [31, isLeapYear(y) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][mo - 1];
  return d <= days;
}

// Test-only clock override (see setClockForTests). Production always uses the real time.
let clockOverride = null;

function currentTime() {
  return clockOverride ? clockOverride() : new Date();
}

/** Tests: freeze "now" (pass a Date or ISO string), or pass null to restore the real clock. */
function setClockForTests(value) {
  if (!require('../config/test-safety').isTestContext()) {
    throw new Error('setClockForTests is only available in tests');
  }
  clockOverride = value === null ? null : () => new Date(value);
}

/** Today's calendar date in the business time zone, as YYYY-MM-DD. `now` is injectable for tests. */
function todayInBusinessZone(now = currentTime(), timeZone = BUSINESS_TIME_ZONE) {
  // en-CA formats as YYYY-MM-DD.
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

/** Whole days from `fromIso` to `toIso` (both YYYY-MM-DD). */
function daysBetween(fromIso, toIso) {
  const toUtc = (s) => {
    const [y, m, d] = s.split('-').map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((toUtc(toIso) - toUtc(fromIso)) / 86400000);
}

/**
 * FR-16 reminder category for a next-due date relative to `today` (both YYYY-MM-DD):
 *   before today -> Overdue, today -> Due Today, 1..7 days ahead -> Upcoming, later -> Future.
 */
function classifyDueDate(dueIso, todayIso) {
  const days = daysBetween(todayIso, dueIso);
  if (days < 0) return { status: 'Overdue', days };
  if (days === 0) return { status: 'Due Today', days };
  if (days <= 7) return { status: 'Upcoming', days };
  return { status: 'Future', days };
}

/** Add whole days to a YYYY-MM-DD string (pure calendar arithmetic, no time zone involved). */
function addDays(isoDate, days) {
  const [y, m, d] = isoDate.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + days));
  return t.toISOString().slice(0, 10);
}

module.exports = {
  BUSINESS_TIME_ZONE,
  isValidCalendarDate,
  todayInBusinessZone,
  addDays,
  daysBetween,
  classifyDueDate,
  setClockForTests,
};
