/**
 * Order Model
 * Handles all database operations for orders table
 * Replaces the SQLite repository with MySQL
 */
const { query, queryOne, insert, execute, transaction } = require('../config/database');
const { computePrice, generateClaimNo, round2 } = require('../utils/pricing');
const { daysBetween, toLocalDate, getLocalToday, addDays, DEFAULT_TZ_OFFSET_HOURS } = require('../utils/dates');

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
 * Build reusable WHERE clauses for order filters.
 * Kept separate from status so the status counts can ignore the active tab.
 * @param {Object} filters - Search, service, payment and rush filters
 * @returns {{sql: string, params: Array}} Clause fragment and params
 */
function buildFilterClauses({ q, service, paid, rush } = {}) {
  const clauses = [];
  const params = [];

  if (q) {
    const searchTerm = `%${q}%`;
    clauses.push('(claim_no LIKE ? OR customer_name LIKE ? OR phone LIKE ?)');
    params.push(searchTerm, searchTerm, searchTerm);
  }

  if (service) {
    clauses.push('service_type = ?');
    params.push(service);
  }

  if (paid === 'paid' || paid === true || paid === '1') {
    clauses.push('paid = 1');
  } else if (paid === 'unpaid' || paid === false || paid === '0') {
    clauses.push('paid = 0');
  }

  if (rush === '1' || rush === true || rush === 'true') {
    clauses.push('rush = 1');
  } else if (rush === '0' || rush === false || rush === 'false') {
    clauses.push('rush = 0');
  }

  return {
    sql: clauses.length ? ` AND ${clauses.join(' AND ')}` : '',
    params,
  };
}

/**
 * List orders with optional filters
 * @param {Object} filters - Filter options
 * @param {string} [filters.status] - Filter by status
 * @param {string} [filters.q] - Search query (claim_no, customer_name, phone)
 * @param {string} [filters.service] - Filter by service type
 * @param {string} [filters.paid] - "paid" or "unpaid"
 * @param {string} [filters.rush] - "1" or "0"
 * @param {string} [filters.sort] - newest | oldest | total | waiting
 * @param {number} [filters.page=1] - Page number
 * @param {number} [filters.limit=50] - Items per page
 * @returns {Promise<Object>} { orders, counts, pagination }
 */
async function listOrders({ status, q, service, paid, rush, sort = 'newest', page = 1, limit = 50 } = {}) {
  const base = buildFilterClauses({ q, service, paid, rush });

  let where = `WHERE 1=1${base.sql}`;
  const params = [...base.params];

  if (status) {
    where += ' AND status = ?';
    params.push(status);
  }

  const countRow = await queryOne(
    `SELECT COUNT(*) AS total FROM orders ${where}`,
    params
  );
  const total = Number(countRow?.total || 0);

  // Status counts respect search/service/payment/rush, but not the status tab.
  const countRows = await query(
    `SELECT status, COUNT(*) AS count FROM orders WHERE 1=1${base.sql} GROUP BY status`,
    base.params
  );

  const counts = { all: 0, received: 0, washing: 0, ready: 0, claimed: 0 };
  for (const row of countRows) {
    const value = Number(row.count);
    counts[row.status] = value;
    counts.all += value;
  }

  const sortSql = {
    newest: 'id DESC',
    oldest: 'id ASC',
    total: 'total DESC, id DESC',
    waiting: 'COALESCE(ready_at, created_at) ASC, id ASC',
  }[sort] || 'id DESC';

  const rows = await query(
    `SELECT ${ORDER_COLUMNS} FROM orders ${where} ORDER BY ${sortSql} LIMIT ? OFFSET ?`,
    [...params, limit, (page - 1) * limit]
  );

  return {
    orders: rows.map(toOrder),
    counts,
    pagination: {
      page,
      limit,
      totalItems: total,
      totalPages: Math.ceil(total / limit),
    },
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
 * Find orders created between two local dates (inclusive)
 * @param {string} from - Start date (YYYY-MM-DD)
 * @param {string} to - End date (YYYY-MM-DD)
 * @returns {Promise<Array>} Orders in range
 */
async function findBetween(from, to) {
  const rows = await query(
    `SELECT ${ORDER_COLUMNS} FROM orders
     WHERE DATE(created_at) BETWEEN ? AND ?
     ORDER BY created_at ASC, id ASC`,
    [from, to]
  );
  return rows.map(toOrder);
}

/**
 * Get order statistics for the dashboard
 * @returns {Promise<Object>} Statistics
 */
async function getStatistics() {
  const [totals, statusRows, todayRow, yesterdayRow, weekRows, opsRow] = await Promise.all([
    queryOne(`
      SELECT
        COUNT(*) AS totalOrders,
        COALESCE(SUM(total), 0) AS lifetimeSales,
        COALESCE(SUM(CASE WHEN paid = 1 THEN total ELSE 0 END), 0) AS totalRevenue,
        COALESCE(SUM(CASE WHEN paid = 0 THEN total ELSE 0 END), 0) AS outstandingBalance,
        COALESCE(SUM(CASE WHEN paid = 0 THEN 1 ELSE 0 END), 0) AS unpaidCount,
        COALESCE(AVG(total), 0) AS avgTicket
      FROM orders
    `),
    query('SELECT status, COUNT(*) AS count FROM orders GROUP BY status'),
    queryOne(`
      SELECT
        COUNT(*) AS orders,
        COALESCE(SUM(weight_kg), 0) AS kg,
        COALESCE(SUM(total), 0) AS sales,
        COALESCE(SUM(CASE WHEN paid = 1 THEN total ELSE 0 END), 0) AS collected
      FROM orders
      WHERE DATE(created_at) = CURDATE()
    `),
    queryOne(`
      SELECT
        COUNT(*) AS orders,
        COALESCE(SUM(total), 0) AS sales,
        COALESCE(SUM(CASE WHEN paid = 1 THEN total ELSE 0 END), 0) AS collected
      FROM orders
      WHERE DATE(created_at) = CURDATE() - INTERVAL 1 DAY
    `),
    query(`
      SELECT
        DATE_FORMAT(created_at, '%Y-%m-%d') AS date,
        COUNT(*) AS orders,
        COALESCE(SUM(total), 0) AS revenue
      FROM orders
      WHERE DATE(created_at) >= CURDATE() - INTERVAL 6 DAY
      GROUP BY DATE_FORMAT(created_at, '%Y-%m-%d')
      ORDER BY date
    `),
    queryOne(`
      SELECT
        COALESCE(SUM(CASE WHEN status = 'ready' THEN 1 ELSE 0 END), 0) AS ready,
        COALESCE(SUM(CASE WHEN status = 'ready' AND ready_at < NOW() - INTERVAL 24 HOUR THEN 1 ELSE 0 END), 0) AS readyOver24h,
        COALESCE(SUM(CASE WHEN rush = 1 AND status <> 'claimed' THEN 1 ELSE 0 END), 0) AS rushOpen,
        COALESCE(SUM(CASE WHEN status IN ('received', 'washing') THEN 1 ELSE 0 END), 0) AS inProgress
      FROM orders
    `),
  ]);

  const byStatus = { received: 0, washing: 0, ready: 0, claimed: 0 };
  for (const row of statusRows) {
    byStatus[row.status] = Number(row.count);
  }

  const todayDate = getLocalToday(DEFAULT_TZ_OFFSET_HOURS);
  const weekMap = new Map(weekRows.map((row) => [row.date, row]));
  const week = [];

  for (let offset = 6; offset >= 0; offset -= 1) {
    const date = addDays(todayDate, -offset);
    const row = weekMap.get(date);
    week.push({
      date,
      orders: Number(row?.orders || 0),
      revenue: round2(Number(row?.revenue || 0)),
    });
  }

  return {
    totalOrders: Number(totals?.totalOrders || 0),
    pendingOrders: Number(opsRow?.inProgress || 0),
    completedOrders: byStatus.claimed,
    totalRevenue: round2(Number(totals?.totalRevenue || 0)),
    outstandingBalance: round2(Number(totals?.outstandingBalance || 0)),
    lifetimeSales: round2(Number(totals?.lifetimeSales || 0)),
    unpaidCount: Number(totals?.unpaidCount || 0),
    avgTicket: round2(Number(totals?.avgTicket || 0)),
    byStatus,
    inShop: byStatus.received + byStatus.washing + byStatus.ready,
    ready: byStatus.ready,
    readyOver24h: Number(opsRow?.readyOver24h || 0),
    rushOpen: Number(opsRow?.rushOpen || 0),
    today: {
      orders: Number(todayRow?.orders || 0),
      kg: round2(Number(todayRow?.kg || 0)),
      sales: round2(Number(todayRow?.sales || 0)),
      collected: round2(Number(todayRow?.collected || 0)),
    },
    yesterday: {
      orders: Number(yesterdayRow?.orders || 0),
      sales: round2(Number(yesterdayRow?.sales || 0)),
      collected: round2(Number(yesterdayRow?.collected || 0)),
    },
    week,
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
  findBetween,
  countByClaimPrefix,
  getStatistics,
  toOrder,
};