/**
 * Domain: Date Arithmetic
 * Pure functions; the shop's UTC offset is passed in.
 */

const DEFAULT_TZ_OFFSET_HOURS = 8; // Manila time (UTC+8)

/**
 * Whole days between two timestamps (floored)
 * @param {string|Date} from - Start date
 * @param {string|Date} to - End date
 * @returns {number} Number of whole days between dates
 */
function daysBetween(from, to) {
  const ms = new Date(to) - new Date(from);
  return Math.floor(ms / (1000 * 60 * 60 * 24));
}

/**
 * Convert an ISO timestamp to the shop's local calendar date (YYYY-MM-DD)
 * @param {string|Date} iso - ISO timestamp
 * @param {number} [offsetHours=8] - UTC offset in hours
 * @returns {string} Local date string (YYYY-MM-DD)
 */
function toLocalDate(iso, offsetHours = DEFAULT_TZ_OFFSET_HOURS) {
  const d = new Date(new Date(iso).getTime() + offsetHours * 3600 * 1000);
  return d.toISOString().slice(0, 10);
}

/**
 * Get current local date in shop timezone
 * @param {number} [offsetHours=8] - UTC offset in hours
 * @returns {string} Current local date (YYYY-MM-DD)
 */
function getLocalToday(offsetHours = DEFAULT_TZ_OFFSET_HOURS) {
  return toLocalDate(new Date(), offsetHours);
}

/**
 * Add whole days to an ISO calendar date (YYYY-MM-DD)
 * @param {string} isoDate - Start date
 * @param {number} days - Days to add (can be negative)
 * @returns {string} Resulting date
 */
function addDays(isoDate, days) {
  const [y, m, d] = isoDate.split('-').map(Number);
  const stamp = Date.UTC(y, m - 1, d) + days * 24 * 60 * 60 * 1000;
  return new Date(stamp).toISOString().slice(0, 10);
}

/**
 * Whole days between two ISO calendar dates (b - a)
 * @param {string} from - Start date
 * @param {string} to - End date
 * @returns {number} Day difference
 */
function daysApart(from, to) {
  const [fy, fm, fd] = from.split('-').map(Number);
  const [ty, tm, td] = to.split('-').map(Number);
  return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / 86400000);
}

/**
 * Every date in an inclusive range
 * @param {string} from - Start date
 * @param {string} to - End date
 * @returns {string[]} Dates in range
 */
function eachDay(from, to) {
  const total = daysApart(from, to);
  if (total < 0) return [];
  return Array.from({ length: total + 1 }, (_, i) => addDays(from, i));
}

/**
 * Format date for display (Philippines locale)
 * @param {string|Date} date - Date to format
 * @returns {string} Formatted date string
 */
function formatDisplayDate(date) {
  return new Date(date).toLocaleString('en-PH', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  });
}

/**
 * Format date as short date (Philippines locale)
 * @param {string|Date} date - Date to format
 * @returns {string} Formatted short date string
 */
function formatShortDate(date) {
  return new Date(date).toLocaleDateString('en-PH', {
    year: 'numeric',
    month: 'short',
    day: 'numeric'
  });
}

module.exports = {
  DEFAULT_TZ_OFFSET_HOURS,
  daysBetween,
  toLocalDate,
  getLocalToday,
  addDays,
  daysApart,
  eachDay,
  formatDisplayDate,
  formatShortDate,
};