/**
 * Customer Model
 * Handles reusable customer records
 */
const { query, queryOne, insert, execute } = require('../config/database');
const { parseAddressComponents } = require('../utils/address');

const CUSTOMER_COLUMNS = `
  id, given_name, middle_name, surname, phone, email, address, address_components, notes,
  created_at, updated_at
`;

/**
 * Convert database row to domain object
 */
function toCustomer(row) {
  if (!row) return null;
  const parts = [row.given_name, row.middle_name, row.surname].filter(Boolean);
  return {
    id: row.id,
    givenName: row.given_name,
    middleName: row.middle_name,
    surname: row.surname,
    fullName: parts.join(' '),
    phone: row.phone,
    email: row.email,
    address: row.address,
    addressComponents: parseAddressComponents(row.address_components),
    notes: row.notes,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/**
 * Find customer by ID
 */
async function findById(id) {
  const row = await queryOne(`SELECT ${CUSTOMER_COLUMNS} FROM customers WHERE id = ?`, [id]);
  return toCustomer(row);
}

/**
 * Find customer by phone
 */
async function findByPhone(phone) {
  const row = await queryOne(
    `SELECT ${CUSTOMER_COLUMNS} FROM customers WHERE phone = ?`,
    [phone]
  );
  return toCustomer(row);
}

/**
 * Search customers by name or phone
 */
async function search({ q = '', page = 1, limit = 50 } = {}) {
  const clauses = [];
  const params = [];

  if (q) {
    const term = `%${q}%`;
    clauses.push('(given_name LIKE ? OR middle_name LIKE ? OR surname LIKE ? OR phone LIKE ? OR email LIKE ?)');
    params.push(term, term, term, term, term);
  }

  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';

  const countRow = await queryOne(`SELECT COUNT(*) as total FROM customers ${where}`, params);
  const total = Number(countRow?.total || 0);

  const rows = await query(
    `SELECT ${CUSTOMER_COLUMNS} FROM customers ${where}
     ORDER BY surname, given_name LIMIT ? OFFSET ?`,
    [...params, limit, (page - 1) * limit]
  );

  return {
    customers: rows.map(toCustomer),
    pagination: { page, limit, totalItems: total, totalPages: Math.ceil(total / limit) },
  };
}

/**
 * Create a new customer
 */
async function createCustomer(data) {
  const {
    givenName,
    middleName = null,
    surname,
    phone = null,
    email = null,
    address = null,
    addressComponents = null,
    notes = null,
  } = data;

  const customerId = await insert(
    `INSERT INTO customers (given_name, middle_name, surname, phone, email, address, address_components, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      givenName,
      middleName,
      surname,
      phone,
      email,
      address,
      addressComponents ? JSON.stringify(addressComponents) : null,
      notes,
    ]
  );

  return findById(customerId);
}

/**
 * Update customer
 */
async function updateCustomer(id, updates) {
  const allowed = [
    'given_name', 'middle_name', 'surname', 'phone', 'email',
    'address', 'address_components', 'notes',
  ];
  const set = [];
  const params = [];

  for (const [key, value] of Object.entries(updates)) {
    const dbKey = key.replace(/([A-Z])/g, '_$1').toLowerCase();
    if (allowed.includes(dbKey)) {
      set.push(`${dbKey} = ?`);
      if (dbKey === 'address_components') {
        params.push(value ? JSON.stringify(value) : null);
      } else {
        params.push(value);
      }
    }
  }

  if (set.length === 0) return findById(id);

  params.push(id);
  await execute(`UPDATE customers SET ${set.join(', ')} WHERE id = ?`, params);
  return findById(id);
}

/**
 * Find or create customer by name/phone (for order intake)
 * Returns existing customer if match found, otherwise creates new
 */
async function findOrCreate(data) {
  const { givenName, middleName = null, surname, phone = null } = data;

  // Try exact match on name + phone
  if (phone) {
    const existing = await queryOne(
      `SELECT ${CUSTOMER_COLUMNS} FROM customers
       WHERE given_name = ? AND surname = ? AND phone = ?
         AND (middle_name = ? OR (middle_name IS NULL AND ? = ''))`,
      [givenName, surname, phone, middleName || '', middleName || '']
    );
    if (existing) return toCustomer(existing);
  }

  // Try match on name only (no phone)
  const existing = await queryOne(
    `SELECT ${CUSTOMER_COLUMNS} FROM customers
     WHERE given_name = ? AND surname = ? AND phone IS NULL
       AND (middle_name = ? OR (middle_name IS NULL AND ? = ''))`,
    [givenName, surname, middleName || '', middleName || '']
  );
  if (existing) return toCustomer(existing);

  // Create new
  return createCustomer(data);
}

/**
 * Get customer order count and total spent
 */
async function getCustomerStats(customerId) {
  const row = await queryOne(
    `SELECT
       COUNT(*) as order_count,
       COALESCE(SUM(total), 0) as total_spent,
       COALESCE(SUM(CASE WHEN paid = 1 THEN total ELSE 0 END), 0) as total_paid
     FROM orders WHERE customer_id = ?`,
    [customerId]
  );
  return {
    orderCount: Number(row?.order_count || 0),
    totalSpent: parseFloat(row?.total_spent || 0),
    totalPaid: parseFloat(row?.total_paid || 0),
    balance: parseFloat(row?.total_spent || 0) - parseFloat(row?.total_paid || 0),
  };
}

module.exports = {
  findById,
  findByPhone,
  search,
  createCustomer,
  updateCustomer,
  findOrCreate,
  getCustomerStats,
  toCustomer,
};