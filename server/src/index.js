const express = require('express');
const path = require('path');
const fs = require('fs');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const { env } = require('./config/env');
const { testConnection } = require('./config/db');
const { uploadDir } = require('./middleware/upload');
const publicRoutes = require('./routes/publicRoutes');
const adminRoutes = require('./routes/adminRoutes');

const app = express();

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    contentSecurityPolicy: false
  })
);

app.use(
  cors({
    origin: [
      env.clientUrl,
      'https://kachikakes.com',
      'https://www.kachikakes.com',
      'http://localhost:5173',
      'http://127.0.0.1:5173'
    ],
    credentials: true
  })
);

app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true }));

// Static uploaded images (product images & logo)
app.use('/uploads', express.static(uploadDir));

// Rate limiting on auth and order creation
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  message: { error: 'Too many login attempts. Please try again later.' }
});
const orderLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 40,
  message: { error: 'Too many checkout requests. Please wait a moment and try again.' }
});

app.use('/api/admin/login', authLimiter);
app.use('/api/orders', (req, res, next) => (req.method === 'POST' ? orderLimiter(req, res, next) : next()));

// Health check
app.get('/api/health', async (_req, res) => {
  try {
    await testConnection();
    res.json({ status: 'ok', database: 'connected', targetDate: '2026-12-31' });
  } catch (err) {
    res.status(500).json({ status: 'error', database: 'disconnected', message: err.message });
  }
});

// Routes
app.use('/api', publicRoutes);
app.use('/api/admin', adminRoutes);

// 404 handler for unknown API routes
app.use('/api/*', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

// Serve built React frontend in production (single-server deployment)
const clientDist = path.resolve(__dirname, '../../client/dist');
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(clientDist, 'index.html'));
  });
}

// Centralized error handler
app.use((err, _req, res, _next) => {
  const status = err.status || (err.code === 'ER_DUP_ENTRY' ? 409 : 500);
  const message =
    err.code === 'ER_DUP_ENTRY'
      ? 'A record with this unique value already exists.'
      : err.message || 'Internal server error.';
  if (status >= 500) {
    console.error('[Server Error]', err);
  }
  res.status(status).json({ error: message });
});

app.listen(env.port, async () => {
  console.log(`Velvet Crumb API listening on http://localhost:${env.port}`);
  try {
    await testConnection();
    console.log(`Connected to MySQL database "${env.db.name}" at ${env.db.host}:${env.db.port}`);
  } catch (err) {
    console.warn(`Warning: MySQL not connected yet (${err.message}). Configure server/.env and run "npm run db:init".`);
  }
});
