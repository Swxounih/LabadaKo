/**
 * Shop-calendar helpers. Every date the staff sees is a Manila date,
 * regardless of the machine's timezone.
 */

export const SHOP_TZ = 'Asia/Manila';

/** Today's date as YYYY-MM-DD in the shop timezone. */
export function shopDate(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: SHOP_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);

  const get = (type) => parts.find((p) => p.type === type)?.value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}

/** Add whole days to a YYYY-MM-DD string without timezone drift. */
export function addDays(isoDate, days) {
  const [y, m, d] = isoDate.split('-').map(Number);
  const stamp = Date.UTC(y, m - 1, d) + days * 86400000;
  return new Date(stamp).toISOString().slice(0, 10);
}

/** Whole days from a to b (b - a). */
export function daysApart(from, to) {
  const [fy, fm, fd] = from.split('-').map(Number);
  const [ty, tm, td] = to.split('-').map(Number);
  return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / 86400000);
}

/** Every date in an inclusive range. */
export function eachDay(from, to) {
  const total = daysApart(from, to);
  if (total < 0) return [];
  return Array.from({ length: total + 1 }, (_, i) => addDays(from, i));
}

export const RANGE_PRESETS = [
  { key: 'today', label: 'Today' },
  { key: 'yesterday', label: 'Yesterday' },
  { key: 'week', label: 'Last 7 days' },
  { key: 'month', label: 'This month' },
];

export function rangeForPreset(preset, today = shopDate()) {
  switch (preset) {
    case 'yesterday': {
      const day = addDays(today, -1);
      return { from: day, to: day };
    }
    case 'week':
      return { from: addDays(today, -6), to: today };
    case 'month':
      return { from: `${today.slice(0, 8)}01`, to: today };
    case 'today':
    default:
      return { from: today, to: today };
  }
}

/** "11 Dec 2026" */
export function formatDateOnly(isoDate) {
  if (!isoDate) return '';
  return new Intl.DateTimeFormat('en-PH', {
    timeZone: SHOP_TZ,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date(`${isoDate}T12:00:00+08:00`));
}

/** "Thu, 11 Dec" */
export function formatDayHeading(isoDate) {
  if (!isoDate) return '';
  return new Intl.DateTimeFormat('en-PH', {
    timeZone: SHOP_TZ,
    weekday: 'short',
    day: '2-digit',
    month: 'short',
  }).format(new Date(`${isoDate}T12:00:00+08:00`));
}

/** "Thu" — for chart axes. */
export function formatWeekday(isoDate) {
  return new Intl.DateTimeFormat('en-PH', { timeZone: SHOP_TZ, weekday: 'short' }).format(
    new Date(`${isoDate}T12:00:00+08:00`)
  );
}

/** "11" — for compact chart labels. */
export function formatDayNumber(isoDate) {
  return new Intl.DateTimeFormat('en-PH', { timeZone: SHOP_TZ, day: '2-digit' }).format(
    new Date(`${isoDate}T12:00:00+08:00`)
  );
}

export function formatRangeLabel(from, to) {
  if (!from || !to) return 'Pick a range';
  if (from === to) return formatDateOnly(from);
  return `${formatDateOnly(from)} – ${formatDateOnly(to)}`;
}

/** Time of day in Manila, e.g. "4:13 PM". */
export function formatTimeOfDay(value) {
  if (!value) return '';
  return new Intl.DateTimeFormat('en-PH', {
    timeZone: SHOP_TZ,
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(new Date(value));
}

/** Greeting that matches the shop clock. */
export function greetingFor(date = new Date()) {
  const hour = Number(
    new Intl.DateTimeFormat('en-PH', { timeZone: SHOP_TZ, hour: 'numeric', hour12: false }).format(date)
  );
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}
