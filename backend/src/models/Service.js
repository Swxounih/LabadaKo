/**
 * Service Model
 * Handles services and addons catalog
 */
const { query, queryOne, insert, execute } = require('../config/database');

/**
 * Convert service row
 */
function toService(row) {
  if (!row) return null;
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    description: row.description,
    pricePerKg: parseFloat(row.price_per_kg),
    minKg: parseFloat(row.min_kg),
    active: Boolean(row.active),
    sortOrder: row.sort_order,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/**
 * Convert addon row
 */
function toAddon(row) {
  if (!row) return null;
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    description: row.description,
    price: parseFloat(row.price),
    type: row.type, // 'flat' or 'percent'
    active: Boolean(row.active),
    sortOrder: row.sort_order,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

// ============ SERVICES ============

/**
 * Get all services (active only by default)
 */
async function getServices(activeOnly = true) {
  const where = activeOnly ? 'WHERE active = 1' : '';
  const rows = await query(
    `SELECT * FROM services ${where} ORDER BY sort_order, name`
  );
  return rows.map(toService);
}

/**
 * Get service by ID
 */
async function getServiceById(id) {
  const row = await queryOne('SELECT * FROM services WHERE id = ?', [id]);
  return toService(row);
}

/**
 * Get service by code
 */
async function getServiceByCode(code) {
  const row = await queryOne('SELECT * FROM services WHERE code = ?', [code]);
  return toService(row);
}

/**
 * Create service
 */
async function createService(data) {
  const { code, name, description, pricePerKg, minKg = 3, active = true, sortOrder = 0 } = data;
  const id = await insert(
    `INSERT INTO services (code, name, description, price_per_kg, min_kg, active, sort_order)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [code, name, description, pricePerKg, minKg, active ? 1 : 0, sortOrder]
  );
  return getServiceById(id);
}

/**
 * Update service
 */
async function updateService(id, updates) {
  const allowed = ['code', 'name', 'description', 'price_per_kg', 'min_kg', 'active', 'sort_order'];
  const set = [];
  const params = [];

  for (const [key, value] of Object.entries(updates)) {
    const dbKey = key.replace(/([A-Z])/g, '_$1').toLowerCase();
    if (allowed.includes(dbKey)) {
      set.push(`${dbKey} = ?`);
      params.push(value);
    }
  }

  if (set.length === 0) return getServiceById(id);

  params.push(id);
  await execute(`UPDATE services SET ${set.join(', ')} WHERE id = ?`, params);
  return getServiceById(id);
}

/**
 * Deactivate service (soft delete)
 */
async function deactivateService(id) {
  await execute('UPDATE services SET active = 0 WHERE id = ?', [id]);
  return getServiceById(id);
}

// ============ ADDONS ============

/**
 * Get all addons (active only by default)
 */
async function getAddons(activeOnly = true) {
  const where = activeOnly ? 'WHERE active = 1' : '';
  const rows = await query(
    `SELECT * FROM addons ${where} ORDER BY sort_order, name`
  );
  return rows.map(toAddon);
}

/**
 * Get addon by ID
 */
async function getAddonById(id) {
  const row = await queryOne('SELECT * FROM addons WHERE id = ?', [id]);
  return toAddon(row);
}

/**
 * Get addon by code
 */
async function getAddonByCode(code) {
  const row = await queryOne('SELECT * FROM addons WHERE code = ?', [code]);
  return toAddon(row);
}

/**
 * Get multiple addons by IDs
 */
async function getAddonsByIds(ids) {
  if (!ids.length) return [];
  const placeholders = ids.map(() => '?').join(',');
  const rows = await query(
    `SELECT * FROM addons WHERE id IN (${placeholders}) ORDER BY sort_order`,
    ids
  );
  return rows.map(toAddon);
}

/**
 * Create addon
 */
async function createAddon(data) {
  const { code, name, description, price, type = 'flat', active = true, sortOrder = 0 } = data;
  const id = await insert(
    `INSERT INTO addons (code, name, description, price, type, active, sort_order)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [code, name, description, price, type, active ? 1 : 0, sortOrder]
  );
  return getAddonById(id);
}

/**
 * Update addon
 */
async function updateAddon(id, updates) {
  const allowed = ['code', 'name', 'description', 'price', 'type', 'active', 'sort_order'];
  const set = [];
  const params = [];

  for (const [key, value] of Object.entries(updates)) {
    const dbKey = key.replace(/([A-Z])/g, '_$1').toLowerCase();
    if (allowed.includes(dbKey)) {
      set.push(`${dbKey} = ?`);
      params.push(value);
    }
  }

  if (set.length === 0) return getAddonById(id);

  params.push(id);
  await execute(`UPDATE addons SET ${set.join(', ')} WHERE id = ?`, params);
  return getAddonById(id);
}

/**
 * Deactivate addon
 */
async function deactivateAddon(id) {
  await execute('UPDATE addons SET active = 0 WHERE id = ?', [id]);
  return getAddonById(id);
}

module.exports = {
  // Services
  getServices,
  getServiceById,
  getServiceByCode,
  createService,
  updateService,
  deactivateService,
  toService,
  // Addons
  getAddons,
  getAddonById,
  getAddonByCode,
  getAddonsByIds,
  createAddon,
  updateAddon,
  deactivateAddon,
  toAddon,
};