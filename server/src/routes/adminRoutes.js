const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { z } = require('zod');
const { pool } = require('../config/db');
const { env } = require('../config/env');
const { requireAdmin } = require('../middleware/auth');
const { uploadImage } = require('../middleware/upload');
const {
  sendOrderConfirmationEmail,
  sendOrderStatusUpdateEmail,
  sendPaymentFailedEmail
} = require('../services/emailService');

const router = express.Router();

function slugify(str) {
  return String(str || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function parseJsonSafe(val, fallback = []) {
  if (Array.isArray(val)) return val;
  if (!val) return fallback;
  try {
    return JSON.parse(val);
  } catch {
    return fallback;
  }
}

// ---------- Auth ----------
router.post('/login', async (req, res, next) => {
  try {
    const schema = z.object({
      email: z.string().email(),
      password: z.string().min(1)
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Please provide a valid email and password.' });
    }

    const [[admin]] = await pool.query(
      'SELECT * FROM admins WHERE email = ? LIMIT 1',
      [parsed.data.email.trim().toLowerCase()]
    );

    if (!admin || !admin.is_active) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const match = await bcrypt.compare(parsed.data.password, admin.password_hash);
    if (!match) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    await pool.query('UPDATE admins SET last_login_at = NOW() WHERE id = ?', [admin.id]);

    const token = jwt.sign(
      { sub: admin.id, email: admin.email, role: admin.role },
      env.jwtSecret,
      { expiresIn: '24h' }
    );

    res.json({
      token,
      admin: {
        id: admin.id,
        name: admin.name,
        email: admin.email,
        role: admin.role
      }
    });
  } catch (err) {
    next(err);
  }
});

// Protect all routes below
router.use(requireAdmin);

router.get('/me', (req, res) => {
  res.json({ admin: req.admin });
});

// ---------- Image Upload ----------
router.post('/upload', uploadImage.single('image'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'Please attach an image file.' });
  }
  res.json({ url: `/uploads/${req.file.filename}` });
});

// ---------- Dashboard Overview ----------
router.get('/overview', async (_req, res, next) => {
  try {
    const [[counts]] = await pool.query(`
      SELECT
        COUNT(*) AS total_orders,
        COALESCE(SUM(CASE WHEN payment_status = 'Payment Successful' THEN total_amount ELSE 0 END), 0) AS total_revenue,
        SUM(CASE WHEN order_status = 'Pending' THEN 1 ELSE 0 END) AS pending_orders,
        SUM(CASE WHEN order_status = 'Confirmed' THEN 1 ELSE 0 END) AS confirmed_orders,
        SUM(CASE WHEN order_status = 'Preparing' THEN 1 ELSE 0 END) AS preparing_orders,
        SUM(CASE WHEN order_status = 'Ready for Pickup' THEN 1 ELSE 0 END) AS ready_orders,
        SUM(CASE WHEN order_status = 'Completed' THEN 1 ELSE 0 END) AS completed_orders,
        SUM(CASE WHEN order_status = 'Cancelled' THEN 1 ELSE 0 END) AS cancelled_orders,
        SUM(CASE WHEN payment_status = 'Payment Pending' THEN 1 ELSE 0 END) AS payment_pending,
        SUM(CASE WHEN payment_status = 'Payment Successful' THEN 1 ELSE 0 END) AS payment_successful,
        SUM(CASE WHEN payment_status = 'Payment Failed' THEN 1 ELSE 0 END) AS payment_failed,
        SUM(CASE WHEN payment_status = 'Payment Refunded' THEN 1 ELSE 0 END) AS payment_refunded,
        SUM(CASE WHEN email_delivery_status = 'failed' THEN 1 ELSE 0 END) AS email_failed,
        SUM(CASE WHEN fulfillment_type = 'delivery' AND payment_status = 'Payment Successful' THEN 1 ELSE 0 END) AS delivery_orders
      FROM orders
    `);

    const [recentOrders] = await pool.query(`
      SELECT id, order_number, customer_name, customer_email, fulfillment_type, pickup_slot_label,
             total_amount, order_status, payment_status, email_delivery_status, created_at
      FROM orders
      ORDER BY created_at DESC
      LIMIT 8
    `);

    const [slots] = await pool.query(`
      SELECT id, label, max_orders, booked_orders, is_active
      FROM pickup_slots
      WHERE slot_date = '2026-12-31'
      ORDER BY start_time ASC
    `);

    res.json({
      stats: {
        total_orders: Number(counts.total_orders || 0),
        total_revenue: Number(counts.total_revenue || 0),
        pending_orders: Number(counts.pending_orders || 0),
        confirmed_orders: Number(counts.confirmed_orders || 0),
        preparing_orders: Number(counts.preparing_orders || 0),
        ready_orders: Number(counts.ready_orders || 0),
        completed_orders: Number(counts.completed_orders || 0),
        cancelled_orders: Number(counts.cancelled_orders || 0),
        payment_pending: Number(counts.payment_pending || 0),
        payment_successful: Number(counts.payment_successful || 0),
        payment_failed: Number(counts.payment_failed || 0),
        payment_refunded: Number(counts.payment_refunded || 0),
        email_failed: Number(counts.email_failed || 0),
        delivery_orders: Number(counts.delivery_orders || 0)
      },
      integrations: {
        payment_mode: 'manual_upi'
      },
      recent_orders: recentOrders.map((o) => ({ ...o, total_amount: Number(o.total_amount) })),
      slots
    });
  } catch (err) {
    next(err);
  }
});

// ---------- Category-wise Ordered Quantity Summary (Bake Sheet) ----------
router.get('/category-summary', async (req, res, next) => {
  try {
    const { status = 'active', paymentStatus = 'all', slotId = 'all', branchId = 'all' } = req.query;
    const params = [];
    let where = 'WHERE 1=1';

    if (status === 'active') {
      where += " AND o.order_status <> 'Cancelled'";
    } else if (status && status !== 'all') {
      where += ' AND o.order_status = ?';
      params.push(String(status));
    }

    if (paymentStatus && paymentStatus !== 'all') {
      where += ' AND o.payment_status = ?';
      params.push(String(paymentStatus));
    }

    if (slotId && slotId !== 'all' && /^\d+$/.test(String(slotId))) {
      where += ' AND o.pickup_slot_id = ?';
      params.push(Number(slotId));
    }

    if (branchId && branchId !== 'all' && /^\d+$/.test(String(branchId))) {
      where += ' AND o.branch_id = ?';
      params.push(Number(branchId));
    }

    const [byCategory] = await pool.query(
      `SELECT
        COALESCE(c.id, 0) AS category_id,
        COALESCE(c.name, 'Uncategorized') AS category_name,
        c.image_url AS image_url,
        SUM(oi.quantity) AS total_qty,
        COUNT(DISTINCT o.id) AS order_count,
        SUM(CASE WHEN o.order_status = 'Pending' THEN oi.quantity ELSE 0 END) AS pending_qty,
        SUM(CASE WHEN o.order_status = 'Confirmed' THEN oi.quantity ELSE 0 END) AS confirmed_qty,
        SUM(CASE WHEN o.order_status = 'Preparing' THEN oi.quantity ELSE 0 END) AS preparing_qty,
        SUM(CASE WHEN o.order_status = 'Ready for Pickup' THEN oi.quantity ELSE 0 END) AS ready_qty,
        SUM(CASE WHEN o.order_status = 'Completed' THEN oi.quantity ELSE 0 END) AS completed_qty,
        COALESCE(SUM(oi.line_total), 0) AS total_revenue
       FROM order_items oi
       JOIN orders o ON o.id = oi.order_id
       LEFT JOIN products p ON p.id = oi.product_id
       LEFT JOIN categories c ON c.id = p.category_id
       ${where}
       GROUP BY COALESCE(c.id, 0), COALESCE(c.name, 'Uncategorized'), c.image_url
       ORDER BY total_qty DESC, category_name ASC`,
      params
    );

    const [byProduct] = await pool.query(
      `SELECT
        COALESCE(c.id, 0) AS category_id,
        COALESCE(c.name, 'Uncategorized') AS category_name,
        oi.product_name,
        COALESCE(oi.selected_weight, 'Standard') AS selected_weight,
        COALESCE(oi.selected_diet, 'Standard') AS selected_diet,
        SUM(oi.quantity) AS total_qty,
        COUNT(DISTINCT o.id) AS order_count,
        COALESCE(SUM(oi.line_total), 0) AS total_revenue
       FROM order_items oi
       JOIN orders o ON o.id = oi.order_id
       LEFT JOIN products p ON p.id = oi.product_id
       LEFT JOIN categories c ON c.id = p.category_id
       ${where}
       GROUP BY COALESCE(c.id, 0), COALESCE(c.name, 'Uncategorized'), oi.product_name, COALESCE(oi.selected_weight, 'Standard'), COALESCE(oi.selected_diet, 'Standard')
       ORDER BY category_name ASC, total_qty DESC, oi.product_name ASC`,
      params
    );

    const [[totals]] = await pool.query(
      `SELECT
        COALESCE(SUM(oi.quantity), 0) AS total_qty,
        COUNT(DISTINCT o.id) AS total_orders,
        COALESCE(SUM(oi.line_total), 0) AS total_revenue
       FROM order_items oi
       JOIN orders o ON o.id = oi.order_id
       ${where}`,
      params
    );

    const [slots] = await pool.query(
      `SELECT id, label FROM pickup_slots WHERE slot_date = '2026-12-31' ORDER BY start_time ASC`
    );
    const [branches] = await pool.query(
      `SELECT id, name FROM branches ORDER BY id ASC`
    );

    res.json({
      totals: {
        total_qty: Number(totals.total_qty || 0),
        total_orders: Number(totals.total_orders || 0),
        total_revenue: Number(totals.total_revenue || 0),
        categories_count: byCategory.length
      },
      by_category: byCategory.map((r) => ({
        ...r,
        total_qty: Number(r.total_qty || 0),
        order_count: Number(r.order_count || 0),
        pending_qty: Number(r.pending_qty || 0),
        confirmed_qty: Number(r.confirmed_qty || 0),
        preparing_qty: Number(r.preparing_qty || 0),
        ready_qty: Number(r.ready_qty || 0),
        completed_qty: Number(r.completed_qty || 0),
        total_revenue: Number(r.total_revenue || 0)
      })),
      by_product: byProduct.map((r) => ({
        ...r,
        total_qty: Number(r.total_qty || 0),
        order_count: Number(r.order_count || 0),
        total_revenue: Number(r.total_revenue || 0)
      })),
      slots,
      branches
    });
  } catch (err) {
    next(err);
  }
});

// ---------- Branches Management (Multi-branch) ----------
router.get('/branches', async (_req, res, next) => {
  try {
    const [rows] = await pool.query(
      `SELECT b.*, (SELECT COUNT(*) FROM orders o WHERE o.branch_id = b.id) AS order_count
       FROM branches b
       ORDER BY b.id ASC`
    );
    res.json(rows.map((b) => ({ ...b, is_active: Boolean(b.is_active), order_count: Number(b.order_count || 0) })));
  } catch (err) {
    next(err);
  }
});

router.post('/branches', async (req, res, next) => {
  try {
    const { name, address, phone, whatsapp_number, upi_id, payment_qr_url, is_active = true } = req.body;
    if (!name || !String(name).trim()) {
      return res.status(400).json({ error: 'Branch name is required.' });
    }
    const [result] = await pool.query(
      `INSERT INTO branches (name, address, phone, whatsapp_number, upi_id, payment_qr_url, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        String(name).trim(),
        address ? String(address).trim() : null,
        phone ? String(phone).trim() : null,
        whatsapp_number ? String(whatsapp_number).trim() : null,
        upi_id ? String(upi_id).trim() : null,
        payment_qr_url ? String(payment_qr_url).trim() : null,
        is_active ? 1 : 0
      ]
    );
    res.status(201).json({ id: result.insertId, name: String(name).trim() });
  } catch (err) {
    next(err);
  }
});

router.put('/branches/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const { name, address, phone, whatsapp_number, upi_id, payment_qr_url, is_active = true } = req.body;
    if (!name || !String(name).trim()) {
      return res.status(400).json({ error: 'Branch name is required.' });
    }
    await pool.query(
      `UPDATE branches
       SET name = ?, address = ?, phone = ?, whatsapp_number = ?, upi_id = ?, payment_qr_url = ?, is_active = ?
       WHERE id = ?`,
      [
        String(name).trim(),
        address ? String(address).trim() : null,
        phone ? String(phone).trim() : null,
        whatsapp_number ? String(whatsapp_number).trim() : null,
        upi_id ? String(upi_id).trim() : null,
        payment_qr_url ? String(payment_qr_url).trim() : null,
        is_active ? 1 : 0,
        id
      ]
    );
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.delete('/branches/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    await pool.query('DELETE FROM branches WHERE id = ?', [id]);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// ---------- Orders Management ----------
router.get('/orders', async (req, res, next) => {
  try {
    const { search, status, paymentStatus, fulfillment, branchId } = req.query;
    const params = [];
    let where = 'WHERE 1=1';

    if (search && String(search).trim()) {
      const like = `%${String(search).trim().replace(/^#/, '')}%`;
      where += ' AND (order_number LIKE ? OR customer_name LIKE ? OR customer_email LIKE ? OR customer_mobile LIKE ? OR branch_name LIKE ?)';
      params.push(like, like, like, like, like);
    }
    if (status && status !== 'all') {
      where += ' AND order_status = ?';
      params.push(String(status));
    }
    if (paymentStatus && paymentStatus !== 'all') {
      where += ' AND payment_status = ?';
      params.push(String(paymentStatus));
    }
    if (fulfillment && fulfillment !== 'all') {
      where += ' AND fulfillment_type = ?';
      params.push(String(fulfillment));
    }
    if (branchId && branchId !== 'all' && /^\d+$/.test(String(branchId))) {
      where += ' AND branch_id = ?';
      params.push(Number(branchId));
    }

    const [orders] = await pool.query(
      `SELECT * FROM orders ${where} ORDER BY created_at DESC LIMIT 200`,
      params
    );

    res.json(
      orders.map((o) => ({
        ...o,
        subtotal: Number(o.subtotal),
        customization_total: Number(o.customization_total),
        delivery_charge: Number(o.delivery_charge),
        tax_amount: Number(o.tax_amount),
        total_amount: Number(o.total_amount)
      }))
    );
  } catch (err) {
    next(err);
  }
});

router.get('/orders/:id', async (req, res, next) => {
  try {
    const orderId = Number(req.params.id);
    const [[order]] = await pool.query('SELECT * FROM orders WHERE id = ? LIMIT 1', [orderId]);
    if (!order) return res.status(404).json({ error: 'Order not found.' });

    const [items] = await pool.query('SELECT * FROM order_items WHERE order_id = ? ORDER BY id ASC', [orderId]);
    const [paymentEvents] = await pool.query(
      'SELECT id, gateway_event_id, event_type, payment_transaction_id, signature_valid, processed_at FROM payment_events WHERE order_id = ? ORDER BY processed_at DESC',
      [orderId]
    );
    const [emailLogs] = await pool.query(
      'SELECT id, recipient_email, email_type, subject, status, provider_message_id, error_message, sent_at FROM email_logs WHERE order_id = ? ORDER BY sent_at DESC',
      [orderId]
    );
    const whatsapp = await buildOrderWhatsAppLinks(pool, orderId);

    res.json({
      ...order,
      subtotal: Number(order.subtotal),
      customization_total: Number(order.customization_total),
      delivery_charge: Number(order.delivery_charge),
      tax_amount: Number(order.tax_amount),
      total_amount: Number(order.total_amount),
      items: items.map((item) => ({
        ...item,
        unit_base_price: Number(item.unit_base_price),
        customization_price: Number(item.customization_price),
        unit_final_price: Number(item.unit_final_price),
        line_total: Number(item.line_total),
        selected_decorations: parseJsonSafe(item.selected_decorations, [])
      })),
      payment_events: paymentEvents,
      email_logs: emailLogs,
      whatsapp
    });
  } catch (err) {
    next(err);
  }
});

const ALLOWED_ORDER_STATUSES = ['Pending', 'Confirmed', 'Preparing', 'Ready for Pickup', 'Completed', 'Cancelled'];
const ALLOWED_PAYMENT_STATUSES = ['Payment Pending', 'Payment Successful', 'Payment Failed', 'Payment Refunded'];

router.patch('/orders/:id/status', async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const orderId = Number(req.params.id);
    const { orderStatus } = req.body;

    if (!ALLOWED_ORDER_STATUSES.includes(orderStatus)) {
      return res.status(400).json({ error: 'Invalid order status.' });
    }

    await conn.beginTransaction();
    const [[order]] = await conn.query('SELECT * FROM orders WHERE id = ? FOR UPDATE', [orderId]);
    if (!order) {
      await conn.rollback();
      return res.status(404).json({ error: 'Order not found.' });
    }

    // Release slot if cancelling a non-cancelled order
    if (orderStatus === 'Cancelled' && order.order_status !== 'Cancelled' && order.pickup_slot_id) {
      await conn.query(
        'UPDATE pickup_slots SET booked_orders = GREATEST(0, booked_orders - 1) WHERE id = ?',
        [order.pickup_slot_id]
      );
    }

    await conn.query('UPDATE orders SET order_status = ? WHERE id = ?', [orderStatus, orderId]);
    await conn.commit();

    res.json({ ok: true, orderStatus });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
});

function normalizeWaDigits(raw) {
  const digits = String(raw || '').replace(/[^\d]/g, '');
  if (!digits) return '';
  // Default 10-digit Indian mobile numbers to country code 91 for valid wa.me links
  return digits.length === 10 ? `91${digits}` : digits;
}

async function buildOrderWhatsAppLinks(conn, orderId) {
  const [[order]] = await conn.query('SELECT * FROM orders WHERE id = ? LIMIT 1', [orderId]);
  if (!order) return { customerWhatsappUrl: null, ownerWhatsappUrl: null, ownerWhatsappNumber: null, customerWhatsappNumber: null };

  const [items] = await conn.query('SELECT * FROM order_items WHERE order_id = ? ORDER BY id ASC', [orderId]);
  const [[settings]] = await conn.query('SELECT * FROM settings WHERE id = 1 LIMIT 1');
  let branch = null;
  if (order.branch_id) {
    const [[bRow]] = await conn.query('SELECT name, address, phone, whatsapp_number FROM branches WHERE id = ? LIMIT 1', [order.branch_id]);
    branch = bRow || null;
  }

  const symbol = settings?.currency_symbol || '₹';
  const itemLines = items
    .map((i) => {
      const meta = [i.selected_weight, i.selected_diet, i.selected_flavour].filter(Boolean).join(', ');
      return `• ${i.quantity}x ${i.product_name}${meta ? ` (${meta})` : ''}${i.cake_message ? ` [Msg: "${i.cake_message}"]` : ''} - ${symbol}${Number(i.line_total).toFixed(2)}`;
    })
    .join('\n');

  const branchLine = order.branch_name ? `Branch: *${order.branch_name}*` : null;
  const branchAddrLine = branch?.address ? `Branch Address: ${branch.address}` : null;

  const customerMsg = [
    `🎉 *Order Confirmed — ${settings?.shop_name || 'Cake Shop'}*`,
    `Hi *${order.customer_name}*, your New Year's Eve cake payment is verified and your order is *CONFIRMED*!`,
    ``,
    `Order ID: *#${String(order.order_number).replace(/^#/, '')}*`,
    branchLine,
    branchAddrLine,
    `Date: *December 31, 2026*`,
    `Slot: *${order.pickup_slot_label}* (${order.fulfillment_type === 'delivery' ? 'Home Delivery' : 'Shop Pickup'})`,
    ``,
    `*Your Items:*`,
    itemLines,
    ``,
    `*Total Paid:* ${symbol}${Number(order.total_amount).toFixed(2)}`,
    `Payment Status: *Payment Successful*`,
    ``,
    `Thank you for celebrating New Year's Eve with us! 🥳`
  ].filter(Boolean).join('\n');

  const ownerMsg = [
    `✅ *CONFIRMED & PAID ORDER — ${settings?.shop_name || 'Cake Shop'}*`,
    `Order ID: *#${String(order.order_number).replace(/^#/, '')}*`,
    branchLine,
    `Customer: *${order.customer_name}*`,
    `Mobile/WhatsApp: ${order.customer_whatsapp || order.customer_mobile}`,
    `Date: December 31, 2026`,
    `Slot: ${order.pickup_slot_label} (${order.fulfillment_type === 'delivery' ? 'Home Delivery' : 'Shop Pickup'})`,
    ``,
    `*Items to Prepare:*`,
    itemLines,
    order.order_notes ? `Notes: ${order.order_notes}` : null,
    ``,
    `*Total Received:* ${symbol}${Number(order.total_amount).toFixed(2)}`,
    `Payment Status: *Payment Successful* (Manually Confirmed)`
  ].filter(Boolean).join('\n');

  const ownerDigits = normalizeWaDigits(branch?.whatsapp_number || settings?.whatsapp_number);
  const customerDigits = normalizeWaDigits(order.customer_whatsapp || order.customer_mobile);

  return {
    ownerWhatsappNumber: branch?.whatsapp_number || settings?.whatsapp_number || null,
    customerWhatsappNumber: order.customer_whatsapp || order.customer_mobile || null,
    ownerWhatsappUrl: ownerDigits ? `https://wa.me/${ownerDigits}?text=${encodeURIComponent(ownerMsg)}` : null,
    customerWhatsappUrl: customerDigits ? `https://wa.me/${customerDigits}?text=${encodeURIComponent(customerMsg)}` : null
  };
}

// Admin manual UPI payment verification (Approve -> Confirm & return WhatsApp links, Reject -> Cancel & release slot)
router.post('/orders/:id/verify-payment', async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const orderId = Number(req.params.id);
    const { action, reason } = req.body;
    if (!['approve', 'reject'].includes(action)) {
      return res.status(400).json({ error: 'Action must be "approve" or "reject".' });
    }

    await conn.beginTransaction();
    const [[order]] = await conn.query('SELECT * FROM orders WHERE id = ? FOR UPDATE', [orderId]);
    if (!order) {
      await conn.rollback();
      return res.status(404).json({ error: 'Order not found.' });
    }

    if (action === 'approve') {
      if (order.payment_status === 'Payment Successful') {
        await conn.commit();
        return res.json({ ok: true, alreadyVerified: true, paymentStatus: order.payment_status, orderStatus: order.order_status });
      }

      await conn.query(
        `UPDATE orders
         SET payment_status = 'Payment Successful',
             order_status = 'Confirmed',
             payment_verified_at = NOW()
         WHERE id = ?`,
        [orderId]
      );

      const [items] = await conn.query('SELECT product_id, quantity FROM order_items WHERE order_id = ?', [orderId]);
      for (const item of items) {
        if (item.product_id) {
          await conn.query(
            `UPDATE products
             SET available_stock = GREATEST(0, available_stock - ?),
                 availability_status = CASE
                   WHEN GREATEST(0, available_stock - ?) = 0 THEN 'sold_out'
                   WHEN GREATEST(0, available_stock - ?) <= 5 THEN 'low_stock'
                   ELSE 'available'
                 END
             WHERE id = ?`,
            [item.quantity, item.quantity, item.quantity, item.product_id]
          );
        }
      }

      await conn.commit();
      const whatsapp = await buildOrderWhatsAppLinks(pool, orderId);
      return res.json({
        ok: true,
        paymentStatus: 'Payment Successful',
        orderStatus: 'Confirmed',
        notificationChannel: 'whatsapp',
        whatsapp
      });
    }

    if (order.payment_status === 'Payment Successful') {
      await conn.rollback();
      return res.status(400).json({ error: 'Cannot reject an already approved payment. Mark it as refunded instead.' });
    }

    if (order.payment_status !== 'Payment Failed') {
      await conn.query(
        `UPDATE orders SET payment_status = 'Payment Failed', order_status = 'Cancelled' WHERE id = ?`,
        [orderId]
      );
      if (order.pickup_slot_id) {
        await conn.query(
          'UPDATE pickup_slots SET booked_orders = GREATEST(0, booked_orders - 1) WHERE id = ?',
          [order.pickup_slot_id]
        );
      }
    }

    await conn.commit();
    return res.json({
      ok: true,
      paymentStatus: 'Payment Failed',
      orderStatus: 'Cancelled',
      notificationChannel: 'whatsapp'
    });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
});

// Admin can update payment status (e.g., Refunded)
router.patch('/orders/:id/payment-status', async (req, res, next) => {
  try {
    const orderId = Number(req.params.id);
    const { paymentStatus } = req.body;
    if (!ALLOWED_PAYMENT_STATUSES.includes(paymentStatus)) {
      return res.status(400).json({ error: 'Invalid payment status.' });
    }

    const [[order]] = await pool.query('SELECT * FROM orders WHERE id = ? LIMIT 1', [orderId]);
    if (!order) return res.status(404).json({ error: 'Order not found.' });

    await pool.query(
      `UPDATE orders
       SET payment_status = ?,
           payment_verified_at = CASE WHEN ? = 'Payment Successful' THEN COALESCE(payment_verified_at, NOW()) ELSE payment_verified_at END
       WHERE id = ?`,
      [paymentStatus, paymentStatus, orderId]
    );
    res.json({ ok: true, paymentStatus });
  } catch (err) {
    next(err);
  }
});

// Resend confirmation email
router.post('/orders/:id/resend-email', async (req, res, next) => {
  try {
    const orderId = Number(req.params.id);
    const [[order]] = await pool.query('SELECT * FROM orders WHERE id = ? LIMIT 1', [orderId]);
    if (!order) return res.status(404).json({ error: 'Order not found.' });
    if (order.payment_status !== 'Payment Successful') {
      return res.status(400).json({
        error: 'Confirmation emails can only be sent after verified successful payment.'
      });
    }

    const result = await sendOrderConfirmationEmail(orderId, { forceResend: true });
    res.json({ ok: true, ...result });
  } catch (err) {
    next(err);
  }
});

// ---------- Categories Management ----------
router.get('/categories', async (_req, res, next) => {
  try {
    const [rows] = await pool.query(
      `SELECT c.*, (SELECT COUNT(*) FROM products p WHERE p.category_id = c.id) AS product_count
       FROM categories c
       ORDER BY c.sort_order ASC, c.name ASC`
    );
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

router.post('/categories', async (req, res, next) => {
  try {
    const { name, description, image_url, sort_order = 0, is_active = true } = req.body;
    if (!name || !String(name).trim()) return res.status(400).json({ error: 'Category name is required.' });
    const slug = slugify(name);
    const [result] = await pool.query(
      'INSERT INTO categories (name, slug, description, image_url, sort_order, is_active) VALUES (?, ?, ?, ?, ?, ?)',
      [String(name).trim(), slug, description || null, image_url || null, Number(sort_order), is_active ? 1 : 0]
    );
    res.status(201).json({ id: result.insertId, name, slug });
  } catch (err) {
    next(err);
  }
});

router.put('/categories/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const { name, description, image_url, sort_order = 0, is_active = true } = req.body;
    if (!name || !String(name).trim()) return res.status(400).json({ error: 'Category name is required.' });
    const slug = slugify(name);
    await pool.query(
      'UPDATE categories SET name = ?, slug = ?, description = ?, image_url = ?, sort_order = ?, is_active = ? WHERE id = ?',
      [String(name).trim(), slug, description || null, image_url || null, Number(sort_order), is_active ? 1 : 0, id]
    );
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.delete('/categories/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const [[count]] = await pool.query('SELECT COUNT(*) AS cnt FROM products WHERE category_id = ?', [id]);
    if (Number(count.cnt) > 0) {
      return res.status(400).json({ error: 'Cannot delete a category that still contains products. Move or delete products first.' });
    }
    await pool.query('DELETE FROM categories WHERE id = ?', [id]);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// ---------- Products Management ----------
router.get('/products', async (_req, res, next) => {
  try {
    const [rows] = await pool.query(
      `SELECT p.*, c.name AS category_name
       FROM products p
       JOIN categories c ON c.id = p.category_id
       ORDER BY c.sort_order ASC, p.name ASC`
    );
    res.json(
      rows.map((r) => ({
        ...r,
        base_price: Number(r.base_price),
        is_customizable: Boolean(r.is_customizable),
        is_featured: Boolean(r.is_featured),
        is_active: Boolean(r.is_active),
        available_sizes: parseJsonSafe(r.available_sizes, [])
      }))
    );
  } catch (err) {
    next(err);
  }
});

router.post('/products', async (req, res, next) => {
  try {
    const {
      category_id, name, short_description, description, base_price,
      image_url, unit_label = '0.5 KG', is_customizable = true,
      available_sizes = ['0.5 KG', '1 KG', '1.5 KG', '2 KG'],
      available_stock = 20, availability_status = 'available',
      is_featured = false, is_active = true
    } = req.body;

    if (!name || !category_id || Number(base_price) <= 0) {
      return res.status(400).json({ error: 'Product name, category, and positive price are required.' });
    }
    const slug = `${slugify(name)}-${Date.now().toString(36).slice(-4)}`;
    const sizesArr = Array.isArray(available_sizes)
      ? available_sizes
      : String(available_sizes).split(',').map((s) => s.trim()).filter(Boolean);

    const [result] = await pool.query(
      `INSERT INTO products (
        category_id, name, slug, short_description, description, base_price,
        image_url, unit_label, is_customizable, available_sizes,
        available_stock, availability_status, is_featured, is_active
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        Number(category_id), String(name).trim(), slug, short_description || null, description || null,
        Number(base_price), image_url || null, unit_label, is_customizable ? 1 : 0,
        JSON.stringify(sizesArr), Number(available_stock), availability_status,
        is_featured ? 1 : 0, is_active ? 1 : 0
      ]
    );

    res.status(201).json({ id: result.insertId, slug });
  } catch (err) {
    next(err);
  }
});

router.put('/products/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const {
      category_id, name, short_description, description, base_price,
      image_url, unit_label = '0.5 KG', is_customizable = true,
      available_sizes = [], available_stock = 0, availability_status = 'available',
      is_featured = false, is_active = true
    } = req.body;

    const sizesArr = Array.isArray(available_sizes)
      ? available_sizes
      : String(available_sizes).split(',').map((s) => s.trim()).filter(Boolean);

    await pool.query(
      `UPDATE products
       SET category_id = ?, name = ?, short_description = ?, description = ?,
           base_price = ?, image_url = ?, unit_label = ?, is_customizable = ?,
           available_sizes = ?, available_stock = ?, availability_status = ?,
           is_featured = ?, is_active = ?
       WHERE id = ?`,
      [
        Number(category_id), String(name).trim(), short_description || null, description || null,
        Number(base_price), image_url || null, unit_label, is_customizable ? 1 : 0,
        JSON.stringify(sizesArr), Number(available_stock), availability_status,
        is_featured ? 1 : 0, is_active ? 1 : 0, id
      ]
    );

    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.delete('/products/:id', async (req, res, next) => {
  try {
    await pool.query('DELETE FROM products WHERE id = ?', [Number(req.params.id)]);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// ---------- Customization Options Management ----------
router.get('/customization-options', async (_req, res, next) => {
  try {
    const [rows] = await pool.query(
      'SELECT * FROM customization_options ORDER BY option_type ASC, sort_order ASC'
    );
    res.json(rows.map((r) => ({
      ...r,
      price_delta: Number(r.price_delta),
      price_multiplier: Number(r.price_multiplier),
      is_default: Boolean(r.is_default),
      is_active: Boolean(r.is_active)
    })));
  } catch (err) {
    next(err);
  }
});

router.post('/customization-options', async (req, res, next) => {
  try {
    const { option_type, label, price_delta = 0, price_multiplier = 1, is_active = true, sort_order = 0 } = req.body;
    const [result] = await pool.query(
      `INSERT INTO customization_options (option_type, label, price_delta, price_multiplier, is_active, sort_order)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [option_type, String(label).trim(), Number(price_delta), Number(price_multiplier), is_active ? 1 : 0, Number(sort_order)]
    );
    res.status(201).json({ id: result.insertId });
  } catch (err) {
    next(err);
  }
});

router.put('/customization-options/:id', async (req, res, next) => {
  try {
    const { label, price_delta = 0, price_multiplier = 1, is_active = true, sort_order = 0 } = req.body;
    await pool.query(
      `UPDATE customization_options
       SET label = ?, price_delta = ?, price_multiplier = ?, is_active = ?, sort_order = ?
       WHERE id = ?`,
      [String(label).trim(), Number(price_delta), Number(price_multiplier), is_active ? 1 : 0, Number(sort_order), Number(req.params.id)]
    );
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.delete('/customization-options/:id', async (req, res, next) => {
  try {
    await pool.query('DELETE FROM customization_options WHERE id = ?', [Number(req.params.id)]);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// ---------- Pickup Slots Management (Dec 31, 2026) ----------
router.get('/pickup-slots', async (_req, res, next) => {
  try {
    const [rows] = await pool.query(
      `SELECT * FROM pickup_slots WHERE slot_date = '2026-12-31' ORDER BY start_time ASC`
    );
    res.json(rows.map((s) => ({ ...s, is_active: Boolean(s.is_active) })));
  } catch (err) {
    next(err);
  }
});

router.post('/pickup-slots', async (req, res, next) => {
  try {
    const { start_time, end_time, label, max_orders = 15, is_active = true } = req.body;
    if (!start_time || !end_time || !label) {
      return res.status(400).json({ error: 'Start time, end time, and label are required.' });
    }
    const [result] = await pool.query(
      `INSERT INTO pickup_slots (slot_date, start_time, end_time, label, max_orders, booked_orders, is_active)
       VALUES ('2026-12-31', ?, ?, ?, ?, 0, ?)`,
      [start_time, end_time, String(label).trim(), Number(max_orders), is_active ? 1 : 0]
    );
    res.status(201).json({ id: result.insertId });
  } catch (err) {
    next(err);
  }
});

router.put('/pickup-slots/:id', async (req, res, next) => {
  try {
    const { start_time, end_time, label, max_orders, is_active } = req.body;
    await pool.query(
      `UPDATE pickup_slots SET start_time = ?, end_time = ?, label = ?, max_orders = ?, is_active = ? WHERE id = ?`,
      [start_time, end_time, String(label).trim(), Number(max_orders), is_active ? 1 : 0, Number(req.params.id)]
    );
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.delete('/pickup-slots/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const [[slot]] = await pool.query('SELECT booked_orders FROM pickup_slots WHERE id = ?', [id]);
    if (slot && Number(slot.booked_orders) > 0) {
      return res.status(400).json({ error: 'Cannot delete a slot that has booked orders. Disable it instead.' });
    }
    await pool.query('DELETE FROM pickup_slots WHERE id = ?', [id]);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// ---------- Website Settings ----------
router.get('/settings', async (_req, res, next) => {
  try {
    const [[settings]] = await pool.query('SELECT * FROM settings WHERE id = 1 LIMIT 1');
    res.json({
      ...settings,
      online_ordering_enabled: Boolean(settings.online_ordering_enabled),
      home_delivery_enabled: Boolean(settings.home_delivery_enabled),
      delivery_charge: Number(settings.delivery_charge),
      free_delivery_threshold: Number(settings.free_delivery_threshold),
      tax_rate_percent: Number(settings.tax_rate_percent),
      integrations: {
        payment_mode: 'manual_upi'
      }
    });
  } catch (err) {
    next(err);
  }
});

router.put('/settings', async (req, res, next) => {
  try {
    const {
      shop_name, tagline, logo_url, shop_address, shop_city, shop_state, shop_pincode,
      shop_lat, shop_lng, contact_phone, whatsapp_number, contact_email,
      preorder_open_at, preorder_close_at, min_order_qty, max_order_qty,
      online_ordering_enabled, home_delivery_enabled, delivery_charge,
      free_delivery_threshold, serviceable_pincodes, tax_rate_percent,
      upi_id, payment_qr_url
    } = req.body;

    await pool.query(
      `UPDATE settings SET
        shop_name = ?, tagline = ?, logo_url = ?, shop_address = ?, shop_city = ?,
        shop_state = ?, shop_pincode = ?, shop_lat = ?, shop_lng = ?,
        contact_phone = ?, whatsapp_number = ?, contact_email = ?,
        preorder_open_at = ?, preorder_close_at = ?,
        min_order_qty = ?, max_order_qty = ?,
        online_ordering_enabled = ?, home_delivery_enabled = ?,
        delivery_charge = ?, free_delivery_threshold = ?,
        serviceable_pincodes = ?, tax_rate_percent = ?,
        upi_id = ?, payment_qr_url = ?
       WHERE id = 1`,
      [
        shop_name, tagline, logo_url || null, shop_address, shop_city,
        shop_state, shop_pincode, shop_lat || null, shop_lng || null,
        contact_phone, whatsapp_number, contact_email,
        preorder_open_at, preorder_close_at,
        Number(min_order_qty || 1), Number(max_order_qty || 10),
        online_ordering_enabled ? 1 : 0, home_delivery_enabled ? 1 : 0,
        Number(delivery_charge || 0), Number(free_delivery_threshold || 0),
        serviceable_pincodes || '', Number(tax_rate_percent || 0),
        upi_id ? String(upi_id).trim() : null,
        payment_qr_url ? String(payment_qr_url).trim() : null
      ]
    );

    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
