const jwt = require('jsonwebtoken');
const { env } = require('../config/env');
const { Admin } = require('../models');

async function requireAdmin(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;

    if (!token) {
      return res.status(401).json({ error: 'Authentication required. Please sign in.' });
    }

    const decoded = jwt.verify(token, env.jwtSecret);
    const admin = await Admin.findOne(
      { id: Number(decoded.sub), is_active: true },
      { _id: 0, id: 1, name: 1, email: 1, role: 1, is_active: 1 }
    ).lean();

    if (!admin) {
      return res.status(401).json({ error: 'Invalid or disabled admin account.' });
    }

    req.admin = admin;
    return next();
  } catch (err) {
    return res.status(401).json({ error: 'Session expired or invalid token.' });
  }
}

module.exports = { requireAdmin };
