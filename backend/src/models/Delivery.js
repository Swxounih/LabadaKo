/**
 * Delivery Model
 * One row per pickup or return leg of an order
 */
const { query, queryOne, insert, execute } = require('../config/database');

const DELIVERY_SELECT = `
  SELECT d.*, DATE_FORMAT(d.scheduled_date, '%Y-%m-%d') AS scheduled_date_str,
    o.claim_no, o.status AS order_status, o.fulfillment_type,
    o.total AS order_total, o.paid AS order_paid, o.weight_kg AS order_weight_kg,
    o.walkin_given_name, o.walkin_middle_name, o.walkin_surname, o.walkin_phone,
    c.given_name AS customer_given, c.middle_name AS customer_middle,
    c.surname AS customer_surname, c.phone AS customer_phone,
    r.given_name AS rider_given, r.middle_name AS rider_middle,
    r.surname AS rider_surname, r.phone AS rider_phone, r.username AS rider_username,
    r.active AS rider_active,
    s.code AS service_code, s.name AS service_name,
    z.eta_text AS zone_eta
  FROM deliveries d
  JOIN orders o ON d.order_id = o.id
  LEFT JOIN services s ON o.service_id = s.id
  LEFT JOIN customers c ON o.customer_id = c.id
  LEFT JOIN users r ON d.assigned_to = r.id
  LEFT JOIN delivery_zones z ON d.zone_id = z.id
`;

function toDelivery(row) {
  if (!row) return null;

  const customerFullName = row.customer_given || row.customer_surname
    ? [row.customer_given, row.customer_middle, row.customer_surname].filter(Boolean).join(' ')
    : [row.walkin_given_name, row.walkin_middle_name, row.walkin_surname].filter(Boolean).join(' ');
  const customerPhone = row.customer_phone || row.walkin_phone || null;

  return {
    id: row.id,
    orderId: row.order_id,
    kind: row.kind,
    status: row.status,
    address: row.address,
    zoneId: row.zone_id,
    zoneName: row.zone_name,
    zoneEta: row.zone_eta || null,
    fee: parseFloat(row.fee),
    scheduledDate: row.scheduled_date_str || row.scheduled_date,
    slotLabel: row.slot_label,
    assignedTo: row.assigned_to,
    assignedAt: row.assigned_at,
    dispatchedAt: row.dispatched_at,
    deliveredAt: row.delivered_at,
    failedAt: row.failed_at,
    failureReason: row.failure_reason,
    notes: row.notes,
    createdBy: row.created_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    rider: row.assigned_to ? {
      id: row.assigned_to,
      username: row.rider_username,
      fullName: [row.rider_given, row.rider_middle, row.rider_surname].filter(Boolean).join(' '),
      phone: row.rider_phone || null,
      active: Boolean(row.rider_active),
    } : null,
    order: row.claim_no ? {
      id: row.order_id,
      claimNo: row.claim_no,
      status: row.order_status,
      fulfillmentType: row.fulfillment_type,
      serviceCode: row.service_code,
      serviceName: row.service_name,
      total: parseFloat(row.order_total),
      paid: Boolean(row.order_paid),
      weightKg: row.order_weight_kg === null || row.order_weight_kg === undefined
        ? null
        : parseFloat(row.order_weight_kg),
      pricePending: row.order_weight_kg === null || row.order_weight_kg === undefined,
      customerName: customerFullName || 'Walk-in',
      customerPhone,
    } : null,
  };
}

/**
 * Insert one delivery leg inside an existing order-creation transaction.
 */
async function createLegWithConn(conn, orderId, leg, createdBy) {
  const [result] = await conn.execute(
    `INSERT INTO deliveries
      (order_id, kind, status, address, zone_id, zone_name, fee, scheduled_date, slot_label, created_by)
     VALUES (?, ?, 'scheduled', ?, ?, ?, ?, ?, ?, ?)`,
    [
      orderId,
      leg.kind,
      leg.address,
      leg.zoneId || null,
      leg.zoneName || null,
      leg.fee,
      leg.scheduledDate,
      leg.slotLabel,
      createdBy || null,
    ]
  );
  const deliveryId = result.insertId;
  await conn.execute(
    `INSERT INTO delivery_events (delivery_id, status, note, changed_by)
     VALUES (?, 'scheduled', ?, ?)`,
    [deliveryId, 'Delivery scheduled', createdBy || null]
  );
  return deliveryId;
}

async function getEventsForDeliveries(deliveryIds) {
  if (!deliveryIds.length) return new Map();
  const placeholders = deliveryIds.map(() => '?').join(',');
  const rows = await query(
    `SELECT de.*, u.given_name, u.surname
     FROM delivery_events de
     LEFT JOIN users u ON de.changed_by = u.id
     WHERE de.delivery_id IN (${placeholders})
     ORDER BY de.changed_at, de.id`,
    deliveryIds
  );
  const map = new Map();
  for (const r of rows) {
    const entry = {
      id: r.id,
      status: r.status,
      note: r.note,
      changedBy: r.changed_by ? {
        id: r.changed_by,
        fullName: [r.given_name, r.surname].filter(Boolean).join(' '),
      } : null,
      changedAt: r.changed_at,
    };
    if (!map.has(r.delivery_id)) map.set(r.delivery_id, []);
    map.get(r.delivery_id).push(entry);
  }
  return map;
}

async function attachEvents(deliveries) {
  const byOrder = new Map();
  for (const d of deliveries) {
    if (!byOrder.has(d.orderId)) byOrder.set(d.orderId, []);
    byOrder.get(d.orderId).push(d);
  }
  const eventsMap = await getEventsForDeliveries(deliveries.map((d) => d.id));
  for (const d of deliveries) {
    d.events = eventsMap.get(d.id) || [];
  }
  return deliveries;
}

/**
 * List deliveries with optional filters, grouped status counts.
 * status: 'active' | 'all' | a delivery status
 */
async function listDeliveries({ status, kind, date, riderId, q } = {}) {
  const clauses = [];
  const params = [];

  if (kind && kind !== 'all') {
    clauses.push('d.kind = ?');
    params.push(kind);
  }
  if (date) {
    clauses.push('d.scheduled_date = ?');
    params.push(date);
  }
  if (riderId) {
    clauses.push('d.assigned_to = ?');
    params.push(riderId);
  }
  if (q) {
    const term = `%${q}%`;
    clauses.push(`(
      o.claim_no LIKE ? OR d.zone_name LIKE ? OR d.address LIKE ?
      OR c.given_name LIKE ? OR c.surname LIKE ?
      OR o.walkin_given_name LIKE ? OR o.walkin_surname LIKE ?
      OR r.given_name LIKE ? OR r.surname LIKE ?
    )`);
    params.push(term, term, term, term, term, term, term, term, term);
  }

  const baseWhere = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';

  // Counts respect the non-status filters
  const countRows = await query(
    `SELECT d.status, COUNT(*) AS count
     FROM deliveries d
     JOIN orders o ON d.order_id = o.id
     LEFT JOIN customers c ON o.customer_id = c.id
     LEFT JOIN users r ON d.assigned_to = r.id
     ${baseWhere} GROUP BY d.status`,
    params
  );
  const counts = {
    all: 0, active: 0, scheduled: 0, assigned: 0, out_for_delivery: 0,
    delivered: 0, failed: 0, cancelled: 0,
  };
  for (const row of countRows) {
    const value = Number(row.count);
    counts[row.status] = value;
    counts.all += value;
    if (['scheduled', 'assigned', 'out_for_delivery'].includes(row.status)) {
      counts.active += value;
    }
  }

  const whereClauses = [...clauses];
  const whereParams = [...params];
  if (status === 'active') {
    whereClauses.push("d.status IN ('scheduled', 'assigned', 'out_for_delivery')");
  } else if (status && status !== 'all') {
    whereClauses.push('d.status = ?');
    whereParams.push(status);
  }
  const where = whereClauses.length ? `WHERE ${whereClauses.join(' AND ')}` : '';

  const rows = await query(
    `${DELIVERY_SELECT} ${where}
     ORDER BY FIELD(d.status, 'out_for_delivery', 'failed', 'assigned', 'scheduled', 'delivered', 'cancelled'),
       d.scheduled_date ASC, d.id ASC`,
    whereParams
  );
  const deliveries = rows.map(toDelivery);
  await attachEvents(deliveries);
  return { deliveries, counts };
}

async function findById(id, { withEvents = true } = {}) {
  const row = await queryOne(`${DELIVERY_SELECT} WHERE d.id = ?`, [id]);
  const delivery = toDelivery(row);
  if (delivery && withEvents) {
    delivery.events = (await getEventsForDeliveries([delivery.id])).get(delivery.id) || [];
  }
  return delivery;
}

async function listByOrder(orderId, { withEvents = true } = {}) {
  const rows = await query(
    `${DELIVERY_SELECT} WHERE d.order_id = ? ORDER BY FIELD(d.kind, 'pickup', 'return'), d.id`,
    [orderId]
  );
  const deliveries = rows.map(toDelivery);
  if (withEvents) await attachEvents(deliveries);
  return deliveries;
}

/** Return leg that still needs to be completed/cancelled (blocks manual claim). */
async function findOpenReturnLeg(orderId) {
  const row = await queryOne(
    `SELECT id, status FROM deliveries
     WHERE order_id = ? AND kind = 'return' AND status NOT IN ('delivered', 'cancelled')
     LIMIT 1`,
    [orderId]
  );
  return row || null;
}

async function setRider(id, riderId, now = new Date()) {
  await execute(
    `UPDATE deliveries SET status = 'assigned', assigned_to = ?, assigned_at = ? WHERE id = ?`,
    [riderId, now, id]
  );
}

async function unassign(id) {
  await execute(
    `UPDATE deliveries SET status = 'scheduled', assigned_to = NULL, assigned_at = NULL WHERE id = ?`,
    [id]
  );
}

async function setStatus(id, status, fields = {}) {
  const cols = ['status = ?'];
  const params = [status];
  const map = {
    dispatchedAt: 'dispatched_at',
    deliveredAt: 'delivered_at',
    failedAt: 'failed_at',
    failureReason: 'failure_reason',
  };
  for (const [key, col] of Object.entries(map)) {
    if (fields[key] !== undefined) {
      cols.push(`${col} = ?`);
      params.push(fields[key]);
    }
  }
  params.push(id);
  await execute(`UPDATE deliveries SET ${cols.join(', ')} WHERE id = ?`, params);
}

async function addEvent(deliveryId, status, note, changedBy) {
  await insert(
    'INSERT INTO delivery_events (delivery_id, status, note, changed_by) VALUES (?, ?, ?, ?)',
    [deliveryId, status, note || null, changedBy || null]
  );
}

/** Active staff accounts are eligible riders. */
async function listRiders() {
  const rows = await query(
    `SELECT u.id, u.username, u.given_name, u.middle_name, u.surname, u.phone, u.role_id, r.name AS role_name
     FROM users u JOIN roles r ON u.role_id = r.id
     WHERE u.active = 1
     ORDER BY u.given_name, u.surname`
  );
  return rows.map((r) => ({
    id: r.id,
    username: r.username,
    fullName: [r.given_name, r.middle_name, r.surname].filter(Boolean).join(' '),
    phone: r.phone || null,
    roleName: r.role_name,
  }));
}

module.exports = {
  createLegWithConn,
  listDeliveries,
  findById,
  listByOrder,
  findOpenReturnLeg,
  setRider,
  unassign,
  setStatus,
  addEvent,
  listRiders,
  toDelivery,
};
