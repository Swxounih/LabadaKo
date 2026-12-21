/**
 * Address utilities
 * Structured Philippine address components (PSGC codes + names) and the
 * composed single-line address stored on receipts / tracking.
 */
const { badRequest } = require('../middleware/errorHandler');

const PSGC_CODE_RE = /^\d{10}$/;

const ADDRESS_MAX_LENGTH = 500;
const STREET_MAX_LENGTH = 200;
const NAME_MAX_LENGTH = 120;
const TEXT_FIELDS = ['regionName', 'provinceName', 'cityName', 'barangayName'];
const CODE_FIELDS = ['regionCode', 'provinceCode', 'cityCode', 'barangayCode'];

function isPsgcCode(value) {
  return (typeof value === 'string' || typeof value === 'number')
    && PSGC_CODE_RE.test(String(value).trim());
}

function cleanText(value) {
  return typeof value === 'string' ? value.trim() : '';
}

/**
 * Format a PSGC barangay name for display: "San Roque" -> "Brgy. San Roque",
 * leaving names already carrying a Barangay/Brgy prefix (e.g. Manila's
 * "Barangay 1") untouched.
 */
function formatBarangayName(name) {
  const text = cleanText(name);
  if (!text) return '';
  if (/^(barangay|brgy\.?)\b/i.test(text)) return text;
  return `Brgy. ${text}`;
}

/**
 * Compose a single-line postal address from components. The region is only
 * appended when there is no province (e.g. NCR).
 */
function composeAddress(components) {
  if (!components || typeof components !== 'object') return '';
  const street = cleanText(components.street);
  const barangay = formatBarangayName(components.barangayName);
  const city = cleanText(components.cityName);
  const province = cleanText(components.provinceName);
  const region = cleanText(components.regionName);

  const parts = [street, barangay, city];
  if (province) parts.push(province);
  else if (region) parts.push(region);
  return parts.filter(Boolean).join(', ');
}

function normalizeCode(value, label) {
  if (value === undefined || value === null || value === '') return null;
  const code = String(value).trim();
  if (!PSGC_CODE_RE.test(code)) throw badRequest(`Invalid ${label} code.`);
  return code;
}

function normalizeName(value, label) {
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string') throw badRequest(`Invalid ${label}.`);
  const text = value.trim();
  if (text.length > NAME_MAX_LENGTH) throw badRequest(`${label} is too long.`);
  return text;
}

/**
 * Validate the shape of client-supplied address components.
 * Throws badRequest on malformed input. Returns null when every field is
 * empty (used to clear a stored address), otherwise the cleaned object.
 *
 * A usable address requires regionCode, cityCode and barangayCode; the
 * province is optional (NCR / highly urbanised cities have none).
 * Names are optional here because they are resolved from PSGC by code.
 */
function sanitizeAddressComponents(input) {
  if (input === null || input === undefined) return null;
  if (typeof input !== 'object' || Array.isArray(input)) {
    throw badRequest('Invalid address components.');
  }

  let street = '';
  if (input.street !== undefined && input.street !== null) {
    if (typeof input.street !== 'string') throw badRequest('Invalid street address.');
    street = input.street.trim();
    if (street.length > STREET_MAX_LENGTH) throw badRequest('Street address is too long.');
  }

  const components = { street };
  for (const field of CODE_FIELDS) {
    const label = field.replace(/Code$/, '').replace(/([A-Z])/g, ' $1').toLowerCase();
    components[field] = normalizeCode(input[field], label);
  }
  components.regionName = normalizeName(input.regionName, 'Region name');
  components.provinceName = normalizeName(input.provinceName, 'Province name');
  components.cityName = normalizeName(input.cityName, 'City/municipality name');
  components.barangayName = normalizeName(input.barangayName, 'Barangay name');

  const hasAnyValue = street !== ''
    || CODE_FIELDS.some((field) => components[field])
    || TEXT_FIELDS.some((field) => components[field] !== '');
  if (!hasAnyValue) return null;

  if (!components.regionCode || !components.cityCode || !components.barangayCode) {
    throw badRequest('Select a region, city/municipality and barangay.');
  }
  if (components.provinceName && !components.provinceCode) {
    throw badRequest('Select a province.');
  }

  return components;
}

/** Parse a stored JSON components column into an object or null. */
function parseAddressComponents(raw) {
  if (!raw) return null;
  if (typeof raw === 'object') return raw;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

module.exports = {
  PSGC_CODE_RE,
  ADDRESS_MAX_LENGTH,
  STREET_MAX_LENGTH,
  NAME_MAX_LENGTH,
  isPsgcCode,
  formatBarangayName,
  composeAddress,
  sanitizeAddressComponents,
  parseAddressComponents,
};
