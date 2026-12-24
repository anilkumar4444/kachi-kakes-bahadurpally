const dotenv = require('dotenv');
const path = require('path');

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const env = {
  port: Number(process.env.PORT || 5000),
  nodeEnv: process.env.NODE_ENV || 'development',
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',

  mongo: {
    uri: process.env.MONGODB_URI || process.env.MONGO_URL || 'mongodb://127.0.0.1:27017/cake_shop_nye'
  },

  jwtSecret: process.env.JWT_SECRET || 'dev_insecure_change_me_velvet_crumb_2026_secret',
  adminDefaultEmail: process.env.ADMIN_DEFAULT_EMAIL || 'admin@kachikakes.com',
  adminDefaultPassword: process.env.ADMIN_DEFAULT_PASSWORD || 'ChangeMe@2026!'
};

module.exports = { env };
