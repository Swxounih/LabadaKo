/**
 * Database Seed Script
 * Populates sample data
 */
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');

async function seedDatabase() {
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT || '3306', 10),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'labadako',
  });

  try {
    // Read and execute seeds
    const seedsPath = path.join(__dirname, '..', '..', 'database', 'seeds.sql');
    const seeds = fs.readFileSync(seedsPath, 'utf8');

    // Split by semicolon and execute each statement
    const statements = seeds.split(';').filter(s => s.trim());

    for (const statement of statements) {
      if (statement.trim()) {
        await connection.query(statement);
      }
    }

    console.log('✓ Seed data inserted successfully');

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