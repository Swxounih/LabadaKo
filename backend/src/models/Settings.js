/**
 * Settings Model
 * Handles business_settings (singleton table)
 */
const { queryOne, execute } = require('../config/database');
const { DEFAULT_DELIVERY_SLOTS } = require('../utils/delivery');
const { parseAddressComponents } = require('../utils/address');

const SETTINGS_COLUMNS = `
  id, shop_name, address, address_components, phone, email,
  hours_monday, hours_tuesday, hours_wednesday, hours_thursday, hours_friday, hours_saturday, hours_sunday,
  timezone, currency, receipt_footer,
  delivery_enabled, delivery_municipality, delivery_municipality_code, delivery_slots, delivery_instructions, updated_at
`;

function parseSlots(raw) {
  if (!raw) return [...DEFAULT_DELIVERY_SLOTS];
  if (Array.isArray(raw)) return raw;
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      const cleaned = parsed.map((s) => String(s).trim()).filter(Boolean);
      return cleaned.length ? cleaned : [...DEFAULT_DELIVERY_SLOTS];
    }
  } catch {
    // fall through to default
  }
  return [...DEFAULT_DELIVERY_SLOTS];
}

/**
 * Convert settings row
 */
function toSettings(row) {
  if (!row) return null;
  return {
    id: row.id,
    shopName: row.shop_name,
    address: row.address,
    addressComponents: parseAddressComponents(row.address_components),
    phone: row.phone,
    email: row.email,
    hours: {
      monday: row.hours_monday,
      tuesday: row.hours_tuesday,
      wednesday: row.hours_wednesday,
      thursday: row.hours_thursday,
      friday: row.hours_friday,
      saturday: row.hours_saturday,
      sunday: row.hours_sunday,
    },
    timezone: row.timezone,
    currency: row.currency,
    receiptFooter: row.receipt_footer,
    deliveryEnabled: row.delivery_enabled === undefined || row.delivery_enabled === null
      ? true
      : Boolean(row.delivery_enabled),
    deliveryMunicipality: row.delivery_municipality || 'Your Municipality',
    deliveryMunicipalityCode: row.delivery_municipality_code || null,
    deliverySlots: parseSlots(row.delivery_slots),
    deliveryInstructions: row.delivery_instructions || '',
    updatedAt: row.updated_at,
  };
}

/**
 * Get settings (singleton)
 */
async function getSettings() {
  const row = await queryOne(`SELECT ${SETTINGS_COLUMNS} FROM business_settings WHERE id = 1`);
  return toSettings(row);
}

/**
 * Update settings
 */
async function updateSettings(updates) {
  const allowed = [
    'shop_name', 'address', 'address_components', 'phone', 'email',
    'hours_monday', 'hours_tuesday', 'hours_wednesday', 'hours_thursday', 'hours_friday', 'hours_saturday', 'hours_sunday',
    'timezone', 'currency', 'receipt_footer',
    'delivery_enabled', 'delivery_municipality', 'delivery_municipality_code',
    'delivery_slots', 'delivery_instructions'
  ];

  const set = [];
  const params = [];

  // Accept nested { hours: { monday, ... } } payloads by flattening to columns
  const flattened = { ...updates };
  if (updates.hours && typeof updates.hours === 'object') {
    for (const [day, hours] of Object.entries(updates.hours)) {
      flattened[`hours_${day.toLowerCase()}`] = hours;
    }
    delete flattened.hours;
  }

  for (const [key, value] of Object.entries(flattened)) {
    const dbKey = key.replace(/([A-Z])/g, '_$1').toLowerCase();
    if (!allowed.includes(dbKey)) continue;

    let dbValue = value;
    if (dbKey === 'delivery_enabled') {
      dbValue = value ? 1 : 0;
    } else if (dbKey === 'delivery_slots') {
      let slots = value;
      if (typeof slots === 'string') {
        try {
          slots = JSON.parse(slots);
        } catch {
          slots = String(slots).split(',').map((s) => s.trim());
        }
      }
      if (!Array.isArray(slots)) slots = [];
      const cleaned = slots.map((s) => String(s).trim()).filter(Boolean);
      dbValue = JSON.stringify(cleaned.length ? cleaned : DEFAULT_DELIVERY_SLOTS);
    } else if (dbKey === 'delivery_municipality') {
      dbValue = String(value || '').trim() || 'Your Municipality';
    } else if (dbKey === 'delivery_municipality_code') {
      dbValue = value ? String(value).trim() : null;
    } else if (dbKey === 'address_components') {
      dbValue = value ? JSON.stringify(value) : null;
    } else if (dbKey === 'delivery_instructions') {
      dbValue = value ? String(value) : null;
    }

    set.push(`${dbKey} = ?`);
    params.push(dbValue);
  }

  if (set.length === 0) return getSettings();

  // Singleton: always WHERE id = 1
  await execute(`UPDATE business_settings SET ${set.join(', ')} WHERE id = 1`, params);
  return getSettings();
}

/**
 * Get hours for a specific day
 */
async function getHoursForDay(day) {
  const dayMap = {
    monday: 'hours_monday',
    tuesday: 'hours_tuesday',
    wednesday: 'hours_wednesday',
    thursday: 'hours_thursday',
    friday: 'hours_friday',
    saturday: 'hours_saturday',
    sunday: 'hours_sunday',
  };
  const col = dayMap[day.toLowerCase()];
  if (!col) return null;

  const row = await queryOne(`SELECT ${col} as hours FROM business_settings WHERE id = 1`);
  return row?.hours || null;
}

/**
 * Check if shop is open on a given day
 */
async function isOpenOnDay(day) {
  const hours = await getHoursForDay(day);
  return hours && hours.toUpperCase() !== 'CLOSED' && hours.trim() !== '';
}

module.exports = {
  getSettings,
  updateSettings,
  getHoursForDay,
  isOpenOnDay,
  toSettings,
  parseSlots,
};
