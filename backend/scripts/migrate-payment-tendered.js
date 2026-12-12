/**
 * Migration Script: payments tendered/change columns
 * Adds payments.tendered_amount and payments.change_due to an existing
 * v2 database (idempotent). Fresh installs get them from schema_v2.sql.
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
  console.log('Connected to database. Checking payments columns...');

  try {
    const [tables] = await conn.execute("SHOW TABLES LIKE 'payments'");
    if (tables.length === 0) {
      throw new Error('payments table not found. Run schema_v2.sql first.');
    }

    if (!(await columnExists(conn, 'payments', 'tendered_amount'))) {
      await conn.execute(
        'ALTER TABLE payments ADD COLUMN tendered_amount DECIMAL(10,2) DEFAULT NULL AFTER amount'
      );
      console.log('Added payments.tendered_amount');
    } else {
      console.log('payments.tendered_amount already exists — skipping');
    }

    if (!(await columnExists(conn, 'payments', 'change_due'))) {
      await conn.execute(
        'ALTER TABLE payments ADD COLUMN change_due DECIMAL(10,2) DEFAULT NULL AFTER tendered_amount'
      );
      console.log('Added payments.change_due');
    } else {
      console.log('payments.change_due already exists — skipping');
    }

    console.log('Payment tendered/change migration complete.');
  } finally {
    await conn.end();
  }
}

migrate().catch((err) => {
  console.error('Migration failed:', err.message);
  process.exit(1);
});
