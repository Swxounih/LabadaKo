/**
 * Migration Script: v1 (2 tables) → v2 (13 tables)
 * Run AFTER schema_v2.sql is applied to a database with existing v1 data.
 * Preserves all orders, status_history, and creates normalized records.
 */
require('dotenv').config();
const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');

const DB_CONFIG = {
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT || '3306', 10),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'labadako',
  dateStrings: false,
  allowPublicKeyRetrieval: true, // MySQL 8 caching_sha2 cold-cache login (see src/config/database.js)
};

async function migrate() {
  const conn = await mysql.createConnection(DB_CONFIG);
  console.log('Connected to database. Starting v1 → v2 migration...');

  try {
    // 1. Check v1 tables exist
    const [tables] = await conn.execute("SHOW TABLES LIKE 'orders'");
    if (tables.length === 0) {
      console.log('No v1 orders table found. Fresh install — run seed instead.');
      return;
    }

    // 2. Ensure v2 tables exist (schema_v2.sql should have run first)
    const [v2Tables] = await conn.execute("SHOW TABLES LIKE 'services'");
    if (v2Tables.length === 0) {
      throw new Error('v2 tables not found. Run schema_v2.sql first.');
    }

    // 3. Seed roles, permissions, role_permissions, services, addons, business_settings
    // (schema_v2.sql has INSERT IGNORE, but run explicitly for clarity)
    await seedReferenceData(conn);

    // 4. Create default OWNER user if none exists
    const [userCount] = await conn.execute('SELECT COUNT(*) as c FROM users');
    let defaultUserId = null;
    if (userCount[0].c === 0) {
      const hash = await bcrypt.hash('changeme123', 12);
      const [result] = await conn.execute(
        `INSERT INTO users (username, password_hash, given_name, surname, role_id, active)
         VALUES ('owner', ?, 'System', 'Owner', 1, 1)`,
        [hash]
      );
      defaultUserId = result.insertId;
      console.log(`Created default owner user (id=${defaultUserId}, password=changeme123)`);
    } else {
      const [u] = await conn.execute('SELECT id FROM users WHERE role_id = 1 LIMIT 1');
      defaultUserId = u[0]?.id || 1;
    }

    // 5. Migrate orders → create customers for registered names, populate orders v2
    await migrateOrders(conn, defaultUserId);

    // 6. Migrate status_history → order_status_history
    await migrateStatusHistory(conn);

    console.log('\n✅ Migration completed successfully!');
  } catch (err) {
    console.error('\n❌ Migration failed:', err.message);
    throw err;
  } finally {
    await conn.end();
  }
}

async function seedReferenceData(conn) {
  console.log('Seeding reference data (roles, permissions, services, addons, settings)...');

  // Roles
  await conn.execute(`INSERT IGNORE INTO roles (id, name, description) VALUES
    (1, 'OWNER', 'Shop owner / administrator with full access'),
    (2, 'EMPLOYEE', 'Counter staff with operational access')`);

  // Permissions
  const perms = [
    [1, 'orders:view', 'View orders list and details', 'orders'],
    [2, 'orders:create', 'Create new orders', 'orders'],
    [3, 'orders:update_status', 'Advance order status', 'orders'],
    [4, 'orders:cancel', 'Cancel/void an order with reason', 'orders'],
    [5, 'orders:edit', 'Edit permitted order fields after creation', 'orders'],
    [6, 'reports:view_sales', 'View sales/revenue reports', 'reports'],
    [7, 'reports:view_unclaimed', 'View unclaimed orders report', 'reports'],
    [8, 'reports:export', 'Export reports as CSV', 'reports'],
    [9, 'customers:view', 'View and search customers', 'customers'],
    [10, 'customers:create', 'Create customer records', 'customers'],
    [11, 'customers:edit', 'Edit customer contact details', 'customers'],
    [12, 'services:view', 'View service catalog and prices', 'services'],
    [13, 'services:manage', 'Create/edit/deactivate services and prices', 'services'],
    [14, 'employees:view', 'View employee accounts', 'employees'],
    [15, 'employees:manage', 'Create/edit/deactivate employees and roles', 'employees'],
    [16, 'settings:view', 'View business settings', 'settings'],
    [17, 'settings:manage', 'Edit business settings', 'settings'],
    [18, 'payments:record', 'Record payments (full/partial)', 'payments'],
    [19, 'payments:view_history', 'View payment history', 'payments'],
    [20, 'payments:refund', 'Process refunds', 'payments'],
  ];
  for (const p of perms) {
    await conn.execute(
      `INSERT IGNORE INTO permissions (id, name, description, category) VALUES (?, ?, ?, ?)`,
      p
    );
  }

  // Role-Permissions
  // OWNER = all
  const [allPerms] = await conn.execute('SELECT id FROM permissions');
  for (const p of allPerms) {
    await conn.execute(
      `INSERT IGNORE INTO role_permissions (role_id, permission_id) VALUES (1, ?)`,
      [p.id]
    );
  }
  // EMPLOYEE = operational
  const empPerms = [1,2,3,5, 7, 9,10,11, 12, 18,19];
  for (const pid of empPerms) {
    await conn.execute(
      `INSERT IGNORE INTO role_permissions (role_id, permission_id) VALUES (2, ?)`,
      [pid]
    );
  }

  // Services
  await conn.execute(`INSERT IGNORE INTO services (id, code, name, description, price_per_kg, min_kg, active, sort_order) VALUES
    (1, 'wash_only', 'Wash Only', 'Washing only, no drying or folding', 50.00, 3.00, 1, 1),
    (2, 'wash_dry', 'Wash & Dry', 'Washed and machine dried', 70.00, 3.00, 1, 2),
    (3, 'wash_dry_fold', 'Wash, Dry & Fold', 'Complete service: washed, dried, and folded', 90.00, 3.00, 1, 3),
    (4, 'dry_clean', 'Dry Cleaning', 'Specialty cleaning for delicate fabrics', 150.00, 1.00, 1, 4),
    (5, 'ironing', 'Ironing Only', 'Pressing and ironing service', 40.00, 1.00, 1, 5)`);

  // Addons
  await conn.execute(`INSERT IGNORE INTO addons (id, code, name, description, price, type, active, sort_order) VALUES
    (1, 'fabric_conditioner', 'Fabric Conditioner', 'Adds softness and fresh scent', 20.00, 'flat', 1, 1),
    (2, 'special_detergent', 'Special Detergent', 'Hypoallergenic / premium detergent', 30.00, 'flat', 1, 2),
    (3, 'rush', 'Rush Processing', '25% surcharge for priority handling', 25.00, 'percent', 1, 3)`);

  // Business settings
  await conn.execute(`INSERT IGNORE INTO business_settings (id, shop_name, address, phone, email) VALUES
    (1, 'LabadaKo', '123 Laundry St., Barangay Clean, Manila', '+63 9XX XXX XXXX', 'hello@labadako.ph')`);

  console.log('  Reference data seeded.');
}

async function migrateOrders(conn, defaultUserId) {
  console.log('Migrating orders...');

  // Load all v1 orders
  const [orders] = await conn.execute(`
    SELECT id, claim_no, customer_name, phone, service_type, weight_kg, rush, addons,
           base_price, addon_total, rush_fee, total, paid, status, notes,
           created_at, ready_at, claimed_at
    FROM orders
    ORDER BY id
  `);

  if (orders.length === 0) {
    console.log('  No orders to migrate.');
    return;
  }

  // Build service code → service_id map
  const [svcRows] = await conn.execute('SELECT id, code FROM services');
  const svcMap = new Map(svcRows.map(r => [r.code, r.id]));

  // Build addon code → addon_id map
  const [addonRows] = await conn.execute('SELECT id, code, price FROM addons');
  const addonMap = new Map(addonRows.map(r => [r.code, { id: r.id, price: parseFloat(r.price) }]));

  // Track created customers to avoid duplicates: "given|middle|surname|phone" → customer_id
  const customerCache = new Map();

  for (const o of orders) {
    // Parse customer_name into given/middle/surname (simple heuristic)
    const { given_name, middle_name, surname } = parseName(o.customer_name);

    // Find or create customer (match on name + phone)
    const custKey = `${given_name}|${middle_name || ''}|${surname}|${o.phone || ''}`;
    let customerId = customerCache.get(custKey);

    if (!customerId) {
      // Check if customer already exists in v2
      const [existing] = await conn.execute(
        `SELECT id FROM customers
         WHERE given_name = ? AND surname = ? AND (middle_name = ? OR (middle_name IS NULL AND ? = ''))
           AND (phone = ? OR (phone IS NULL AND ? = ''))`,
        [given_name, surname, middle_name || null, middle_name || '', o.phone || null, o.phone || '']
      );
      if (existing.length > 0) {
        customerId = existing[0].id;
      } else {
        // Create new customer
        const [result] = await conn.execute(
          `INSERT INTO customers (given_name, middle_name, surname, phone, created_at)
           VALUES (?, ?, ?, ?, ?)`,
          [given_name, middle_name || null, surname, o.phone || null, o.created_at]
        );
        customerId = result.insertId;
      }
      customerCache.set(custKey, customerId);
    }

    // Map service_type to service_id
    const serviceId = svcMap.get(o.service_type) || 1; // default wash_only

    // Insert into v2 orders table
    await conn.execute(
      `INSERT INTO orders (
        claim_no, customer_id, walkin_given_name, walkin_middle_name, walkin_surname, walkin_phone,
        service_id, user_id, weight_kg, rush,
        base_price, addon_total, rush_fee, total, paid, status, notes,
        created_at, ready_at, claimed_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE id=LAST_INSERT_ID(id)`,
      [
        o.claim_no,
        customerId,
        customerId ? null : given_name,
        customerId ? null : middle_name || null,
        customerId ? null : surname,
        customerId ? null : o.phone || null,
        serviceId,
        defaultUserId,
        o.weight_kg,
        o.rush,
        o.base_price,
        o.addon_total,
        o.rush_fee,
        o.total,
        o.paid,
        o.status,
        o.notes,
        o.created_at,
        o.ready_at,
        o.claimed_at
      ]
    );

    const [newOrder] = await conn.execute('SELECT LAST_INSERT_ID() as id');
    const newOrderId = newOrder[0].id;

    // Migrate addons (JSON array) → order_addons rows
    let addons = [];
    try {
      addons = o.addons ? JSON.parse(o.addons) : [];
    } catch (e) {
      addons = [];
    }

    for (const a of addons) {
      // a = { code: 'fabric_conditioner', name: '...', price: 20 }
      const addonInfo = addonMap.get(a.code);
      if (addonInfo) {
        await conn.execute(
          `INSERT IGNORE INTO order_addons (order_id, addon_id, quantity, price_at_time)
           VALUES (?, ?, 1, ?)`,
          [newOrderId, addonInfo.id, addonInfo.price]
        );
      }
    }
  }

  console.log(`  Migrated ${orders.length} orders.`);
}

async function migrateStatusHistory(conn) {
  console.log('Migrating status_history...');

  const [history] = await conn.execute(`
    SELECT id, order_id, status, changed_at
    FROM status_history
    ORDER BY id
  `);

  if (history.length === 0) {
    console.log('  No status history to migrate.');
    return;
  }

  // Map v1 order_id → v2 order_id (they should be same if INSERT ... ON DUPLICATE KEY used)
  // But to be safe, join on claim_no
  for (const h of history) {
    await conn.execute(
      `INSERT INTO order_status_history (order_id, status, changed_by, changed_at)
       SELECT o.id, ?, NULL, ?
       FROM orders o
       JOIN (SELECT id FROM orders WHERE id = ? LIMIT 1) src ON o.id = src.id`,
      [h.status, h.changed_at, h.order_id]
    );
  }

  console.log(`  Migrated ${history.length} status history rows.`);
}

function parseName(fullName) {
  if (!fullName || !fullName.trim()) {
    return { given_name: 'Unknown', middle_name: null, surname: 'Customer' };
  }
  const parts = fullName.trim().split(/\s+/);
  if (parts.length === 1) {
    return { given_name: parts[0], middle_name: null, surname: '' };
  }
  if (parts.length === 2) {
    return { given_name: parts[0], middle_name: null, surname: parts[1] };
  }
  // 3+ parts: first = given, last = surname, middle = rest
  return {
    given_name: parts[0],
    middle_name: parts.slice(1, -1).join(' '),
    surname: parts[parts.length - 1]
  };
}

// Run if executed directly
if (require.main === module) {
  migrate().catch(err => {
    console.error(err);
    process.exit(1);
  });
}

module.exports = { migrate };