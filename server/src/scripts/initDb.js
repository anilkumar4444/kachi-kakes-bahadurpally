const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');
const { env } = require('../config/env');

async function initDb() {
  const schemaPath = path.resolve(__dirname, '../../../database/schema.sql');
  const seedPath = path.resolve(__dirname, '../../../database/seed.sql');

  // Support cloud MySQL database names (e.g. Railway's "railway" DB) dynamically
  const targetDb = env.db.name || 'cake_shop_nye';
  let schemaSql = fs.readFileSync(schemaPath, 'utf8');
  let seedSql = fs.readFileSync(seedPath, 'utf8');

  if (targetDb !== 'cake_shop_nye') {
    schemaSql = schemaSql.replace(/cake_shop_nye/g, targetDb);
    seedSql = seedSql.replace(/cake_shop_nye/g, targetDb);
  }

  // On managed cloud DBs (MYSQL_URL / DATABASE_URL), DB already exists — skip CREATE DATABASE
  if (env.db.url) {
    schemaSql = schemaSql.replace(/CREATE DATABASE IF NOT EXISTS[^;]+;/i, '');
    schemaSql = schemaSql.replace(/USE\s+[^;]+;/i, '');
    seedSql = seedSql.replace(/USE\s+[^;]+;/i, '');
  }

  const connection = env.db.url
    ? await mysql.createConnection({
        uri: env.db.url,
        multipleStatements: true,
        ssl: env.db.ssl ? { rejectUnauthorized: false } : undefined
      })
    : await mysql.createConnection({
        host: env.db.host,
        port: env.db.port,
        user: env.db.user,
        password: env.db.password,
        multipleStatements: true,
        allowPublicKeyRetrieval: true,
        ssl: env.db.ssl ? { rejectUnauthorized: false } : undefined
      });

  try {
    console.log('Applying database schema...');
    await connection.query(schemaSql);

    console.log('Applying seed data...');
    await connection.query(seedSql);

    if (!env.db.url) {
      await connection.query(`USE \`${targetDb}\``);
    }

    // Ensure at least one branch exists
    const [[branchCount]] = await connection.query('SELECT COUNT(*) AS cnt FROM branches');
    if (Number(branchCount.cnt) === 0) {
      const [[s]] = await connection.query(
        'SELECT shop_address, shop_city, contact_phone, whatsapp_number FROM settings WHERE id = 1 LIMIT 1'
      );
      const mainAddr = [s?.shop_address, s?.shop_city].filter(Boolean).join(', ') || 'Main Bakery Counter';
      await connection.query(
        `INSERT INTO branches (name, address, phone, whatsapp_number, is_active) VALUES (?, ?, ?, ?, 1)`,
        ['Main Branch', mainAddr, s?.contact_phone || null, s?.whatsapp_number || null]
      );
      console.log('Created default branch: Main Branch');
    }

    // Ensure default admin exists
    const [existing] = await connection.query(
      'SELECT id FROM admins WHERE email = ? LIMIT 1',
      [env.adminDefaultEmail]
    );

    if (existing.length === 0) {
      const passwordHash = await bcrypt.hash(env.adminDefaultPassword, 12);
      await connection.query(
        'INSERT INTO admins (name, email, password_hash, role) VALUES (?, ?, ?, ?)',
        ['Bakery Owner', env.adminDefaultEmail, passwordHash, 'super_admin']
      );
      console.log(`Created default admin account: ${env.adminDefaultEmail}`);
    } else {
      console.log(`Admin account already exists: ${env.adminDefaultEmail}`);
    }

    console.log('Database initialization completed successfully!');
  } finally {
    await connection.end();
  }
}

initDb().catch((err) => {
  console.error('Database initialization failed:', err.message);
  process.exit(1);
});
