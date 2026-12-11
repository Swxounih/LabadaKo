/**
 * AuditLog Model
 * Records important user actions for compliance/debugging
 */
const { query, queryOne, insert } = require('../config/database');

const AUDIT_COLUMNS = `
  id, user_id, action, entity_type, entity_id, old_values, new_values,
  ip_address, user_agent, created_at
`;

/**
 * Convert audit log row
 */
function toAuditLog(row) {
  if (!row) return null;
  return {
    id: row.id,
    userId: row.user_id,
    action: row.action,
    entityType: row.entity_type,
    entityId: row.entity_id,
    oldValues: row.old_values ? JSON.parse(row.old_values) : null,
    newValues: row.new_values ? JSON.parse(row.new_values) : null,
    ipAddress: row.ip_address,
    userAgent: row.user_agent,
    createdAt: row.created_at,
  };
}

/**
 * Log an action
 */
async function log(data) {
  const {
    userId = null,
    action,
    entityType = null,
    entityId = null,
    oldValues = null,
    newValues = null,
    ipAddress = null,
    userAgent = null,
  } = data;

  await insert(
    `INSERT INTO audit_logs (user_id, action, entity_type, entity_id, old_values, new_values, ip_address, user_agent)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      userId,
      action,
      entityType,
      entityId,
      oldValues ? JSON.stringify(oldValues) : null,
      newValues ? JSON.stringify(newValues) : null,
      ipAddress,
      userAgent,
    ]
  );
}

/**
 * Get audit logs with filters
 */
async function getLogs({
  userId = null,
  action = null,
  entityType = null,
  entityId = null,
  from = null,
  to = null,
  page = 1,
  limit = 100,
} = {}) {
  const clauses = [];
  const params = [];

  if (userId) {
    clauses.push('user_id = ?');
    params.push(userId);
  }
  if (action) {
    clauses.push('action = ?');
    params.push(action);
  }
  if (entityType) {
    clauses.push('entity_type = ?');
    params.push(entityType);
  }
  if (entityId) {
    clauses.push('entity_id = ?');
    params.push(entityId);
  }
  if (from) {
    clauses.push('DATE(created_at) >= ?');
    params.push(from);
  }
  if (to) {
    clauses.push('DATE(created_at) <= ?');
    params.push(to);
  }

  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';

  const countRow = await queryOne(`SELECT COUNT(*) as total FROM audit_logs ${where}`, params);
  const total = Number(countRow?.total || 0);

  const rows = await query(
    `SELECT ${AUDIT_COLUMNS} FROM audit_logs ${where}
     ORDER BY created_at DESC LIMIT ? OFFSET ?`,
    [...params, limit, (page - 1) * limit]
  );

  return {
    logs: rows.map(toAuditLog),
    pagination: { page, limit, totalItems: total, totalPages: Math.ceil(total / limit) },
  };
}

/**
 * Get recent audit logs for an entity
 */
async function getEntityHistory(entityType, entityId, limit = 50) {
  const rows = await query(
    `SELECT ${AUDIT_COLUMNS} FROM audit_logs
     WHERE entity_type = ? AND entity_id = ?
     ORDER BY created_at DESC LIMIT ?`,
    [entityType, entityId, limit]
  );
  return rows.map(toAuditLog);
}

/**
 * Get audit log summary by action
 */
async function getActionSummary(from, to) {
  const rows = await query(
    `SELECT action, COUNT(*) as count
     FROM audit_logs
     WHERE DATE(created_at) BETWEEN ? AND ?
     GROUP BY action
     ORDER BY count DESC`,
    [from, to]
  );
  return rows.map(r => ({ action: r.action, count: Number(r.count) }));
}

module.exports = {
  log,
  getLogs,
  getEntityHistory,
  getActionSummary,
  toAuditLog,
};