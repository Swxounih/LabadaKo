/**
 * Database Configuration
 * Creates and manages MySQL connection pool
 */
require('dotenv').config();
const mysql = require('mysql2/promise');

// Validate required environment variables
const requiredEnvVars = ['DB_HOST', 'DB_USER', 'DB_NAME'];
for (const varName of requiredEnvVars) {
  if (!process.env[varName]) {
    console.warn(`Warning: ${varName} is not set in environment variables`);
  }
}

// Create connection pool
const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT || '3306', 10),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'labadako',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  enableKeepAlive: true,
  keepAliveInitialDelay: 0,
  // MySQL 8 caching_sha2_password first-login (cold auth cache, e.g. fresh
  // Railway MySQL user) needs RSA key retrieval over the non-TLS connection,
  // otherwise mysql2 refuses to authenticate. Safe here because app<->DB
  // traffic stays on the host's private network; do NOT point DB_HOST at a
  // public endpoint with this on — use TLS (`ssl`) for public connections.
  allowPublicKeyRetrieval: true,
  // Return dates as Date objects, not strings
  dateStrings: false,
  // Support for JSON columns
  supportBigNumbers: true,
  bigNumberStrings: false,
});

/**
 * Test database connection
 * @returns {Promise<boolean>} True if connection successful
 */
async function testConnection() {
  try {
    const connection = await pool.getConnection();
    await connection.ping();
    connection.release();
    console.log('✓ Database connection successful');
    return true;
  } catch (error) {
    console.error('✗ Database connection failed:', error.message);
    return false;
  }
}

// Keep in sync with database/schema_v2.sql + scripts/migrate-xendit-payments.js.
const CREATE_PAYMENT_ATTEMPTS_SQL = `
CREATE TABLE IF NOT EXISTS \`payment_attempts\` (
  \`id\` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  \`order_id\` INT UNSIGNED NOT NULL,
  \`channel_code\` VARCHAR(20) NOT NULL,
  \`reference_id\` VARCHAR(255) NOT NULL,
  \`provider_payment_request_id\` VARCHAR(100) DEFAULT NULL,
  \`provider_payment_id\` VARCHAR(100) DEFAULT NULL,
  \`amount\` DECIMAL(10,2) NOT NULL,
  \`currency\` CHAR(3) NOT NULL DEFAULT 'PHP',
  \`status\` ENUM('pending','succeeded','failed','expired','cancelled') NOT NULL DEFAULT 'pending',
  \`qr_payload\` TEXT DEFAULT NULL,
  \`qr_action_type\` VARCHAR(40) DEFAULT NULL,
  \`failure_code\` VARCHAR(100) DEFAULT NULL,
  \`initiated_by\` INT UNSIGNED NOT NULL,
  \`payment_id\` INT UNSIGNED DEFAULT NULL,
  \`expires_at\` DATETIME DEFAULT NULL,
  \`settled_at\` DATETIME DEFAULT NULL,
  \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  \`updated_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (\`id\`),
  UNIQUE KEY \`uk_pa_reference_id\` (\`reference_id\`),
  UNIQUE KEY \`uk_pa_provider_request_id\` (\`provider_payment_request_id\`),
  KEY \`idx_pa_order_id\` (\`order_id\`),
  KEY \`idx_pa_status\` (\`status\`),
  KEY \`idx_pa_created_at\` (\`created_at\`),
  CONSTRAINT \`fk_pa_order\` FOREIGN KEY (\`order_id\`) REFERENCES \`orders\` (\`id\`) ON DELETE CASCADE,
  CONSTRAINT \`fk_pa_user\` FOREIGN KEY (\`initiated_by\`) REFERENCES \`users\` (\`id\`) ON DELETE RESTRICT,
  CONSTRAINT \`fk_pa_payment\` FOREIGN KEY (\`payment_id\`) REFERENCES \`payments\` (\`id\`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`;

/**
 * Idempotently apply the Xendit schema (payments.channel + payment_attempts)
 * at boot. Deployed DBs created before the Xendit feature lack both, and
 * PaaS deploys don't run the migrate scripts — without this, QR payment
 * endpoints 500 with ER_NO_SUCH_TABLE. Safe to run on every startup.
 */
async function ensureXenditPaymentSchema() {
  const [cols] = await pool.execute(
    `SELECT COUNT(*) AS c FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'payments' AND COLUMN_NAME = 'channel'`
  );
  if (Number(cols[0]?.c || 0) === 0) {
    await pool.execute(
      "ALTER TABLE payments ADD COLUMN channel VARCHAR(20) DEFAULT NULL AFTER method"
    );
    console.log('✓ Added payments.channel');
  }
  await pool.execute(CREATE_PAYMENT_ATTEMPTS_SQL);
  console.log('✓ Xendit payment schema ready (payment_attempts)');
}

// Keep in sync with database/schema_v2.sql + scripts/migrate-delivery.js.
const CREATE_DELIVERY_ZONES_SQL = `
CREATE TABLE IF NOT EXISTS \`delivery_zones\` (
  \`id\` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  \`name\` VARCHAR(100) NOT NULL,
  \`barangay_code\` VARCHAR(10) DEFAULT NULL,
  \`fee\` DECIMAL(10,2) NOT NULL DEFAULT 0,
  \`eta_text\` VARCHAR(100) DEFAULT NULL,
  \`active\` TINYINT(1) NOT NULL DEFAULT 1,
  \`sort_order\` SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  \`updated_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (\`id\`),
  UNIQUE KEY \`uk_delivery_zones_barangay\` (\`barangay_code\`),
  KEY \`idx_active_sort\` (\`active\`, \`sort_order\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`;

const CREATE_DELIVERIES_SQL = `
CREATE TABLE IF NOT EXISTS \`deliveries\` (
  \`id\` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  \`order_id\` INT UNSIGNED NOT NULL,
  \`kind\` ENUM('pickup','return') NOT NULL,
  \`status\` ENUM('scheduled','assigned','out_for_delivery','delivered','failed','cancelled') NOT NULL DEFAULT 'scheduled',
  \`address\` TEXT NOT NULL,
  \`zone_id\` INT UNSIGNED DEFAULT NULL,
  \`zone_name\` VARCHAR(100) DEFAULT NULL,
  \`fee\` DECIMAL(10,2) NOT NULL DEFAULT 0,
  \`scheduled_date\` DATE NOT NULL,
  \`slot_label\` VARCHAR(80) NOT NULL,
  \`assigned_to\` INT UNSIGNED DEFAULT NULL,
  \`assigned_at\` DATETIME DEFAULT NULL,
  \`dispatched_at\` DATETIME DEFAULT NULL,
  \`delivered_at\` DATETIME DEFAULT NULL,
  \`failed_at\` DATETIME DEFAULT NULL,
  \`failure_reason\` VARCHAR(255) DEFAULT NULL,
  \`notes\` TEXT DEFAULT NULL,
  \`created_by\` INT UNSIGNED DEFAULT NULL,
  \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  \`updated_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (\`id\`),
  KEY \`idx_deliveries_order\` (\`order_id\`),
  KEY \`idx_deliveries_kind_status\` (\`kind\`, \`status\`),
  KEY \`idx_deliveries_scheduled_date\` (\`scheduled_date\`),
  KEY \`idx_deliveries_assigned_to\` (\`assigned_to\`),
  CONSTRAINT \`fk_delivery_order\` FOREIGN KEY (\`order_id\`) REFERENCES \`orders\` (\`id\`) ON DELETE CASCADE,
  CONSTRAINT \`fk_delivery_zone\` FOREIGN KEY (\`zone_id\`) REFERENCES \`delivery_zones\` (\`id\`) ON DELETE SET NULL,
  CONSTRAINT \`fk_delivery_rider\` FOREIGN KEY (\`assigned_to\`) REFERENCES \`users\` (\`id\`) ON DELETE SET NULL,
  CONSTRAINT \`fk_delivery_created_by\` FOREIGN KEY (\`created_by\`) REFERENCES \`users\` (\`id\`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`;

const CREATE_DELIVERY_EVENTS_SQL = `
CREATE TABLE IF NOT EXISTS \`delivery_events\` (
  \`id\` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  \`delivery_id\` INT UNSIGNED NOT NULL,
  \`status\` VARCHAR(30) NOT NULL,
  \`note\` VARCHAR(255) DEFAULT NULL,
  \`changed_by\` INT UNSIGNED DEFAULT NULL,
  \`changed_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (\`id\`),
  KEY \`idx_de_delivery\` (\`delivery_id\`),
  CONSTRAINT \`fk_de_delivery\` FOREIGN KEY (\`delivery_id\`) REFERENCES \`deliveries\` (\`id\`) ON DELETE CASCADE,
  CONSTRAINT \`fk_de_user\` FOREIGN KEY (\`changed_by\`) REFERENCES \`users\` (\`id\`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`;

async function columnExists(table, column) {
  const cols = await query(
    `SELECT COUNT(*) AS c FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    [table, column]
  );
  return Number(cols[0]?.c || 0) > 0;
}

/**
 * Idempotently apply the pickup & delivery schema at boot. Deployed DBs
 * created before the feature lack these columns/tables, and PaaS deploys
 * don't run the migrate scripts. Safe to run on every startup.
 */
async function ensureDeliverySchema() {
  if (!(await columnExists('users', 'phone'))) {
    await pool.execute('ALTER TABLE users ADD COLUMN phone VARCHAR(20) DEFAULT NULL AFTER surname');
    console.log('✓ Added users.phone');
  }

  if (!(await columnExists('orders', 'fulfillment_type'))) {
    await pool.execute(
      "ALTER TABLE orders ADD COLUMN fulfillment_type ENUM('dropoff','pickup','delivery','pickup_and_delivery') NOT NULL DEFAULT 'dropoff' AFTER user_id"
    );
    console.log('✓ Added orders.fulfillment_type');
  }
  const [weightCol] = await pool.execute(
    `SELECT IS_NULLABLE AS nullable FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'orders' AND COLUMN_NAME = 'weight_kg'`
  );
  if (weightCol[0]?.nullable === 'NO') {
    await pool.execute('ALTER TABLE orders MODIFY COLUMN weight_kg DECIMAL(6,2) DEFAULT NULL');
    console.log('✓ Made orders.weight_kg nullable');
  }
  if (!(await columnExists('orders', 'delivery_fee'))) {
    await pool.execute(
      'ALTER TABLE orders ADD COLUMN delivery_fee DECIMAL(10,2) NOT NULL DEFAULT 0 AFTER rush_fee'
    );
    console.log('✓ Added orders.delivery_fee');
  }
  if (!(await columnExists('orders', 'weighed_at'))) {
    await pool.execute('ALTER TABLE orders ADD COLUMN weighed_at DATETIME DEFAULT NULL AFTER notes');
    console.log('✓ Added orders.weighed_at');
  }
  if (!(await columnExists('orders', 'weighed_by'))) {
    await pool.execute(
      'ALTER TABLE orders ADD COLUMN weighed_by INT UNSIGNED DEFAULT NULL AFTER weighed_at'
    );
    console.log('✓ Added orders.weighed_by');
    const [fk] = await pool.execute(
      `SELECT COUNT(*) AS c FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'orders' AND CONSTRAINT_NAME = 'fk_order_weighed_by'`
    );
    if (Number(fk[0]?.c || 0) === 0) {
      await pool.execute(
        'ALTER TABLE orders ADD CONSTRAINT fk_order_weighed_by FOREIGN KEY (weighed_by) REFERENCES users (id) ON DELETE SET NULL'
      );
    }
  }
  const [fulfillIdx] = await pool.execute(
    `SELECT COUNT(*) AS c FROM INFORMATION_SCHEMA.STATISTICS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'orders' AND INDEX_NAME = 'idx_fulfillment_type'`
  );
  if (Number(fulfillIdx[0]?.c || 0) === 0) {
    await pool.execute('ALTER TABLE orders ADD KEY idx_fulfillment_type (fulfillment_type)');
  }

  if (!(await columnExists('business_settings', 'delivery_enabled'))) {
    await pool.execute(
      'ALTER TABLE business_settings ADD COLUMN delivery_enabled TINYINT(1) NOT NULL DEFAULT 1 AFTER receipt_footer'
    );
    console.log('✓ Added business_settings.delivery_enabled');
  }
  if (!(await columnExists('business_settings', 'delivery_municipality'))) {
    await pool.execute(
      "ALTER TABLE business_settings ADD COLUMN delivery_municipality VARCHAR(100) DEFAULT 'Your Municipality' AFTER delivery_enabled"
    );
    console.log('✓ Added business_settings.delivery_municipality');
  }
  if (!(await columnExists('business_settings', 'delivery_slots'))) {
    await pool.execute(
      'ALTER TABLE business_settings ADD COLUMN delivery_slots TEXT DEFAULT NULL AFTER delivery_municipality'
    );
    console.log('✓ Added business_settings.delivery_slots');
  }
  if (!(await columnExists('business_settings', 'delivery_instructions'))) {
    await pool.execute(
      'ALTER TABLE business_settings ADD COLUMN delivery_instructions TEXT DEFAULT NULL AFTER delivery_slots'
    );
    console.log('✓ Added business_settings.delivery_instructions');
  }

  // Backfill neutral defaults for existing settings rows
  const { DEFAULT_DELIVERY_SLOTS } = require('../utils/delivery');
  await pool.execute(
    `UPDATE business_settings
     SET delivery_slots = ?
     WHERE id = 1 AND (delivery_slots IS NULL OR delivery_slots = '')`,
    [JSON.stringify(DEFAULT_DELIVERY_SLOTS)]
  );
  await pool.execute(
    `UPDATE business_settings
     SET delivery_municipality = 'Your Municipality'
     WHERE id = 1 AND (delivery_municipality IS NULL OR delivery_municipality = '')`
  );
  await pool.execute(
    `UPDATE business_settings
     SET delivery_instructions = ?
     WHERE id = 1 AND delivery_instructions IS NULL`,
    ['We deliver within the covered zones only. Please have the laundry ready at the scheduled time.']
  );

  await pool.execute(CREATE_DELIVERY_ZONES_SQL);
  await pool.execute(CREATE_DELIVERIES_SQL);
  await pool.execute(CREATE_DELIVERY_EVENTS_SQL);
  const [zoneCount] = await pool.execute('SELECT COUNT(*) AS c FROM delivery_zones');
  if (Number(zoneCount[0]?.c || 0) === 0) {
    await pool.execute(
      `INSERT INTO delivery_zones (name, fee, eta_text, active, sort_order)
       VALUES ('Zone 1', 50.00, '2-3 days', 1, 1)`
    );
  }
  console.log('✓ Pickup & delivery schema ready');
}

/**
 * Idempotently apply the address directory schema at boot:
 * - business_settings.address_components (PSGC codes/names JSON)
 * - business_settings.delivery_municipality_code (PSGC city/mun code)
 * - customers.address_components (PSGC codes/names JSON)
 * - delivery_zones.barangay_code (PSGC barangay code, unique)
 */
async function ensureAddressSchema() {
  if (!(await columnExists('business_settings', 'address_components'))) {
    await pool.execute(
      'ALTER TABLE business_settings ADD COLUMN address_components TEXT DEFAULT NULL AFTER address'
    );
    console.log('✓ Added business_settings.address_components');
  }
  if (!(await columnExists('business_settings', 'delivery_municipality_code'))) {
    await pool.execute(
      'ALTER TABLE business_settings ADD COLUMN delivery_municipality_code VARCHAR(10) DEFAULT NULL AFTER delivery_municipality'
    );
    console.log('✓ Added business_settings.delivery_municipality_code');
  }
  if (!(await columnExists('customers', 'address_components'))) {
    await pool.execute(
      'ALTER TABLE customers ADD COLUMN address_components TEXT DEFAULT NULL AFTER address'
    );
    console.log('✓ Added customers.address_components');
  }
  if (!(await columnExists('delivery_zones', 'barangay_code'))) {
    await pool.execute(
      'ALTER TABLE delivery_zones ADD COLUMN barangay_code VARCHAR(10) DEFAULT NULL AFTER name'
    );
    console.log('✓ Added delivery_zones.barangay_code');
  }
  const [zoneIdx] = await pool.execute(
    `SELECT COUNT(*) AS c FROM INFORMATION_SCHEMA.STATISTICS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'delivery_zones' AND INDEX_NAME = 'uk_delivery_zones_barangay'`
  );
  if (Number(zoneIdx[0]?.c || 0) === 0) {
    try {
      await pool.execute(
        'ALTER TABLE delivery_zones ADD UNIQUE KEY uk_delivery_zones_barangay (barangay_code)'
      );
      console.log('✓ Added delivery_zones.uk_delivery_zones_barangay');
    } catch (err) {
      console.warn('Could not add delivery_zones barangay unique index:', err.message);
    }
  }
  console.log('✓ Address schema ready');
}

/**
 * Execute a query with parameters (prevents SQL injection)
 * @param {string} sql - SQL query with ? placeholders
 * @param {Array} params - Query parameters
 * @returns {Promise<Array>} Query results
 */
async function query(sql, params = []) {
  const [rows] = await pool.execute(sql, params);
  return rows;
}

/**
 * Execute a query and return first row only
 * @param {string} sql - SQL query with ? placeholders
 * @param {Array} params - Query parameters
 * @returns {Promise<Object|null>} First row or null
 */
async function queryOne(sql, params = []) {
  const rows = await query(sql, params);
  return rows[0] || null;
}

/**
 * Execute an INSERT query and return insertId
 * @param {string} sql - INSERT SQL query
 * @param {Array} params - Query parameters
 * @returns {Promise<number>} Insert ID
 */
async function insert(sql, params = []) {
  const [result] = await pool.execute(sql, params);
  return result.insertId;
}

/**
 * Execute UPDATE/DELETE and return affected rows count
 * @param {string} sql - SQL query
 * @param {Array} params - Query parameters
 * @returns {Promise<number>} Affected rows count
 */
async function execute(sql, params = []) {
  const [result] = await pool.execute(sql, params);
  return result.affectedRows;
}

/**
 * Run a transaction
 * @param {Function} callback - Function that receives connection and returns Promise
 * @returns {Promise<any>} Transaction result
 */
async function transaction(callback) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const result = await callback(connection);
    await connection.commit();
    return result;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

/**
 * Close the connection pool
 * @returns {Promise<void>}
 */
async function close() {
  await pool.end();
}

module.exports = {
  pool,
  query,
  queryOne,
  insert,
  execute,
  transaction,
  testConnection,
  ensureXenditPaymentSchema,
  ensureDeliverySchema,
  ensureAddressSchema,
  close,
};