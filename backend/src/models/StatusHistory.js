/**
 * Status History Model
 * Handles order status history (append-only audit trail)
 */
const { query, queryOne, insert } = require('../config/database');

/**
 * Convert database row to domain object
 * @param {Object} row - Database row
 * @returns {Object|null} Domain object or null
 */
function toHistory(row) {
  if (!row) return null;
  return {
    id: row.id,
    orderId: row.order_id,
    status: row.status,
    changedAt: row.changed_at,
  };
}

/**
 * Append a status change to history
 * @param {number} orderId - Order ID
 * @param {string} status - Status value
 * @param {Date} [changedAt=new Date()] - Timestamp
 * @returns {Promise<Object>} Created history entry
 */
async function append(orderId, status, changedAt = new Date()) {
  const id = await insert(
    'INSERT INTO status_history (order_id, status, changed_at) VALUES (?, ?, ?)',
    [orderId, status, changedAt]
  );

  return { id, orderId, status, changedAt };
}

/**
 * Get status history for an order
 * @param {number} orderId - Order ID
 * @returns {Promise<Array>} Array of status history entries
 */
async function listByOrder(orderId) {
  const rows = await query(
    'SELECT id, order_id, status, changed_at FROM status_history WHERE order_id = ? ORDER BY id',
    [orderId]
  );
  return rows.map(toHistory);
}

/**
 * Get status history for multiple orders
 * @param {number[]} orderIds - Array of order IDs
 * @returns {Promise<Object>} Map of orderId -> history array
 */
async function listByOrders(orderIds) {
  if (!orderIds.length) return {};

  const placeholders = orderIds.map(() => '?').join(',');
  const rows = await query(
    `SELECT id, order_id, status, changed_at FROM status_history WHERE order_id IN (${placeholders}) ORDER BY order_id, id`,
    orderIds
  );

  const result = {};
  for (const row of rows) {
    const orderId = row.order_id;
    if (!result[orderId]) result[orderId] = [];
    result[orderId].push(toHistory(row));
  }

  return result;
}

module.exports = {
  append,
  listByOrder,
  listByOrders,
  toHistory,
};