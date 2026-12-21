/**
 * Address Service
 * Validates structured PH address components against the PSGC directory,
 * composes the stored address line, and checks delivery geography.
 *
 * When the PSGC directory is unreachable the service fails open: format-valid
 * codes and client-supplied names are accepted so saving keeps working.
 */
const defaultPsgc = require('./psgcService');
const { badRequest } = require('../middleware/errorHandler');
const {
  ADDRESS_MAX_LENGTH,
  composeAddress,
  sanitizeAddressComponents,
  isPsgcCode,
} = require('../utils/address');

function isDirectoryUnavailable(err) {
  return Boolean(err && (err.code === 'PSGC_UNAVAILABLE' || err.statusCode === 502 || err.statusCode === 503));
}

async function lookupCode(code, psgcService) {
  try {
    const details = await psgcService.getCodeDetails(code);
    return { available: true, details };
  } catch (err) {
    if (isDirectoryUnavailable(err)) return { available: false, details: null };
    throw err;
  }
}

/**
 * Validate components and build the stored payload.
 * Returns null when the components object is empty (clears a stored address),
 * otherwise { address, addressComponents }.
 */
async function buildAddressFromComponents(rawComponents, psgcService = defaultPsgc) {
  const normalized = sanitizeAddressComponents(rawComponents);
  if (!normalized) return null;

  const { available, details } = await lookupCode(normalized.barangayCode, psgcService);
  let resolved = normalized;

  if (available) {
    if (!details || details.level !== 'barangay') {
      throw badRequest('Selected barangay is not recognized.');
    }
    const ancestry = details.ancestry || {};
    const { region, province, cityMunicipality: city } = ancestry;

    if (!region || region.code !== normalized.regionCode) {
      throw badRequest('Selected barangay does not belong to the chosen region.');
    }
    if (!city || city.code !== normalized.cityCode) {
      throw badRequest('Selected barangay does not belong to the chosen city/municipality.');
    }
    const ancestryProvince = province?.code || null;
    if (ancestryProvince !== (normalized.provinceCode || null)) {
      throw badRequest('Selected barangay does not belong to the chosen province.');
    }

    resolved = {
      ...normalized,
      regionName: region.name || normalized.regionName,
      provinceName: province?.name || '',
      cityName: city.name || normalized.cityName,
      barangayName: details.name || normalized.barangayName,
    };
  } else if (
    !normalized.regionName
    || !normalized.cityName
    || !normalized.barangayName
    || (normalized.provinceCode && !normalized.provinceName)
  ) {
    // Fail open on the directory being down, but still need readable names
    // to compose the stored address line.
    throw badRequest('Address names are required while the address directory is unavailable.');
  }

  const address = composeAddress(resolved);
  if (!address) throw badRequest('Address is incomplete.');
  if (address.length > ADDRESS_MAX_LENGTH) throw badRequest('Address is too long.');
  return { address, addressComponents: resolved };
}

/**
 * Validate a delivery municipality code against the shop's address.
 * Returns { code, name }; name is null when the directory is unavailable.
 */
async function resolveDeliveryMunicipality(code, shopComponents = null, psgcService = defaultPsgc) {
  if (!isPsgcCode(code)) throw badRequest('Invalid delivery municipality code.');
  const normalizedCode = String(code).trim();
  const { available, details } = await lookupCode(normalizedCode, psgcService);
  if (!available) return { code: normalizedCode, name: null };

  if (!details || !['city', 'municipality'].includes(details.level)) {
    throw badRequest('Selected delivery municipality is not recognized.');
  }

  if (shopComponents?.provinceCode) {
    const provinceCode = details.ancestry?.province?.code || null;
    if (provinceCode !== shopComponents.provinceCode) {
      throw badRequest('Delivery municipality must be within your shop province.');
    }
  } else if (shopComponents?.regionCode) {
    const regionCode = details.ancestry?.region?.code || null;
    if (regionCode !== shopComponents.regionCode) {
      throw badRequest('Delivery municipality must be within your shop region.');
    }
  }

  return { code: normalizedCode, name: details.name };
}

/**
 * Validate that a barangay code belongs to the configured delivery
 * municipality. Returns the official barangay name, or null when the
 * directory is unavailable.
 */
async function resolveZoneBarangay(code, deliveryMunicipalityCode, psgcService = defaultPsgc) {
  if (!isPsgcCode(code)) throw badRequest('Invalid barangay code.');
  const normalizedCode = String(code).trim();
  const { available, details } = await lookupCode(normalizedCode, psgcService);
  if (!available) return null;

  if (!details || details.level !== 'barangay') {
    throw badRequest('Selected barangay is not recognized.');
  }
  if (deliveryMunicipalityCode) {
    const cityCode = details.ancestry?.cityMunicipality?.code || null;
    if (cityCode !== deliveryMunicipalityCode) {
      throw badRequest('Barangay must be within your delivery municipality.');
    }
  }
  return details.name;
}

module.exports = {
  buildAddressFromComponents,
  resolveDeliveryMunicipality,
  resolveZoneBarangay,
  isDirectoryUnavailable,
};
