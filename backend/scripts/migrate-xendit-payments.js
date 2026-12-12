/**
 * Migration Script: Xendit payment attempts
 * Adds payments.channel and creates payment_attempts on an existing v2
 * database (idempotent). Fresh installs get both from schema_v2.sql.
 *
 * Run:  node backend/scripts/migrate-xendit-payments.js   (from repo root)
 *   or: npm run db:migrate:xendit                          (from backend/)
 */
require('dotenv').config();
const mysql = require('mysql2/promise');

const DB_CONFIG = {
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT || '3306', 10),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'labadako',
  dateStrings: false,
  allowPublicKeyRetrieval: true, // MySQL 8 caching_sha2 cold-cache login (see src/config/database.js)
};

const CREATE_ATTEMPTS_SQL = `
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

async function columnExists(conn, table, column) {
  const [rows] = await conn.execute(
    `SELECT COUNT(*) AS c FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    [table, column]
  );
  return rows[0].c > 0;
}

async function migrate() {
  const conn = await mysql.createConnection(DB_CONFIG);
  console.log('Connected to database. Checking Xendit payment schema...');
  try {
    const [tables] = await conn.execute("SHOW TABLES LIKE 'payments'");
    if (tables.length === 0) {
      throw new Error('payments table not found. Run schema_v2.sql first (npm run db:init).');
    }

    if (!(await columnExists(conn, 'payments', 'channel'))) {
      await conn.execute(
        "ALTER TABLE payments ADD COLUMN channel VARCHAR(20) DEFAULT NULL AFTER method"
      );
      console.log('Added payments.channel');
    } else {
      console.log('payments.channel already exists — skipping');
    }

    await conn.execute(CREATE_ATTEMPTS_SQL);
    console.log('payment_attempts table ready (created if missing)');

    console.log('Xendit payments migration complete.');
  } finally {
    await conn.end();
  }
}

migrate().catch((err) => {
  console.error('Migration failed:', err.message);
  process.exit(1);
});
