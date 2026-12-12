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
  close,
};