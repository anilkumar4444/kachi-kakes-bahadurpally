const { pool } = require('../config/db');

async function migrateBranches() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS branches (
      id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(150) NOT NULL,
      address VARCHAR(300) NULL,
      phone VARCHAR(30) NULL,
      whatsapp_number VARCHAR(30) NULL,
      upi_id VARCHAR(120) NULL,
      payment_qr_url VARCHAR(500) NULL,
      is_active TINYINT(1) NOT NULL DEFAULT 1,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB
  `);

  const [cols] = await pool.query('SHOW COLUMNS FROM orders');
  const names = new Set(cols.map((c) => c.Field));
  if (!names.has('branch_id')) {
    await pool.query('ALTER TABLE orders ADD COLUMN branch_id INT UNSIGNED NULL, ADD INDEX idx_orders_branch (branch_id)');
    console.log('Added branch_id to orders');
  }
  if (!names.has('branch_name')) {
    await pool.query('ALTER TABLE orders ADD COLUMN branch_name VARCHAR(150) NULL');
    console.log('Added branch_name to orders');
  }

  const [[cnt]] = await pool.query('SELECT COUNT(*) AS cnt FROM branches');
  if (Number(cnt.cnt) === 0) {
    const [[s]] = await pool.query(
      'SELECT shop_address, shop_city, contact_phone, whatsapp_number, upi_id, payment_qr_url FROM settings WHERE id = 1'
    );
    const mainAddr = [s?.shop_address, s?.shop_city].filter(Boolean).join(', ') || 'Main Bakery Counter';
    await pool.query(
      `INSERT INTO branches (name, address, phone, whatsapp_number, upi_id, payment_qr_url, is_active)
       VALUES (?, ?, ?, ?, ?, ?, 1), (?, ?, ?, ?, ?, ?, 1)`,
      [
        'Main Branch', mainAddr, s?.contact_phone || null, s?.whatsapp_number || null, s?.upi_id || null, s?.payment_qr_url || null,
        'Branch 2', 'Update address in Admin → Branches', s?.contact_phone || null, s?.whatsapp_number || null, s?.upi_id || null, s?.payment_qr_url || null
      ]
    );
    console.log('Seeded 2 starter branches');
  }

  console.log('Multi-branch migration completed!');
}

migrateBranches()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
