/**
 * Payment Attempt Model (Xendit)
 * Pending Xendit payment requests. A row here is NOT a payment: `payments`
 * (and therefore paidAmount / pay-before-claim) is only written by
 * settleAttempt() once Xendit reports success via webhook or reconciliation.
 */
const { query, queryOne, insert, execute, transaction } = require('../config/database');
const { notFound } = require('../middleware/errorHandler');

const ATTEMPT_COLUMNS = `
  pa.id, pa.order_id, pa.channel_code, pa.reference_id,
  pa.provider_payment_request_id, pa.provider_payment_id,
  pa.amount, pa.currency, pa.status, pa.qr_payload, pa.qr_action_type,
  pa.failure_code, pa.initiated_by, pa.payment_id, pa.expires_at,
  pa.settled_at, pa.created_at, pa.updated_at
`;

function toAttempt(row) {
  if (!row) return null;
  return {
    id: row.id,
    orderId: row.order_id,
    channelCode: row.channel_code,
    referenceId: row.reference_id,
    providerPaymentRequestId: row.provider_payment_request_id || null,
    providerPaymentId: row.provider_payment_id || null,
    amount: parseFloat(row.amount),
    currency: row.currency,
    status: row.status,
    qrPayload: row.qr_payload || null,
    qrActionType: row.qr_action_type || null,
    failureCode: row.failure_code || null,
    initiatedBy: row.initiated_by,
    paymentId: row.payment_id || null,
    expiresAt: row.expires_at || null,
    settledAt: row.settled_at || null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

async function createAttempt(data) {
  const {
    orderId,
    channelCode,
    referenceId,
    amount,
    initiatedBy,
    expiresAt,
  } = data;
  const id = await insert(
    `INSERT INTO payment_attempts
       (order_id, channel_code, reference_id, amount, currency, status, initiated_by, expires_at)
     VALUES (?, ?, ?, ?, 'PHP', 'pending', ?, ?)`,
    [orderId, channelCode, referenceId, amount, initiatedBy, expiresAt]
  );
  return findById(id);
}

async function findById(id) {
  const row = await queryOne(
    `SELECT ${ATTEMPT_COLUMNS} FROM payment_attempts pa WHERE pa.id = ?`,
    [id]
  );
  return toAttempt(row);
}

async function findByReferenceId(referenceId) {
  if (!referenceId) return null;
  const row = await queryOne(
    `SELECT ${ATTEMPT_COLUMNS} FROM payment_attempts pa WHERE pa.reference_id = ?`,
    [referenceId]
  );
  return toAttempt(row);
}

async function findByPaymentRequestId(paymentRequestId) {
  if (!paymentRequestId) return null;
  const row = await queryOne(
    `SELECT ${ATTEMPT_COLUMNS} FROM payment_attempts pa WHERE pa.provider_payment_request_id = ?`,
    [paymentRequestId]
  );
  return toAttempt(row);
}

async function findLatestByOrderId(orderId) {
  const row = await queryOne(
    `SELECT ${ATTEMPT_COLUMNS} FROM payment_attempts pa
     WHERE pa.order_id = ? ORDER BY pa.id DESC LIMIT 1`,
    [orderId]
  );
  return toAttempt(row);
}

async function findPendingByOrderId(orderId) {
  const row = await queryOne(
    `SELECT ${ATTEMPT_COLUMNS} FROM payment_attempts pa
     WHERE pa.order_id = ? AND pa.status = 'pending'
     ORDER BY pa.id DESC LIMIT 1`,
    [orderId]
  );
  return toAttempt(row);
}

async function updateProviderInfo(id, { providerPaymentRequestId, qrPayload, qrActionType }) {
  await execute(
    `UPDATE payment_attempts
     SET provider_payment_request_id = ?, qr_payload = ?, qr_action_type = ?
     WHERE id = ?`,
    [providerPaymentRequestId || null, qrPayload || null, qrActionType || null, id]
  );
  return findById(id);
}

/**
 * Transition a pending attempt to a terminal non-success status.
 * Returns true only when this call performed the transition.
 */
async function markTerminal(id, { status, failureCode = null, providerPaymentId = null }) {
  const affected = await execute(
    `UPDATE payment_attempts
     SET status = ?, failure_code = ?,
         provider_payment_id = COALESCE(?, provider_payment_id)
     WHERE id = ? AND status = 'pending'`,
    [status, failureCode, providerPaymentId, id]
  );
  return affected > 0;
}

/**
 * Settle a pending attempt: insert the real `payments` row and flag the
 * order paid when fully covered — all in one transaction with the attempt
 * row locked, so duplicate webhooks/polls can never double-record.
 *
 * Returns { attempt, paymentId, alreadySettled, alreadyTerminal }.
 */
async function settleAttempt(attemptId, { providerPaymentId = null } = {}) {
  return transaction(async (conn) => {
    const [rows] = await conn.query(
      'SELECT * FROM payment_attempts WHERE id = ? FOR UPDATE',
      [attemptId]
    );
    const attempt = rows[0];
    if (!attempt) throw notFound('Payment attempt not found');

    if (attempt.status === 'succeeded') {
      return { attempt: toAttempt(attempt), paymentId: attempt.payment_id, alreadySettled: true, alreadyTerminal: false };
    }
    if (attempt.status !== 'pending') {
      return { attempt: toAttempt(attempt), paymentId: attempt.payment_id, alreadySettled: false, alreadyTerminal: true };
    }

    const amount = parseFloat(attempt.amount);
    const [orderRows] = await conn.query('SELECT total FROM orders WHERE id = ? FOR UPDATE', [attempt.order_id]);
    if (!orderRows[0]) throw notFound('Order not found');
    const orderTotal = parseFloat(orderRows[0].total);

    const [[paidRow]] = await conn.query(
      'SELECT COALESCE(SUM(amount), 0) AS paid_total FROM payments WHERE order_id = ?',
      [attempt.order_id]
    );
    const paidSoFar = parseFloat(paidRow?.paid_total || 0);

    // Order was already settled another way (e.g. manual counter payment)
    // while this QR was showing: terminal-fail the attempt instead of
    // over-collecting through Xendit.
    if (paidSoFar + amount > orderTotal + 0.005) {
      await conn.execute(
        `UPDATE payment_attempts
         SET status = 'failed', failure_code = 'already_paid_or_amount_mismatch'
         WHERE id = ?`,
        [attempt.id]
      );
      return {
        attempt: { ...toAttempt(attempt), status: 'failed', failureCode: 'already_paid_or_amount_mismatch' },
        paymentId: null,
        alreadySettled: false,
        alreadyTerminal: true,
      };
    }

    const reference = providerPaymentId ? String(providerPaymentId).slice(0, 100) : attempt.reference_id;
    const notes = `Xendit ${attempt.channel_code}${attempt.provider_payment_request_id ? ` · ${attempt.provider_payment_request_id}` : ''}`;

    const [result] = await conn.execute(
      `INSERT INTO payments (order_id, amount, tendered_amount, change_due, method, channel, reference, received_by, notes)
       VALUES (?, ?, ?, ?, 'ewallet', ?, ?, ?, ?)`,
      [attempt.order_id, amount, amount, 0, attempt.channel_code, reference, attempt.initiated_by, notes]
    );
    const paymentId = result.insertId;

    await conn.execute(
      `UPDATE payment_attempts
       SET status = 'succeeded', provider_payment_id = COALESCE(?, provider_payment_id),
           payment_id = ?, settled_at = NOW(), failure_code = NULL
       WHERE id = ?`,
      [providerPaymentId, paymentId, attempt.id]
    );

    if (paidSoFar + amount >= orderTotal - 0.005) {
      await conn.execute('UPDATE orders SET paid = 1 WHERE id = ?', [attempt.order_id]);
    }

    return {
      attempt: {
        ...toAttempt(attempt),
        status: 'succeeded',
        providerPaymentId: providerPaymentId || attempt.provider_payment_id,
        paymentId,
      },
      paymentId,
      alreadySettled: false,
      alreadyTerminal: false,
    };
  });
}

module.exports = {
  createAttempt,
  findById,
  findByReferenceId,
  findByPaymentRequestId,
  findLatestByOrderId,
  findPendingByOrderId,
  updateProviderInfo,
  markTerminal,
  settleAttempt,
  toAttempt,
};
