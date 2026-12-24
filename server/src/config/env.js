const dotenv = require('dotenv');
const path = require('path');

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const env = {
  port: Number(process.env.PORT || 5000),
  nodeEnv: process.env.NODE_ENV || 'development',
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',

  db: {
    url: process.env.MYSQL_URL || process.env.DATABASE_URL || '',
    host: process.env.DB_HOST || process.env.MYSQLHOST || 'localhost',
    port: Number(process.env.DB_PORT || process.env.MYSQLPORT || 3306),
    user: process.env.DB_USER || process.env.MYSQLUSER || 'root',
    password: process.env.DB_PASSWORD || process.env.MYSQLPASSWORD || '',
    name: process.env.DB_NAME || process.env.MYSQLDATABASE || 'cake_shop_nye',
    ssl: String(process.env.DB_SSL || 'false').toLowerCase() === 'true'
  },

  jwtSecret: process.env.JWT_SECRET || 'dev_insecure_change_me_velvet_crumb_2026_secret',
  adminDefaultEmail: process.env.ADMIN_DEFAULT_EMAIL || 'admin@velvetcrumb.com',
  adminDefaultPassword: process.env.ADMIN_DEFAULT_PASSWORD || 'ChangeMe@2026!',

  payment: {
    // 'razorpay' (real Razorpay gateway) or 'sandbox_hmac' (local HMAC-verified test gateway)
    mode: process.env.PAYMENT_MODE || 'razorpay',
    keyId: process.env.RAZORPAY_KEY_ID || '',
    keySecret: process.env.RAZORPAY_KEY_SECRET || '',
    webhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET || ''
  },

  smtp: {
    host: process.env.SMTP_HOST || '',
    port: Number(process.env.SMTP_PORT || 587),
    secure: String(process.env.SMTP_SECURE || 'false').toLowerCase() === 'true',
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || '',
    from: process.env.SMTP_FROM || '"Velvet Crumb Patisserie" <orders@velvetcrumb.com>'
  }
};

function isRazorpayConfigured() {
  return Boolean(
    env.payment.keyId &&
    env.payment.keySecret &&
    !env.payment.keyId.includes('your_key_id') &&
    !env.payment.keySecret.includes('your_razorpay_key_secret')
  );
}

function isSmtpConfigured() {
  return Boolean(
    env.smtp.host &&
    env.smtp.user &&
    env.smtp.pass &&
    !env.smtp.user.includes('your_smtp_email')
  );
}

module.exports = { env, isRazorpayConfigured, isSmtpConfigured };
