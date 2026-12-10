/**
 * Utility Functions
 * Formatters and helpers for the frontend
 */

/**
 * Format number as Philippine Peso
 * @param {number} amount - Amount to format
 * @returns {string} Formatted currency string
 */
export function formatPeso(amount) {
  if (amount === null || amount === undefined || isNaN(amount)) {
    return '₱0.00';
  }
  return '₱' + Number(amount).toLocaleString('en-PH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

/**
 * Format date for display (Philippines locale)
 * @param {string|Date} date - Date to format
 * @param {Object} options - Intl.DateTimeFormat options
 * @returns {string} Formatted date string
 */
export function formatDate(date, options = {}) {
  if (!date) return '';
  const defaultOptions = {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Manila',
    ...options,
  };
  return new Date(date).toLocaleString('en-PH', defaultOptions);
}

/**
 * Format short date (no time)
 * @param {string|Date} date - Date to format
 * @returns {string} Formatted short date
 */
export function formatShortDate(date) {
  return formatDate(date, { hour: undefined, minute: undefined });
}

/**
 * Format relative time (e.g., "2 hours ago")
 * @param {string|Date} date - Date to compare
 * @returns {string} Relative time string
 */
export function formatRelativeTime(date) {
  if (!date) return '';

  const now = new Date();
  const then = new Date(date);
  const diffMs = now - then;
  const diffSecs = Math.floor(diffMs / 1000);
  const diffMins = Math.floor(diffSecs / 60);
  const diffHours = Math.floor(diffMins / 60);
  const diffDays = Math.floor(diffHours / 24);

  if (diffSecs < 60) return 'just now';
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays < 7) return `${diffDays}d ago`;

  return formatShortDate(date);
}

/**
 * Get status label for display
 * @param {string} status - Status key
 * @returns {string} Human-readable label
 */
export function getStatusLabel(status) {
  const labels = {
    received: 'Received',
    washing: 'Washing',
    ready: 'Ready for Pickup',
    claimed: 'Claimed',
  };
  return labels[status] || status;
}

/**
 * Get service label for display
 * @param {string} serviceType - Service type key
 * @returns {string} Human-readable label
 */
export function getServiceLabel(serviceType) {
  const labels = {
    wash_only: 'Wash Only',
    wash_dry: 'Wash & Dry',
    wash_dry_fold: 'Wash, Dry & Fold',
    dry_clean: 'Dry Clean',
    ironing: 'Ironing Only',
  };
  return labels[serviceType] || serviceType;
}

/**
 * Get addon label for display
 * @param {string} addon - Addon key
 * @returns {string} Human-readable label
 */
export function getAddonLabel(addon) {
  const labels = {
    fabric_conditioner: 'Fabric Conditioner',
    stain_treatment: 'Stain Treatment',
    extra_detergent: 'Extra Detergent',
  };
  return labels[addon] || addon.replace(/_/g, ' ');
}

/**
 * Truncate text with ellipsis
 * @param {string} text - Text to truncate
 * @param {number} maxLength - Maximum length
 * @returns {string} Truncated text
 */
export function truncate(text, maxLength = 30) {
  if (!text || text.length <= maxLength) return text;
  return text.slice(0, maxLength - 1) + '…';
}

/**
 * Generate initials from name
 * @param {string} name - Full name
 * @returns {string} Initials (max 2 chars)
 */
export function getInitials(name) {
  if (!name) return '?';
  return name
    .split(' ')
    .map(n => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);
}

/**
 * Debounce function
 * @param {Function} fn - Function to debounce
 * @param {number} delay - Delay in ms
 * @returns {Function} Debounced function
 */
export function debounce(fn, delay = 300) {
  let timeoutId;
  return (...args) => {
    clearTimeout(timeoutId);
    timeoutId = setTimeout(() => fn(...args), delay);
  };
}

/**
 * Class name utility (simple version of clsx)
 * @param {...(string|Object|Array)} args - Class names
 * @returns {string} Combined class names
 */
export function cn(...args) {
  return args
    .flat()
    .filter(Boolean)
    .map(arg => {
      if (typeof arg === 'string') return arg;
      if (typeof arg === 'object') {
        return Object.entries(arg)
          .filter(([, v]) => v)
          .map(([k]) => k)
          .join(' ');
      }
      return '';
    })
    .join(' ');
}

export default {
  formatPeso,
  formatDate,
  formatShortDate,
  formatRelativeTime,
  getStatusLabel,
  getServiceLabel,
  getAddonLabel,
  truncate,
  getInitials,
  debounce,
  cn,
};