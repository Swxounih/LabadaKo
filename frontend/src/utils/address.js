/**
 * Address helpers for the PSGC-backed address picker.
 * Mirrors backend/src/utils/address.js so live previews match the stored line.
 */

export const EMPTY_ADDRESS_STATE = { mode: 'picker', components: null, manualText: '' };

export function formatBarangayName(name) {
  const text = String(name || '').trim();
  if (!text) return '';
  if (/^(barangay|brgy\.?)\b/i.test(text)) return text;
  return `Brgy. ${text}`;
}

export function composeAddress(components) {
  if (!components) return '';
  const street = String(components.street || '').trim();
  const barangay = formatBarangayName(components.barangayName);
  const city = String(components.cityName || '').trim();
  const province = String(components.provinceName || '').trim();
  const region = String(components.regionName || '').trim();

  const parts = [street, barangay, city].filter(Boolean);
  if (province) parts.push(province);
  else if (region) parts.push(region);
  return parts.join(', ');
}

export function emptyAddressComponents() {
  return {
    street: '',
    regionCode: '',
    regionName: '',
    provinceCode: '',
    provinceName: '',
    cityCode: '',
    cityName: '',
    barangayCode: '',
    barangayName: '',
  };
}

export function normalizeAddressComponents(components) {
  if (!components || typeof components !== 'object') return emptyAddressComponents();
  return {
    street: components.street || '',
    regionCode: components.regionCode || '',
    regionName: components.regionName || '',
    provinceCode: components.provinceCode || '',
    provinceName: components.provinceName || '',
    cityCode: components.cityCode || '',
    cityName: components.cityName || '',
    barangayCode: components.barangayCode || '',
    barangayName: components.barangayName || '',
  };
}

/**
 * Build picker state from a saved record ({ address, addressComponents }).
 * Records saved before the directory existed (text only) open in manual mode
 * so the stored address is never lost.
 */
export function isAddressStateEmpty(state) {
  if (!state) return true;
  if (state.mode === 'manual') return !String(state.manualText || '').trim();
  const c = state.components;
  if (!c) return true;
  return !(
    String(c.street || '').trim()
    || c.regionCode
    || c.provinceCode
    || c.cityCode
    || c.barangayCode
  );
}

export function addressStateFromRecord(record) {
  const components = record?.addressComponents;
  if (components && typeof components === 'object' && components.barangayCode) {
    return { mode: 'picker', components: normalizeAddressComponents(components), manualText: '' };
  }
  const legacy = String(record?.address || '').trim();
  if (legacy) return { mode: 'manual', components: null, manualText: legacy };
  return { ...EMPTY_ADDRESS_STATE, components: null };
}

export function validateAddressState(state, { required = false, requireStreet = false } = {}) {
  if (!state || state.mode === 'manual') {
    const text = String(state?.manualText || '').trim();
    if (required && !text) return 'Enter the address.';
    return null;
  }
  const c = state.components;
  const touched = Boolean(c && (c.street || c.regionCode || c.provinceCode || c.cityCode || c.barangayCode));
  if (!touched) {
    return required ? 'Select a region, city/municipality and barangay.' : null;
  }
  if (!c.regionCode || !c.cityCode || !c.barangayCode) {
    return 'Complete the address: select a region, city/municipality and barangay.';
  }
  if (requireStreet && !String(c.street || '').trim()) {
    return 'Enter the street / house / unit no.';
  }
  return null;
}

/** API payload fields ({ address, addressComponents }) for the saved state. */
export function addressStateToPayload(state) {
  if (!state) return { address: '', addressComponents: null };
  if (state.mode === 'manual') {
    return { address: String(state.manualText || '').trim(), addressComponents: null };
  }
  const c = state.components;
  if (!c || !c.barangayCode) {
    return { address: String(c?.street || '').trim(), addressComponents: null };
  }
  return { address: composeAddress(c), addressComponents: c };
}
