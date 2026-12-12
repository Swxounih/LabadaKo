/**
 * Database Initialization Script
 * Creates database and runs schema
 */
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');

async function initDatabase() {
  // Create connection without database to create it
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT || '3306', 10),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    allowPublicKeyRetrieval: true, // MySQL 8 caching_sha2 cold-cache login (see src/config/database.js)
  });

  const dbName = process.env.DB_NAME || 'labadako';

  try {
    // Create database
    await connection.query(`CREATE DATABASE IF NOT EXISTS \`${dbName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
    console.log(`✓ Database '${dbName}' created or already exists`);

    // Switch to database
    await connection.query(`USE \`${dbName}\``);

    // Read and execute schema (v2 = 13 tables)
    const schemaPath = path.join(__dirname, '..', '..', 'database', 'schema_v2.sql');
    const schema = fs.readFileSync(schemaPath, 'utf8');

    // Split by semicolon and execute each statement
    const statements = schema.split(';').filter(s => s.trim());

    for (const statement of statements) {
      if (statement.trim()) {
        await connection.query(statement);
      }
    }

    console.log('✓ Schema applied successfully');
    console.log('\nDatabase initialized! You can now run: npm run db:seed');

  } catch (error) {
    console.error('✗ Database initialization failed:', error.message);
    process.exit(1);
  } finally {
    await connection.end();
  }
}

// Run if executed directly
if (require.main === module) {
  initDatabase();
}

module.exports = { initDatabase };