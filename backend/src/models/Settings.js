/**
 * Settings Model
 * Handles business_settings (singleton table)
 */
const { queryOne, execute } = require('../config/database');

const SETTINGS_COLUMNS = `
  id, shop_name, address, phone, email,
  hours_monday, hours_tuesday, hours_wednesday, hours_thursday, hours_friday, hours_saturday, hours_sunday,
  timezone, currency, receipt_footer, updated_at
`;

/**
 * Convert settings row
 */
function toSettings(row) {
  if (!row) return null;
  return {
    id: row.id,
    shopName: row.shop_name,
    address: row.address,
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
    'shop_name', 'address', 'phone', 'email',
    'hours_monday', 'hours_tuesday', 'hours_wednesday', 'hours_thursday', 'hours_friday', 'hours_saturday', 'hours_sunday',
    'timezone', 'currency', 'receipt_footer'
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
    if (allowed.includes(dbKey)) {
      set.push(`${dbKey} = ?`);
      params.push(value);
    }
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
};