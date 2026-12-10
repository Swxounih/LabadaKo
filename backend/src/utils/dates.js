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
  formatDisplayDate,
  formatShortDate,
};