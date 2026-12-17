/**
 * Order Model v2
 * Handles orders with normalized schema (customers, services, addons, users)
 * Preserves historical pricing in orders table
 */
const { query, queryOne, insert, execute, transaction } = require('../config/database');
const { computePrice, generateClaimNo, round2 } = require('../utils/pricing');
const { daysBetween, toLocalDate, getLocalToday, addDays, DEFAULT_TZ_OFFSET_HOURS } = require('../utils/dates');
const Service = require('./Service');
const Delivery = require('./Delivery');
const { badRequest } = require('../middleware/errorHandler');

const ORDER_COLUMNS = `
  o.id, o.claim_no, o.customer_id, o.walkin_given_name, o.walkin_middle_name, o.walkin_surname, o.walkin_phone,
  o.service_id, o.user_id, o.fulfillment_type, o.weight_kg, o.rush,
  o.base_price, o.addon_total, o.rush_fee, o.delivery_fee, o.total, o.paid, o.status, o.notes,
  o.weighed_at, o.weighed_by, o.created_at, o.ready_at, o.claimed_at,
  s.code as service_code, s.name as service_name, s.price_per_kg as service_price_per_kg, s.min_kg as service_min_kg,
  u.username as created_by_username, u.given_name as created_by_given, u.surname as created_by_surname,
  c.given_name as customer_given, c.middle_name as customer_middle, c.surname as customer_surname, c.phone as customer_phone, c.email as customer_email
`;

/**
 * Convert database row to domain object
 */
function toOrder(row) {
  if (!row) return null;

  // Customer info (either linked customer or walk-in)
  let customer = null;
  if (row.customer_id) {
    customer = {
      id: row.customer_id,
      givenName: row.customer_given,
      middleName: row.customer_middle,
      surname: row.customer_surname,
      fullName: [row.customer_given, row.customer_middle, row.customer_surname].filter(Boolean).join(' '),
      phone: row.customer_phone,
      email: row.customer_email,
    };
  } else if (row.walkin_given_name || row.walkin_surname) {
    customer = {
      id: null,
      givenName: row.walkin_given_name,
      middleName: row.walkin_middle_name,
      surname: row.walkin_surname,
      fullName: [row.walkin_given_name, row.walkin_middle_name, row.walkin_surname].filter(Boolean).join(' '),
      phone: row.walkin_phone,
      email: null,
      isWalkIn: true,
    };
  }

  // Service info (snapshot from order + current from service table)
  const service = {
    id: row.service_id,
    code: row.service_code,
    name: row.service_name,
    pricePerKg: parseFloat(row.service_price_per_kg),
    minKg: parseFloat(row.service_min_kg),
  };

  // Created by user
  const createdBy = row.created_by_username ? {
    id: row.user_id,
    username: row.created_by_username,
    givenName: row.created_by_given,
    surname: row.created_by_surname,
    fullName: [row.created_by_given, row.created_by_surname].filter(Boolean).join(' '),
  } : null;

  const weightKg = row.weight_kg === null || row.weight_kg === undefined
    ? null
    : parseFloat(row.weight_kg);

  return {
    id: row.id,
    claimNo: row.claim_no,
    customer,
    service,
    createdBy,
    fulfillmentType: row.fulfillment_type || 'dropoff',
    weightKg,
    pricePending: weightKg === null,
    rush: Boolean(row.rush),
    base: parseFloat(row.base_price),
    addonTotal: parseFloat(row.addon_total),
    rushFee: parseFloat(row.rush_fee),
    deliveryFee: parseFloat(row.delivery_fee || 0),
    total: parseFloat(row.total),
    paid: Boolean(row.paid),
    status: row.status,
    notes: row.notes,
    weighedAt: row.weighed_at || null,
    weighedBy: row.weighed_by || null,
    createdAt: row.created_at,
    readyAt: row.ready_at,
    claimedAt: row.claimed_at,
  };
}

/**
 * Get next claim number sequence for today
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
 * Create a new order with price computation and claim number generation
 */
async function createOrder(orderData) {
  const {
    customerId = null,
    walkinGivenName = null,
    walkinMiddleName = null,
    walkinSurname = null,
    walkinPhone = null,
    serviceId,
    userId,
    fulfillmentType = 'dropoff',
    deliveryFee = 0,
    deliveries = [],
    weightKg = null,
    rush = false,
    addonIds = [],
    paid = false,
    notes = '',
    initialPayment = null,
  } = orderData;

  // Validate service exists and get current price
  const service = await Service.getServiceById(serviceId);
  if (!service) throw badRequest('Service not found');
  if (!service.active) throw badRequest('Service is not active');

  // Validate addons and get current prices
  const addons = await Service.getAddonsByIds(addonIds);
  const activeAddons = addons.filter(a => a.active);
  if (activeAddons.length !== (addonIds?.length || 0)) {
    throw badRequest('Unknown or inactive add-on');
  }

  const pendingPrice = weightKg === null || weightKg === undefined;
  const fee = round2(Number(deliveryFee) || 0);

  // Compute price using current DB service/addon prices. Pickup orders await
  // the rider's actual weight: no weight/price estimate is stored.
  const price = pendingPrice
    ? { billableKg: null, base: 0, addonTotal: 0, rushFee: 0, total: 0 }
    : computePrice({
        weightKg,
        ratePerKg: service.pricePerKg,
        minKg: service.minKg,
        rush,
        addons: activeAddons.map(a => ({ code: a.code, price: a.price, type: a.type })),
      });

  const orderTotal = round2(price.total + fee);

  // Upfront payment collected at intake: applied amount is capped at the
  // order total; any excess tendered becomes change due (server-computed).
  let initialPaymentRow = null;
  if (initialPayment) {
    if (pendingPrice) {
      throw badRequest('Upfront payment is not available until the pickup weight is recorded');
    }
    const tendered = round2(Number(initialPayment.tenderedAmount));
    if (tendered < orderTotal) {
      // No partial upfront payments: tendered must cover the total (excess = change)
      throw badRequest('Amount received must cover the order total for upfront payment');
    }
    const applied = orderTotal;
    initialPaymentRow = {
      amount: applied,
      tenderedAmount: tendered,
      changeDue: round2(tendered - applied),
      method: initialPayment.method,
      reference: initialPayment.reference || null,
    };
  }

  // Generate claim number
  const sequence = await getNextClaimSequence();
  const claimNo = generateClaimNo(sequence);

  const createdAt = new Date();

  return transaction(async (conn) => {
    // Insert order with price snapshots
    const [result] = await conn.execute(
      `INSERT INTO orders (
        claim_no, customer_id, walkin_given_name, walkin_middle_name, walkin_surname, walkin_phone,
        service_id, user_id, fulfillment_type, weight_kg, rush,
        base_price, addon_total, rush_fee, delivery_fee, total, paid, status, notes, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'received', ?, ?)`,
      [
        claimNo,
        customerId,
        walkinGivenName,
        walkinMiddleName,
        walkinSurname,
        walkinPhone,
        serviceId,
        userId,
        fulfillmentType,
        pendingPrice ? null : weightKg,
        rush ? 1 : 0,
        price.base,
        price.addonTotal,
        price.rushFee,
        fee,
        orderTotal,
        pendingPrice ? 0 : initialPaymentRow ? (initialPaymentRow.amount >= orderTotal ? 1 : 0) : paid ? 1 : 0,
        notes || '',
        createdAt,
      ]
    );
    const orderId = result.insertId;

    // Insert order_addons with price snapshots
    for (const addon of activeAddons) {
      await conn.execute(
        `INSERT INTO order_addons (order_id, addon_id, quantity, price_at_time)
         VALUES (?, ?, 1, ?)`,
        [orderId, addon.id, addon.price]
      );
    }

    // Insert initial status history
    await conn.execute(
      'INSERT INTO order_status_history (order_id, status, changed_by, changed_at) VALUES (?, ?, ?, ?)',
      [orderId, 'received', userId, createdAt]
    );

    // Insert delivery legs (pickup / return) inside the same transaction
    for (const leg of deliveries || []) {
      await Delivery.createLegWithConn(conn, orderId, leg, userId);
    }

    // Record the upfront payment in the same transaction
    if (initialPaymentRow) {
      await conn.execute(
        `INSERT INTO payments (order_id, amount, tendered_amount, change_due, method, reference, received_by)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          orderId,
          initialPaymentRow.amount,
          initialPaymentRow.tenderedAmount,
          initialPaymentRow.changeDue,
          initialPaymentRow.method,
          initialPaymentRow.reference,
          userId,
        ]
      );
    }

    // Return full order
    const [row] = await conn.query(
      `SELECT ${ORDER_COLUMNS} FROM orders o
       JOIN services s ON o.service_id = s.id
       JOIN users u ON o.user_id = u.id
       LEFT JOIN customers c ON o.customer_id = c.id
       WHERE o.id = ?`,
      [orderId]
    );
    return toOrder(row[0]);
  });
}

/**
 * Find order by ID with all relations
 */
async function findById(id) {
  const row = await queryOne(
    `SELECT ${ORDER_COLUMNS} FROM orders o
     JOIN services s ON o.service_id = s.id
     JOIN users u ON o.user_id = u.id
     LEFT JOIN customers c ON o.customer_id = c.id
     WHERE o.id = ?`,
    [id]
  );
  return toOrder(row);
}

/**
 * Find order by claim number
 */
async function findByClaimNo(claimNo) {
  const row = await queryOne(
    `SELECT ${ORDER_COLUMNS} FROM orders o
     JOIN services s ON o.service_id = s.id
     JOIN users u ON o.user_id = u.id
     LEFT JOIN customers c ON o.customer_id = c.id
     WHERE o.claim_no = ?`,
    [claimNo.toUpperCase().trim()]
  );
  return toOrder(row);
}

/**
 * Build reusable WHERE clauses for order filters (excludes status)
 */
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function buildFilterClauses({ q, serviceId, customerId, paid, rush, userId, from, to } = {}) {
  const clauses = [];
  const params = [];

  if (q) {
    const term = `%${q}%`;
    const fields = [
      'o.claim_no LIKE ?',
      'c.given_name LIKE ?',
      'c.middle_name LIKE ?',
      'c.surname LIKE ?',
      'o.walkin_given_name LIKE ?',
      'o.walkin_middle_name LIKE ?',
      'o.walkin_surname LIKE ?',
    ];
    params.push(term, term, term, term, term, term, term);

    // Phones are stored digits-only; match the query's digits against them
    // (only when the query actually contains digits, so name searches
    // don't broaden into phone matches).
    const digits = String(q).replace(/\D/g, '');
    if (digits) {
      fields.push('o.walkin_phone LIKE ?', 'c.phone LIKE ?');
      const phoneTerm = `%${digits}%`;
      params.push(phoneTerm, phoneTerm);
    }

    clauses.push(`(${fields.join(' OR ')})`);
  }

  if (serviceId) {
    clauses.push('o.service_id = ?');
    params.push(serviceId);
  }

  if (customerId) {
    clauses.push('o.customer_id = ?');
    params.push(customerId);
  }

  if (paid === 'paid' || paid === true || paid === '1') {
    clauses.push('o.paid = 1');
  } else if (paid === 'unpaid' || paid === false || paid === '0') {
    clauses.push('o.paid = 0');
  }

  if (rush === '1' || rush === true || rush === 'true') {
    clauses.push('o.rush = 1');
  } else if (rush === '0' || rush === false || rush === 'false') {
    clauses.push('o.rush = 0');
  }

  if (userId) {
    clauses.push('o.user_id = ?');
    params.push(userId);
  }

  // Inclusive shop-date range on creation date (YYYY-MM-DD), same
  // DATE(created_at) convention as findBetween / reports ranges.
  const validFrom = typeof from === 'string' && DATE_RE.test(from) ? from : null;
  const validTo = typeof to === 'string' && DATE_RE.test(to) ? to : null;
  if (validFrom && validTo) {
    clauses.push('DATE(o.created_at) BETWEEN ? AND ?');
    params.push(validFrom, validTo);
  } else if (validFrom) {
    clauses.push('DATE(o.created_at) >= ?');
    params.push(validFrom);
  } else if (validTo) {
    clauses.push('DATE(o.created_at) <= ?');
    params.push(validTo);
  }

  return {
    sql: clauses.length ? ` AND ${clauses.join(' AND ')}` : '',
    params,
  };
}

/**
 * List orders with filters, pagination, and status counts
 */
async function listOrders({
  status, q, serviceId, customerId, paid, rush, userId, from, to,
  sort = 'newest', page = 1, limit = 50
} = {}) {
  const base = buildFilterClauses({ q, serviceId, customerId, paid, rush, userId, from, to });

  let where = `WHERE 1=1${base.sql}`;
  const params = [...base.params];

  // 'active' is a pseudo-status for the shop-floor default view: every
  // order not yet claimed. 'all' (or absent) means no status filter.
  if (status === 'active') {
    where += ` AND o.status IN ('received', 'washing', 'ready')`;
  } else if (status && status !== 'all') {
    where += ' AND o.status = ?';
    params.push(status);
  }

  // Total count (needs the customers join: the q clause references c.* columns)
  const countRow = await queryOne(
    `SELECT COUNT(*) AS total FROM orders o LEFT JOIN customers c ON o.customer_id = c.id ${where}`,
    params
  );
  const total = Number(countRow?.total || 0);

  // Status counts (respect search/filters but not status tab)
  const countRows = await query(
    `SELECT o.status, COUNT(*) AS count FROM orders o
     LEFT JOIN customers c ON o.customer_id = c.id
     WHERE 1=1${base.sql} GROUP BY o.status`,
    base.params
  );

  const counts = { all: 0, active: 0, received: 0, washing: 0, ready: 0, claimed: 0 };
  for (const row of countRows) {
    const value = Number(row.count);
    counts[row.status] = value;
    counts.all += value;
    if (row.status !== 'claimed') counts.active += value;
  }

  // All view (no status filter) + newest sort: open rush orders float to
  // the top. Claimed rush orders keep chronological position, and explicit
  // sorts / status tabs keep their pure meanings.
  const rushFirst = !status || status === 'all' ? "(o.rush = 1 AND o.status <> 'claimed') DESC, " : '';
  // Priority (shop-floor default): ready-for-pickup longest-waiting first,
  // then other open rush orders, then the rest oldest-first (FIFO).
  const prioritySql =
    "CASE WHEN o.status = 'ready' THEN 0 " +
    "WHEN o.rush = 1 AND o.status <> 'claimed' THEN 1 ELSE 2 END, " +
    'COALESCE(o.ready_at, o.created_at) ASC, o.id ASC';
  const sortSql = {
    priority: prioritySql,
    newest: `${rushFirst}o.id DESC`,
    oldest: 'o.id ASC',
    waiting: 'COALESCE(o.ready_at, o.created_at) ASC, o.id ASC',
  }[sort] || `${rushFirst}o.id DESC`;

  const rows = await query(
    `SELECT ${ORDER_COLUMNS} FROM orders o
     JOIN services s ON o.service_id = s.id
     JOIN users u ON o.user_id = u.id
     LEFT JOIN customers c ON o.customer_id = c.id
     ${where} ORDER BY ${sortSql} LIMIT ? OFFSET ?`,
    [...params, limit, (page - 1) * limit]
  );

  return {
    orders: rows.map(toOrder),
    counts,
    pagination: { page, limit, totalItems: total, totalPages: Math.ceil(total / limit) },
  };
}

/**
 * Get order addons (with price snapshots)
 */
async function getOrderAddons(orderId) {
  const rows = await query(
    `SELECT oa.*, a.code, a.name, a.type
     FROM order_addons oa
     JOIN addons a ON oa.addon_id = a.id
     WHERE oa.order_id = ?
     ORDER BY oa.created_at`,
    [orderId]
  );
  return rows.map(r => ({
    id: r.id,
    addonId: r.addon_id,
    code: r.code,
    name: r.name,
    type: r.type,
    quantity: r.quantity,
    priceAtTime: parseFloat(r.price_at_time),
    lineTotal: parseFloat(r.price_at_time) * r.quantity,
  }));
}

/**
 * Get order status history
 */
async function getOrderStatusHistory(orderId) {
  const rows = await query(
    `SELECT osh.*, u.username, u.given_name, u.surname
     FROM order_status_history osh
     LEFT JOIN users u ON osh.changed_by = u.id
     WHERE osh.order_id = ?
     ORDER BY osh.changed_at`,
    [orderId]
  );
  return rows.map(r => ({
    id: r.id,
    status: r.status,
    changedBy: r.changed_by ? {
      id: r.changed_by,
      username: r.username,
      givenName: r.given_name,
      surname: r.surname,
      fullName: [r.given_name, r.surname].filter(Boolean).join(' '),
    } : null,
    changedAt: r.changed_at,
  }));
}

/**
 * Update order status (with timestamp handling and history)
 */
async function updateStatus(id, status, changedBy) {
  const now = new Date();

  let sql = 'UPDATE orders SET status = ?';
  const params = [status];

  if (status === 'ready') {
    sql += ', ready_at = ?';
    params.push(now);
  } else if (status === 'claimed') {
    // paid is derived from recorded payments only (pay-before-release gate
    // in orderService); claiming no longer fabricates a paid flag.
    sql += ', claimed_at = ?';
    params.push(now);
  }

  sql += ' WHERE id = ?';
  params.push(id);

  const affected = await execute(sql, params);

  if (affected === 0) return null;

  // Insert status history
  await insert(
    'INSERT INTO order_status_history (order_id, status, changed_by, changed_at) VALUES (?, ?, ?, ?)',
    [id, status, changedBy, now]
  );

  return findById(id);
}

/**
 * Record the rider's pickup weight for a pending-price order and recompute
 * its price snapshots from the DB catalog. Guarded so weight can only be set
 * once (while weight_kg IS NULL).
 */
async function setWeighedPrice(id, { weightKg, base, addonTotal, rushFee, total, weighedBy }) {
  const now = new Date();
  const affected = await execute(
    `UPDATE orders
     SET weight_kg = ?, base_price = ?, addon_total = ?, rush_fee = ?, total = ?,
         weighed_at = ?, weighed_by = ?
     WHERE id = ? AND weight_kg IS NULL`,
    [weightKg, base, addonTotal, rushFee, total, now, weighedBy || null, id]
  );
  return affected;
}

/**
 * Mark order as paid (legacy - use payments table for new payments)
 */
async function markPaid(id) {
  const affected = await execute('UPDATE orders SET paid = 1 WHERE id = ?', [id]);
  if (affected === 0) return null;
  return findById(id);
}

/**
 * Record a payment
 */
async function recordPayment(paymentData) {
  const { orderId, amount, tenderedAmount, method, reference, receivedBy, notes } = paymentData;
  const tendered = tenderedAmount === undefined || tenderedAmount === null ? null : round2(Number(tenderedAmount));
  const changeDue = tendered === null ? null : round2(tendered - Number(amount));

  return transaction(async (conn) => {
    // Insert payment
    const [result] = await conn.execute(
      `INSERT INTO payments (order_id, amount, tendered_amount, change_due, method, reference, received_by, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [orderId, amount, tendered, changeDue, method, reference || null, receivedBy, notes || null]
    );
    const paymentId = result.insertId;

    // Check if order should be marked paid
    const [paidRow] = await conn.query(
      `SELECT COALESCE(SUM(amount), 0) as paid_total, o.total
       FROM payments p JOIN orders o ON p.order_id = o.id
       WHERE p.order_id = ?`,
      [orderId]
    );
    const paidTotal = parseFloat(paidRow[0]?.paid_total || 0);
    const orderTotal = parseFloat(paidRow[0]?.total || 0);

    if (paidTotal > orderTotal + 0.005) {
      // Throwing rolls back the whole transaction, including the insert above.
      throw badRequest('Payment exceeds the remaining balance');
    }

    if (paidTotal >= orderTotal) {
      await conn.execute('UPDATE orders SET paid = 1 WHERE id = ?', [orderId]);
    }

    // Return payment with order
    const [payment] = await conn.query(
      `SELECT p.*, o.claim_no, o.total
       FROM payments p JOIN orders o ON p.order_id = o.id
       WHERE p.id = ?`,
      [paymentId]
    );
    return payment[0];
  });
}

/**
 * Get payments for an order
 */
async function getOrderPayments(orderId) {
  const rows = await query(
    `SELECT p.*, u.username, u.given_name, u.surname
     FROM payments p
     LEFT JOIN users u ON p.received_by = u.id
     WHERE p.order_id = ?
     ORDER BY p.created_at`,
    [orderId]
  );
  return rows.map(r => ({
    id: r.id,
    orderId: r.order_id,
    amount: parseFloat(r.amount),
    tenderedAmount: r.tendered_amount === null || r.tendered_amount === undefined ? null : parseFloat(r.tendered_amount),
    changeDue: r.change_due === null || r.change_due === undefined ? null : parseFloat(r.change_due),
    method: r.method,
    channel: r.channel || null,
    reference: r.reference,
    receivedBy: r.received_by ? {
      id: r.received_by,
      username: r.username,
      givenName: r.given_name,
      surname: r.surname,
      fullName: [r.given_name, r.surname].filter(Boolean).join(' '),
    } : null,
    notes: r.notes,
    createdAt: r.created_at,
  }));
}

/**
 * Find orders ready for pickup (for unclaimed report)
 */
async function findReady() {
  const rows = await query(
    `SELECT ${ORDER_COLUMNS} FROM orders o
     JOIN services s ON o.service_id = s.id
     JOIN users u ON o.user_id = u.id
     LEFT JOIN customers c ON o.customer_id = c.id
     WHERE o.status = 'ready' ORDER BY o.ready_at`
  );
  return rows.map(toOrder);
}

/**
 * Find all orders (for reports)
 */
async function findAll() {
  const rows = await query(
    `SELECT ${ORDER_COLUMNS} FROM orders o
     JOIN services s ON o.service_id = s.id
     JOIN users u ON o.user_id = u.id
     LEFT JOIN customers c ON o.customer_id = c.id
     ORDER BY o.id`
  );
  return rows.map(toOrder);
}

/**
 * Find orders by local date
 */
async function findByDate(date, offsetHours = 8) {
  const allOrders = await findAll();
  return allOrders.filter(order => toLocalDate(order.createdAt, offsetHours) === date);
}

/**
 * Find orders between two local dates (inclusive)
 */
async function findBetween(from, to) {
  const rows = await query(
    `SELECT ${ORDER_COLUMNS} FROM orders o
     JOIN services s ON o.service_id = s.id
     JOIN users u ON o.user_id = u.id
     LEFT JOIN customers c ON o.customer_id = c.id
     WHERE DATE(o.created_at) BETWEEN ? AND ?
     ORDER BY o.created_at ASC, o.id ASC`,
    [from, to]
  );
  return rows.map(toOrder);
}

/**
 * Get order statistics for dashboard
 */
async function getStatistics() {
  const [totals, statusRows, todayRow, yesterdayRow, weekRows, opsRow] = await Promise.all([
    queryOne(`
      SELECT
        COUNT(*) AS totalOrders,
        COALESCE(SUM(CASE WHEN weight_kg IS NOT NULL THEN total ELSE 0 END), 0) AS lifetimeSales,
        COALESCE(SUM(CASE WHEN weight_kg IS NOT NULL AND paid = 1 THEN total ELSE 0 END), 0) AS totalRevenue,
        COALESCE(SUM(CASE WHEN weight_kg IS NOT NULL AND paid = 0 THEN total ELSE 0 END), 0) AS outstandingBalance,
        COALESCE(SUM(CASE WHEN weight_kg IS NOT NULL AND paid = 0 THEN 1 ELSE 0 END), 0) AS unpaidCount,
        COALESCE(AVG(CASE WHEN weight_kg IS NOT NULL THEN total END), 0) AS avgTicket,
        COALESCE(SUM(CASE WHEN weight_kg IS NULL THEN 1 ELSE 0 END), 0) AS pendingPriceCount
      FROM orders
    `),
    query('SELECT status, COUNT(*) AS count FROM orders GROUP BY status'),
    queryOne(`
      SELECT
        COUNT(*) AS orders,
        COALESCE(SUM(weight_kg), 0) AS kg,
        COALESCE(SUM(CASE WHEN weight_kg IS NOT NULL THEN total ELSE 0 END), 0) AS sales,
        COALESCE(SUM(CASE WHEN weight_kg IS NOT NULL AND paid = 1 THEN total ELSE 0 END), 0) AS collected
      FROM orders WHERE DATE(created_at) = CURDATE()
    `),
    queryOne(`
      SELECT
        COUNT(*) AS orders,
        COALESCE(SUM(CASE WHEN weight_kg IS NOT NULL THEN total ELSE 0 END), 0) AS sales,
        COALESCE(SUM(CASE WHEN weight_kg IS NOT NULL AND paid = 1 THEN total ELSE 0 END), 0) AS collected
      FROM orders WHERE DATE(created_at) = CURDATE() - INTERVAL 1 DAY
    `),
    query(`
      SELECT
        DATE_FORMAT(created_at, '%Y-%m-%d') AS date,
        COUNT(*) AS orders,
        COALESCE(SUM(CASE WHEN weight_kg IS NOT NULL THEN total ELSE 0 END), 0) AS revenue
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
    pendingPriceCount: Number(totals?.pendingPriceCount || 0),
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
  getOrderAddons,
  getOrderStatusHistory,
  updateStatus,
  setWeighedPrice,
  markPaid,
  recordPayment,
  getOrderPayments,
  findReady,
  findAll,
  findByDate,
  findBetween,
  getStatistics,
  toOrder,
};