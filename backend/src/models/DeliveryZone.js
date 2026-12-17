/**
 * DeliveryZone Model
 * Flat-fee covered areas within the shop's delivery municipality
 */
const { query, queryOne, insert, execute } = require('../config/database');

function toZone(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    fee: parseFloat(row.fee),
    etaText: row.eta_text,
    active: Boolean(row.active),
    sortOrder: row.sort_order,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

async function listZones({ activeOnly = false } = {}) {
  const where = activeOnly ? 'WHERE active = 1' : '';
  const rows = await query(
    `SELECT * FROM delivery_zones ${where} ORDER BY sort_order, name, id`
  );
  return rows.map(toZone);
}

async function findById(id) {
  const row = await queryOne('SELECT * FROM delivery_zones WHERE id = ?', [id]);
  return toZone(row);
}

async function createZone(data) {
  const { name, fee = 0, etaText = null, active = true, sortOrder = 0 } = data;
  const id = await insert(
    `INSERT INTO delivery_zones (name, fee, eta_text, active, sort_order)
     VALUES (?, ?, ?, ?, ?)`,
    [name, fee, etaText, active ? 1 : 0, sortOrder]
  );
  return findById(id);
}

async function updateZone(id, updates) {
  const allowed = ['name', 'fee', 'eta_text', 'active', 'sort_order'];
  const set = [];
  const params = [];

  for (const [key, value] of Object.entries(updates)) {
    const dbKey = key.replace(/([A-Z])/g, '_$1').toLowerCase();
    if (allowed.includes(dbKey)) {
      set.push(`${dbKey} = ?`);
      params.push(dbKey === 'active' ? (value ? 1 : 0) : value);
    }
  }

  if (set.length === 0) return findById(id);

  params.push(id);
  await execute(`UPDATE delivery_zones SET ${set.join(', ')} WHERE id = ?`, params);
  return findById(id);
}

async function deleteZone(id) {
  return execute('DELETE FROM delivery_zones WHERE id = ?', [id]);
}

module.exports = {
  listZones,
  findById,
  createZone,
  updateZone,
  deleteZone,
  toZone,
};
