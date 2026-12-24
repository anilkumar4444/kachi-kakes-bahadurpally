const mysql = require('mysql2/promise');
const { env } = require('./env');

const poolConfig = env.db.url
  ? {
      uri: env.db.url,
      waitForConnections: true,
      connectionLimit: 12,
      queueLimit: 0,
      timezone: '+00:00',
      decimalNumbers: true,
      ssl: env.db.ssl ? { rejectUnauthorized: false } : undefined
    }
  : {
      host: env.db.host,
      port: env.db.port,
      user: env.db.user,
      password: env.db.password,
      database: env.db.name,
      waitForConnections: true,
      connectionLimit: 12,
      queueLimit: 0,
      timezone: '+00:00',
      decimalNumbers: true,
      allowPublicKeyRetrieval: true,
      ssl: env.db.ssl ? { rejectUnauthorized: false } : undefined
    };

const pool = mysql.createPool(poolConfig);

async function testConnection() {
  const conn = await pool.getConnection();
  try {
    await conn.ping();
    return true;
  } finally {
    conn.release();
  }
}

module.exports = { pool, testConnection };
