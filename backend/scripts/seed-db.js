/**
 * Database Seed Script v2
 * Populates sample data for 13-table schema
 * Uses bcrypt for password hashing
 */
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');

async function seedDatabase() {
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT || '3306', 10),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'labadako',
    allowPublicKeyRetrieval: true, // MySQL 8 caching_sha2 cold-cache login (see src/config/database.js)
  });

  try {
    // 1. Create default users with bcrypt password hashes FIRST
    // (referenced by orders in seed data)
    const defaultPassword = 'changeme123';
    const hash = await bcrypt.hash(defaultPassword, 12);

    // Owner user (id=1)
    await connection.query(
      `INSERT IGNORE INTO users (id, username, password_hash, given_name, surname, role_id, active)
       VALUES (1, 'owner', ?, 'System', 'Owner', 1, 1)`,
      [hash]
    );

    // Employee user (id=2)
    await connection.query(
      `INSERT IGNORE INTO users (id, username, password_hash, given_name, surname, role_id, active)
       VALUES (2, 'staff', ?, 'Staff', 'Member', 2, 1)`,
      [hash]
    );

    // 2. Read and execute seeds_v2.sql (reference data + sample customers/orders/payments)
    const seedsPath = path.join(__dirname, '..', '..', 'database', 'seeds_v2.sql');
    const seeds = fs.readFileSync(seedsPath, 'utf8');

    // Parse SQL statements properly - accumulate lines until semicolon (ignoring trailing comments)
    const statements = [];
    let currentStatement = '';
    for (const line of seeds.split('\n')) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('--')) {
        continue;
      }
      currentStatement += line + '\n';
      // Check if line has a semicolon before any trailing comment
      const beforeComment = trimmed.split('--')[0].trim();
      if (beforeComment.endsWith(';')) {
        statements.push(currentStatement.trim());
        currentStatement = '';
      }
    }
    // Handle any remaining statement
    if (currentStatement.trim()) {
      statements.push(currentStatement.trim());
    }

    for (const statement of statements) {
      if (statement.trim()) {
        await connection.query(statement);
      }
    }

    console.log('✓ Seed data inserted successfully');
    console.log('  Default users created:');
    console.log('    owner / changeme123 (OWNER role)');
    console.log('    staff / changeme123 (EMPLOYEE role)');

  } catch (error) {
    console.error('✗ Seeding failed:', error.message);
    process.exit(1);
  } finally {
    await connection.end();
  }
}

// Run if executed directly
if (require.main === module) {
  seedDatabase();
}

module.exports = { seedDatabase };