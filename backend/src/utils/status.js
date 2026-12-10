/**
 * Domain: Order Lifecycle Status Machine
 * Orders only move one step forward.
 */

// Status progression order
const STATUSES = ['received', 'washing', 'ready', 'claimed'];

/**
 * Get the next valid status
 * @param {string} current - Current status
 * @returns {string|null} Next status or null if at end
 */
function nextStatus(current) {
  const i = STATUSES.indexOf(current);
  return i >= 0 && i < STATUSES.length - 1 ? STATUSES[i + 1] : null;
}

/**
 * Check if a status transition is valid
 * @param {string} from - Current status
 * @param {string} to - Target status
 * @returns {boolean} True if valid transition
 */
function isValidTransition(from, to) {
  return nextStatus(from) === to;
}

/**
 * Get all valid statuses
 * @returns {string[]} Array of status strings
 */
function getAllStatuses() {
  return [...STATUSES];
}

/**
 * Get status display label
 * @param {string} status - Status key
 * @returns {string} Human-readable label
 */
function getStatusLabel(status) {
  const labels = {
    received: 'Received',
    washing: 'Washing',
    ready: 'Ready for Pickup',
    claimed: 'Claimed'
  };
  return labels[status] || status;
}

/**
 * Get status badge CSS class (for frontend)
 * @param {string} status - Status key
 * @returns {string} CSS class name
 */
function getStatusBadgeClass(status) {
  const classes = {
    received: 'bg-slate-100 text-slate-700',
    washing: 'bg-amber-100 text-amber-700',
    ready: 'bg-green-100 text-green-700',
    claimed: 'bg-sky-100 text-sky-700'
  };
  return classes[status] || 'bg-gray-100 text-gray-700';
}

module.exports = {
  STATUSES,
  nextStatus,
  isValidTransition,
  getAllStatuses,
  getStatusLabel,
  getStatusBadgeClass,
};