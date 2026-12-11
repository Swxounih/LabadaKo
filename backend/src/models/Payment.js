/**
 * Payment Model
 * Handles payment transactions
 */
const { query, queryOne, insert, execute, transaction } = require('../config/database');

const PAYMENT_COLUMNS = `
  p.id, p.order_id, p.amount, p.method, p.reference, p.received_by, p.notes, p.created_at,
  u.username, u.given_name, u.surname
`;

/**
 * Convert payment row
 */
function toPayment(row) {
  if (!row) return null;
  return {
    id: row.id,
    orderId: row.order_id,
    amount: parseFloat(row.amount),
    method: row.method,
    reference: row.reference,
    receivedBy: row.received_by ? {
      id: row.received_by,
      username: row.username,
      givenName: row.given_name,
      surname: row.surname,
      fullName: [row.given_name, row.surname].filter(Boolean).join(' '),
    } : null,
    notes: row.notes,
    createdAt: row.created_at,
  };
}

/**
 * Get payments for an order
 */
async function getByOrderId(orderId) {
  const rows = await query(
    `SELECT ${PAYMENT_COLUMNS} FROM payments p
     LEFT JOIN users u ON p.received_by = u.id
     WHERE p.order_id = ? ORDER BY p.created_at`,
    [orderId]
  );
  return rows.map(toPayment);
}

/**
 * Get payment by ID
 */
async function findById(id) {
  const row = await queryOne(
    `SELECT ${PAYMENT_COLUMNS} FROM payments p
     LEFT JOIN users u ON p.received_by = u.id
     WHERE p.id = ?`,
    [id]
  );
  return toPayment(row);
}

/**
 * Record a new payment
 */
async function createPayment(data) {
  const { orderId, amount, method, reference = null, receivedBy, notes = null } = data;

  return transaction(async (conn) => {
    const paymentId = await conn.execute(
      `INSERT INTO payments (order_id, amount, method, reference, received_by, notes)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [orderId, amount, method, reference, receivedBy, notes]
    );

    // Check if order should be marked paid
    const [paidRow] = await conn.query(
      `SELECT COALESCE(SUM(amount), 0) as paid_total, o.total
       FROM payments p JOIN orders o ON p.order_id = o.id
       WHERE p.order_id = ?`,
      [orderId]
    );
    const paidTotal = parseFloat(paidRow[0]?.paid_total || 0);
    const orderTotal = parseFloat(paidRow[0]?.total || 0);

    if (paidTotal >= orderTotal) {
      await conn.execute('UPDATE orders SET paid = 1 WHERE id = ?', [orderId]);
    }

    const [payment] = await conn.query(
      `SELECT ${PAYMENT_COLUMNS} FROM payments p
       LEFT JOIN users u ON p.received_by = u.id
       WHERE p.id = ?`,
      [paymentId]
    );
    return toPayment(payment[0]);
  });
}

/**
 * Get payment summary for a date range (for reports)
 */
async function getSummaryByDateRange(from, to) {
  const rows = await query(
    `SELECT
       DATE(created_at) as date,
       method,
       COUNT(*) as count,
       COALESCE(SUM(amount), 0) as total
     FROM payments
     WHERE DATE(created_at) BETWEEN ? AND ?
     GROUP BY DATE(created_at), method
     ORDER BY date, method`,
    [from, to]
  );
  return rows.map(r => ({
    date: r.date,
    method: r.method,
    count: Number(r.count),
    total: parseFloat(r.total),
  }));
}

/**
 * Get total collected for a date range
 */
async function getCollectedTotal(from, to) {
  const row = await queryOne(
    `SELECT COALESCE(SUM(amount), 0) as total FROM payments
     WHERE DATE(created_at) BETWEEN ? AND ?`,
    [from, to]
  );
  return parseFloat(row?.total || 0);
}

module.exports = {
  getByOrderId,
  findById,
  createPayment,
  getSummaryByDateRange,
  getCollectedTotal,
  toPayment,
};