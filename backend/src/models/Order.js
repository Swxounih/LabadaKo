/**
 * Order Model
 * Handles all database operations for orders table
 * Replaces the SQLite repository with MySQL
 */
const { query, queryOne, insert, execute, transaction } = require('../config/database');
const { computePrice, generateClaimNo } = require('../utils/pricing');
const { daysBetween, toLocalDate } = require('../utils/dates');

const ORDER_COLUMNS = `
  id, claim_no, customer_name, phone, service_type, weight_kg, rush, addons,
  base_price, addon_total, rush_fee, total, paid, status, notes,
  created_at, ready_at, claimed_at
`;

/**
 * Convert database row to camelCase domain object
 * @param {Object} row - Database row
 * @returns {Object|null} Domain object or null
 */
function toOrder(row) {
  if (!row) return null;

  return {
    id: row.id,
    claimNo: row.claim_no,
    customerName: row.customer_name,
    phone: row.phone,
    serviceType: row.service_type,
    weightKg: parseFloat(row.weight_kg),
    rush: Boolean(row.rush),
    addons: Array.isArray(row.addons) ? row.addons : (row.addons ? JSON.parse(row.addons) : []),
    base: parseFloat(row.base_price),
    addonTotal: parseFloat(row.addon_total),
    rushFee: parseFloat(row.rush_fee),
    total: parseFloat(row.total),
    paid: Boolean(row.paid),
    status: row.status,
    notes: row.notes,
    createdAt: row.created_at,
    readyAt: row.ready_at,
    claimedAt: row.claimed_at,
  };
}

/**
 * Get next claim number sequence for today
 * @returns {Promise<number>} Next sequence number
 */
async function getNextClaimSequence() {
  const now = new Date();
  const ymd = now.toISOString().slice(0, 10).replace(/-/g, '');
  const prefix = `LS-${ymd}-`;

  const result = await queryOne(
    'SELECT COUNT(*) as count FROM orders WHERE claim_no LIKE ?',
    [`${prefix}%`]
  );

  return (result?.count || 0) + 1;
}

/**
 * Create a new order
 * @param {Object} orderData - Order input data
 * @returns {Promise<Object>} Created order
 */
async function createOrder(orderData) {
  const {
    customerName,
    phone = '',
    serviceType,
    weightKg,
    rush = false,
    addons = [],
    paid = false,
    notes = ''
  } = orderData;

  // Compute price
  const price = computePrice({ weightKg, serviceType, rush, addons });

  // Generate claim number
  const sequence = await getNextClaimSequence();
  const claimNo = generateClaimNo(sequence);

  const createdAt = new Date();

  const orderId = await insert(
    `INSERT INTO orders (
      claim_no, customer_name, phone, service_type, weight_kg, rush, addons,
      base_price, addon_total, rush_fee, total, paid, status, notes, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'received', ?, ?)`,
    [
      claimNo,
      customerName.trim(),
      phone || '',
      serviceType,
      weightKg,
      rush ? 1 : 0,
      JSON.stringify(addons),
      price.base,
      price.addonTotal,
      price.rushFee,
      price.total,
      paid ? 1 : 0,
      notes || '',
      createdAt
    ]
  );

  // Insert initial status history
  await insert(
    'INSERT INTO status_history (order_id, status, changed_at) VALUES (?, ?, ?)',
    [orderId, 'received', createdAt]
  );

  // Return the created order
  return findById(orderId);
}

/**
 * Find order by ID
 * @param {number} id - Order ID
 * @returns {Promise<Object|null>} Order or null
 */
async function findById(id) {
  const row = await queryOne(
    `SELECT ${ORDER_COLUMNS} FROM orders WHERE id = ?`,
    [id]
  );
  return toOrder(row);
}

/**
 * Find order by claim number
 * @param {string} claimNo - Claim number
 * @returns {Promise<Object|null>} Order or null
 */
async function findByClaimNo(claimNo) {
  const row = await queryOne(
    `SELECT ${ORDER_COLUMNS} FROM orders WHERE claim_no = ?`,
    [claimNo.toUpperCase().trim()]
  );
  return toOrder(row);
}

/**
 * List orders with optional filters
 * @param {Object} filters - Filter options
 * @param {string} [filters.status] - Filter by status
 * @param {string} [filters.q] - Search query (claim_no, customer_name, phone)
 * @param {number} [filters.page=1] - Page number
 * @param {number} [filters.limit=50] - Items per page
 * @returns {Promise<Object>} { orders, pagination }
 */
async function listOrders({ status, q, page = 1, limit = 50 } = {}) {
  let sql = `SELECT ${ORDER_COLUMNS} FROM orders WHERE 1=1`;
  const params = [];

  if (status) {
    sql += ' AND status = ?';
    params.push(status);
  }

  if (q) {
    sql += ' AND (claim_no LIKE ? OR customer_name LIKE ? OR phone LIKE ?)';
    const searchTerm = `%${q}%`;
    params.push(searchTerm, searchTerm, searchTerm);
  }

  // Get total count for pagination
  const countSql = sql.replace(`SELECT ${ORDER_COLUMNS}`, 'SELECT COUNT(*) as total');
  const [{ total }] = await query(countSql, params);

  // Add ordering and pagination
  sql += ' ORDER BY id DESC LIMIT ? OFFSET ?';
  params.push(limit, (page - 1) * limit);

  const rows = await query(sql, params);
  const orders = rows.map(toOrder);

  return {
    orders,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    }
  };
}

/**
 * Update order status (with timestamp handling)
 * @param {number} id - Order ID
 * @param {string} status - New status
 * @returns {Promise<Object|null>} Updated order or null
 */
async function updateStatus(id, status) {
  const now = new Date();

  let sql = 'UPDATE orders SET status = ?';
  const params = [status];

  if (status === 'ready') {
    sql += ', ready_at = ?';
    params.push(now);
  } else if (status === 'claimed') {
    sql += ', claimed_at = ?, paid = 1';
    params.push(now);
  }

  sql += ' WHERE id = ?';
  params.push(id);

  const affected = await execute(sql, params);

  if (affected === 0) {
    return null;
  }

  // Insert status history
  await insert(
    'INSERT INTO status_history (order_id, status, changed_at) VALUES (?, ?, ?)',
    [id, status, now]
  );

  return findById(id);
}

/**
 * Mark order as paid
 * @param {number} id - Order ID
 * @returns {Promise<Object|null>} Updated order or null
 */
async function markPaid(id) {
  const affected = await execute(
    'UPDATE orders SET paid = 1 WHERE id = ?',
    [id]
  );

  if (affected === 0) {
    return null;
  }

  return findById(id);
}

/**
 * Find orders ready for pickup (for unclaimed report)
 * @returns {Promise<Array>} Orders with status 'ready'
 */
async function findReady() {
  const rows = await query(
    `SELECT ${ORDER_COLUMNS} FROM orders WHERE status = 'ready' ORDER BY ready_at`
  );
  return rows.map(toOrder);
}

/**
 * Find all orders (for reports)
 * @returns {Promise<Array>} All orders
 */
async function findAll() {
  const rows = await query(
    `SELECT ${ORDER_COLUMNS} FROM orders ORDER BY id`
  );
  return rows.map(toOrder);
}

/**
 * Find orders by date (local date)
 * @param {string} date - Local date (YYYY-MM-DD)
 * @param {number} offsetHours - Timezone offset
 * @returns {Promise<Array>} Orders created on that date
 */
async function findByDate(date, offsetHours = 8) {
  // We need to find orders where the local date matches
  // This is a bit tricky with MySQL - we'll filter in JS for simplicity
  // For better performance, we could add a computed column or use DATE(CONVERT_TZ())
  const allOrders = await findAll();
  return allOrders.filter(order => toLocalDate(order.createdAt, offsetHours) === date);
}

/**
 * Count orders by claim number prefix (for claim number generation)
 * @param {string} prefix - Claim number prefix (e.g., "LS-20261208-")
 * @returns {Promise<number>} Count
 */
async function countByClaimPrefix(prefix) {
  const result = await queryOne(
    'SELECT COUNT(*) as count FROM orders WHERE claim_no LIKE ?',
    [`${prefix}%`]
  );
  return result?.count || 0;
}

/**
 * Get order statistics for dashboard
 * @returns {Promise<Object>} Statistics
 */
async function getStatistics() {
  const [totalResult, pendingResult, completedResult, revenueResult] = await Promise.all([
    queryOne('SELECT COUNT(*) as count FROM orders'),
    queryOne('SELECT COUNT(*) as count FROM orders WHERE status != "claimed"'),
    queryOne('SELECT COUNT(*) as count FROM orders WHERE status = "claimed"'),
    queryOne('SELECT COALESCE(SUM(total), 0) as total FROM orders WHERE paid = 1'),
  ]);

  // Unpaid orders total
  const unpaidResult = await queryOne(
    'SELECT COALESCE(SUM(total), 0) as total FROM orders WHERE paid = 0'
  );

  return {
    totalOrders: totalResult?.count || 0,
    pendingOrders: pendingResult?.count || 0,
    completedOrders: completedResult?.count || 0,
    totalRevenue: parseFloat(revenueResult?.total || 0),
    outstandingBalance: parseFloat(unpaidResult?.total || 0),
  };
}

module.exports = {
  createOrder,
  findById,
  findByClaimNo,
  listOrders,
  updateStatus,
  markPaid,
  findReady,
  findAll,
  findByDate,
  countByClaimPrefix,
  getStatistics,
  toOrder,
};