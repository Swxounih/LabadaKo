/**
 * User Model
 * Handles users, roles, permissions, authentication
 */
const { query, queryOne, insert, execute, transaction } = require('../config/database');
const bcrypt = require('bcryptjs');

const USER_COLUMNS = `
  u.id, u.username, u.password_hash, u.given_name, u.middle_name, u.surname,
  u.role_id, u.active, u.last_login_at, u.created_at, u.updated_at,
  r.name as role_name, r.description as role_description
`;

/**
 * Convert database row to domain object
 */
function toUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    username: row.username,
    // password_hash intentionally omitted from domain object
    givenName: row.given_name,
    middleName: row.middle_name,
    surname: row.surname,
    fullName: [row.given_name, row.middle_name, row.surname].filter(Boolean).join(' '),
    roleId: row.role_id,
    roleName: row.role_name,
    roleDescription: row.role_description,
    active: Boolean(row.active),
    lastLoginAt: row.last_login_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/**
 * Find user by ID with role
 */
async function findById(id) {
  const row = await queryOne(
    `SELECT ${USER_COLUMNS} FROM users u JOIN roles r ON u.role_id = r.id WHERE u.id = ?`,
    [id]
  );
  return toUser(row);
}

/**
 * Find user by username with role
 */
async function findByUsername(username) {
  const row = await queryOne(
    `SELECT ${USER_COLUMNS} FROM users u JOIN roles r ON u.role_id = r.id WHERE u.username = ?`,
    [username]
  );
  return toUser(row);
}

/**
 * Find user by username including password_hash (for auth)
 */
async function findByUsernameWithHash(username) {
  const row = await queryOne(
    `SELECT u.*, r.name as role_name, r.description as role_description
     FROM users u JOIN roles r ON u.role_id = r.id WHERE u.username = ?`,
    [username]
  );
  if (!row) return null;
  return {
    ...toUser(row),
    passwordHash: row.password_hash,
  };
}

/**
 * List all users with pagination
 */
async function listUsers({ page = 1, limit = 50, q = '', roleId, active } = {}) {
  const clauses = [];
  const params = [];

  if (q) {
    const term = `%${q}%`;
    clauses.push('(u.username LIKE ? OR u.given_name LIKE ? OR u.surname LIKE ?)');
    params.push(term, term, term);
  }

  if (roleId) {
    clauses.push('u.role_id = ?');
    params.push(roleId);
  }

  if (active !== undefined) {
    clauses.push('u.active = ?');
    params.push(active ? 1 : 0);
  }

  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';

  const [countRow] = await connectionPool.query(
    `SELECT COUNT(*) as total FROM users u ${where}`, params
  );
  // Using query helper would be better but need to handle params array
  const total = Number(countRow?.[0]?.total || 0);

  const rows = await query(
    `SELECT ${USER_COLUMNS} FROM users u JOIN roles r ON u.role_id = r.id ${where}
     ORDER BY u.created_at DESC LIMIT ? OFFSET ?`,
    [...params, limit, (page - 1) * limit]
  );

  return {
    users: rows.map(toUser),
    pagination: { page, limit, totalItems: total, totalPages: Math.ceil(total / limit) },
  };
}

/**
 * Create a new user
 */
async function createUser(userData) {
  const {
    username,
    password,
    givenName,
    middleName = null,
    surname,
    roleId = 2, // default EMPLOYEE
    active = true,
  } = userData;

  const passwordHash = await bcrypt.hash(password, 12);

  const userId = await insert(
    `INSERT INTO users (username, password_hash, given_name, middle_name, surname, role_id, active)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [username, passwordHash, givenName, middleName, surname, roleId, active ? 1 : 0]
  );

  return findById(userId);
}

/**
 * Update user
 */
async function updateUser(id, updates) {
  const allowed = ['given_name', 'middle_name', 'surname', 'role_id', 'active'];
  const set = [];
  const params = [];

  for (const [key, value] of Object.entries(updates)) {
    const dbKey = key.replace(/([A-Z])/g, '_$1').toLowerCase();
    if (allowed.includes(dbKey)) {
      set.push(`${dbKey} = ?`);
      params.push(value);
    }
  }

  if (set.length === 0) return findById(id);

  params.push(id);
  await execute(`UPDATE users SET ${set.join(', ')} WHERE id = ?`, params);
  return findById(id);
}

/**
 * Change user password
 */
async function changePassword(id, newPassword) {
  const passwordHash = await bcrypt.hash(newPassword, 12);
  await execute('UPDATE users SET password_hash = ? WHERE id = ?', [passwordHash, id]);
  return { success: true };
}

/**
 * Verify password
 */
async function verifyPassword(password, hash) {
  return bcrypt.compare(password, hash);
}

/**
 * Update last login timestamp
 */
async function updateLastLogin(id) {
  await execute('UPDATE users SET last_login_at = NOW() WHERE id = ?', [id]);
}

/**
 * Get user permissions (via role)
 */
async function getUserPermissions(userId) {
  const rows = await query(
    `SELECT p.name, p.category
     FROM permissions p
     JOIN role_permissions rp ON p.id = rp.permission_id
     JOIN users u ON u.role_id = rp.role_id
     WHERE u.id = ?`,
    [userId]
  );
  return rows.map(r => r.name);
}

/**
 * Check if user has permission
 */
async function hasPermission(userId, permissionName) {
  const perms = await getUserPermissions(userId);
  return perms.includes(permissionName);
}

/**
 * Get all roles
 */
async function getRoles() {
  return query('SELECT id, name, description FROM roles ORDER BY id');
}

/**
 * Get all permissions grouped by category
 */
async function getPermissions() {
  return query('SELECT id, name, description, category FROM permissions ORDER BY category, name');
}

/**
 * Get role permissions
 */
async function getRolePermissions(roleId) {
  return query(
    `SELECT p.id, p.name, p.description, p.category
     FROM permissions p
     JOIN role_permissions rp ON p.id = rp.permission_id
     WHERE rp.role_id = ?
     ORDER BY p.category, p.name`,
    [roleId]
  );
}

/**
 * Set role permissions (replace all)
 */
async function setRolePermissions(roleId, permissionIds) {
  await transaction(async (conn) => {
    await conn.execute('DELETE FROM role_permissions WHERE role_id = ?', [roleId]);
    if (permissionIds.length > 0) {
      const values = permissionIds.map(pid => [roleId, pid]);
      await conn.query(
        'INSERT INTO role_permissions (role_id, permission_id) VALUES ?',
        [values]
      );
    }
  });
  return getRolePermissions(roleId);
}

module.exports = {
  findById,
  findByUsername,
  findByUsernameWithHash,
  listUsers,
  createUser,
  updateUser,
  changePassword,
  verifyPassword,
  updateLastLogin,
  getUserPermissions,
  hasPermission,
  getRoles,
  getPermissions,
  getRolePermissions,
  setRolePermissions,
  toUser,
};