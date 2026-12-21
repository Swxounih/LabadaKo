/**
 * Migration Script: Pickup & Delivery
 * Idempotently adds the pickup & delivery schema to an existing v2 database:
 *  - users.phone
 *  - orders fulfillment / nullable weight / delivery fee / weighing columns
 *  - business_settings delivery configuration columns
 *  - delivery_zones, deliveries, delivery_events tables
 * Fresh installs get all of this from schema_v2.sql.
 *
 * Run:  node backend/scripts/migrate-delivery.js   (from repo root)
 *   or: npm run db:migrate:delivery                (from backend/)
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

// Keep in sync with src/config/database.js + database/schema_v2.sql.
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

async function columnExists(conn, table, column) {
  const [rows] = await conn.execute(
    `SELECT COUNT(*) AS c FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    [table, column]
  );
  return Number(rows[0].c) > 0;
}

async function addColumnIfMissing(conn, table, column, ddl) {
  if (await columnExists(conn, table, column)) {
    console.log(`${table}.${column} already exists — skipping`);
    return;
  }
  await conn.execute(ddl);
  console.log(`Added ${table}.${column}`);
}

async function migrate() {
  const conn = await mysql.createConnection(DB_CONFIG);
  console.log('Connected to database. Checking pickup & delivery schema...');
  try {
    for (const table of ['users', 'orders', 'business_settings', 'customers']) {
      const [rows] = await conn.execute(`SHOW TABLES LIKE '${table}'`);
      if (rows.length === 0) {
        throw new Error(`${table} table not found. Run schema_v2.sql first (npm run db:init).`);
      }
    }

    await addColumnIfMissing(
      conn,
      'users',
      'phone',
      'ALTER TABLE users ADD COLUMN phone VARCHAR(20) DEFAULT NULL AFTER surname'
    );

    await addColumnIfMissing(
      conn,
      'orders',
      'fulfillment_type',
      "ALTER TABLE orders ADD COLUMN fulfillment_type ENUM('dropoff','pickup','delivery','pickup_and_delivery') NOT NULL DEFAULT 'dropoff' AFTER user_id"
    );
    if (await columnExists(conn, 'orders', 'weight_kg')) {
      await conn.execute('ALTER TABLE orders MODIFY COLUMN weight_kg DECIMAL(6,2) DEFAULT NULL');
      console.log('orders.weight_kg nullable (if not already)');
    }
    await addColumnIfMissing(
      conn,
      'orders',
      'delivery_fee',
      'ALTER TABLE orders ADD COLUMN delivery_fee DECIMAL(10,2) NOT NULL DEFAULT 0 AFTER rush_fee'
    );
    await addColumnIfMissing(
      conn,
      'orders',
      'weighed_at',
      'ALTER TABLE orders ADD COLUMN weighed_at DATETIME DEFAULT NULL AFTER notes'
    );
    await addColumnIfMissing(
      conn,
      'orders',
      'weighed_by',
      'ALTER TABLE orders ADD COLUMN weighed_by INT UNSIGNED DEFAULT NULL AFTER weighed_at'
    );
    await conn.execute(
      'ALTER TABLE orders MODIFY COLUMN base_price DECIMAL(10,2) NOT NULL DEFAULT 0, MODIFY COLUMN total DECIMAL(10,2) NOT NULL DEFAULT 0'
    );
    const [fulfillIdx] = await conn.execute(
      `SELECT COUNT(*) AS c FROM INFORMATION_SCHEMA.STATISTICS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'orders' AND INDEX_NAME = 'idx_fulfillment_type'`
    );
    if (Number(fulfillIdx[0].c) === 0) {
      await conn.execute('ALTER TABLE orders ADD KEY idx_fulfillment_type (fulfillment_type)');
    }
    const [weighedFk] = await conn.execute(
      `SELECT COUNT(*) AS c FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'orders' AND CONSTRAINT_NAME = 'fk_order_weighed_by'`
    );
    if (Number(weighedFk[0].c) === 0) {
      await conn.execute(
        'ALTER TABLE orders ADD CONSTRAINT fk_order_weighed_by FOREIGN KEY (weighed_by) REFERENCES users (id) ON DELETE SET NULL'
      );
    }

    await addColumnIfMissing(
      conn,
      'business_settings',
      'delivery_enabled',
      'ALTER TABLE business_settings ADD COLUMN delivery_enabled TINYINT(1) NOT NULL DEFAULT 1 AFTER receipt_footer'
    );
    await addColumnIfMissing(
      conn,
      'business_settings',
      'delivery_municipality',
      "ALTER TABLE business_settings ADD COLUMN delivery_municipality VARCHAR(100) DEFAULT 'Your Municipality' AFTER delivery_enabled"
    );
    await addColumnIfMissing(
      conn,
      'business_settings',
      'delivery_slots',
      'ALTER TABLE business_settings ADD COLUMN delivery_slots TEXT DEFAULT NULL AFTER delivery_municipality'
    );
    await addColumnIfMissing(
      conn,
      'business_settings',
      'delivery_instructions',
      'ALTER TABLE business_settings ADD COLUMN delivery_instructions TEXT DEFAULT NULL AFTER delivery_slots'
    );
    // PSGC address directory columns
    await addColumnIfMissing(
      conn,
      'business_settings',
      'address_components',
      'ALTER TABLE business_settings ADD COLUMN address_components TEXT DEFAULT NULL AFTER address'
    );
    await addColumnIfMissing(
      conn,
      'business_settings',
      'delivery_municipality_code',
      'ALTER TABLE business_settings ADD COLUMN delivery_municipality_code VARCHAR(10) DEFAULT NULL AFTER delivery_municipality'
    );
    await addColumnIfMissing(
      conn,
      'customers',
      'address_components',
      'ALTER TABLE customers ADD COLUMN address_components TEXT DEFAULT NULL AFTER address'
    );

    const [settingsRows] = await conn.execute(
      `SELECT delivery_slots, delivery_municipality, delivery_instructions FROM business_settings WHERE id = 1`
    );
    if (settingsRows.length && !settingsRows[0].delivery_slots) {
      await conn.execute(
        `UPDATE business_settings SET delivery_slots = ? WHERE id = 1`,
        [JSON.stringify(['8:00 AM - 12:00 PM', '1:00 PM - 5:00 PM', '6:00 PM - 8:00 PM'])]
      );
    }

    await conn.execute(CREATE_DELIVERY_ZONES_SQL);
    console.log('delivery_zones table ready');
    await addColumnIfMissing(
      conn,
      'delivery_zones',
      'barangay_code',
      'ALTER TABLE delivery_zones ADD COLUMN barangay_code VARCHAR(10) DEFAULT NULL AFTER name'
    );
    const [zoneBarangayIdx] = await conn.execute(
      `SELECT COUNT(*) AS c FROM INFORMATION_SCHEMA.STATISTICS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'delivery_zones' AND INDEX_NAME = 'uk_delivery_zones_barangay'`
    );
    if (Number(zoneBarangayIdx[0].c) === 0) {
      await conn.execute(
        'ALTER TABLE delivery_zones ADD UNIQUE KEY uk_delivery_zones_barangay (barangay_code)'
      );
      console.log('Added delivery_zones.uk_delivery_zones_barangay');
    }
    await conn.execute(CREATE_DELIVERIES_SQL);
    console.log('deliveries table ready');
    await conn.execute(CREATE_DELIVERY_EVENTS_SQL);
    console.log('delivery_events table ready');

    const [zoneCount] = await conn.execute('SELECT COUNT(*) AS c FROM delivery_zones');
    if (Number(zoneCount[0].c) === 0) {
      await conn.execute(
        `INSERT INTO delivery_zones (name, fee, eta_text, active, sort_order)
         VALUES ('Zone 1', 50.00, '2-3 days', 1, 1)`
      );
      console.log('Placeholder delivery zone added (edit in Settings → Delivery)');
    }

    console.log('Pickup & delivery migration complete.');
  } finally {
    await conn.end();
  }
}

migrate().catch((err) => {
  console.error('Migration failed:', err.message);
  process.exit(1);
});
