const express = require('express');
const crypto = require('crypto');
const { z } = require('zod');
const { pool } = require('../config/db');
const {
  calculateOrderTotals,
  checkOrderingWindow,
  isPincodeServiceable,
  parseServiceablePincodes
} = require('../services/pricingService');

const router = express.Router();

const TARGET_DATE = '2026-12-31';

async function generateOrderNumber(conn) {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const code = `kk${crypto.randomInt(1000, 9999)}`;
    const [existing] = await conn.query(
      'SELECT id FROM orders WHERE order_number = ? LIMIT 1',
      [code]
    );
    if (existing.length === 0) return code;
  }
  return `kk${Date.now().toString().slice(-4)}`;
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

async function getSettings(conn = pool) {
  const [[row]] = await conn.query('SELECT * FROM settings WHERE id = 1 LIMIT 1');
  if (!row) {
    throw new Error('Website settings not initialized. Run npm run db:init first.');
  }
  return row;
}

// Public website settings (never exposes secrets!)
router.get('/settings', async (_req, res, next) => {
  try {
    const settings = await getSettings();
    const orderingWindow = checkOrderingWindow(settings);

    res.json({
      shop_name: settings.shop_name,
      tagline: settings.tagline,
      logo_url: settings.logo_url,
      shop_address: settings.shop_address,
      shop_city: settings.shop_city,
      shop_state: settings.shop_state,
      shop_pincode: settings.shop_pincode,
      shop_lat: settings.shop_lat,
      shop_lng: settings.shop_lng,
      contact_phone: settings.contact_phone,
      whatsapp_number: settings.whatsapp_number,
      contact_email: settings.contact_email,
      target_date: TARGET_DATE,
      preorder_open_at: settings.preorder_open_at,
      preorder_close_at: settings.preorder_close_at,
      min_order_qty: settings.min_order_qty,
      max_order_qty: settings.max_order_qty,
      online_ordering_enabled: Boolean(settings.online_ordering_enabled),
      home_delivery_enabled: Boolean(settings.home_delivery_enabled),
      delivery_charge: Number(settings.delivery_charge),
      free_delivery_threshold: Number(settings.free_delivery_threshold),
      serviceable_pincodes: parseServiceablePincodes(settings.serviceable_pincodes),
      tax_rate_percent: Number(settings.tax_rate_percent),
      currency_symbol: settings.currency_symbol || '₹',
      upi_id: settings.upi_id || '',
      payment_qr_url: settings.payment_qr_url || '',
      ordering_window: orderingWindow,
      payment_mode: 'manual_upi'
    });
  } catch (err) {
    next(err);
  }
});

// Categories
router.get('/categories', async (_req, res, next) => {
  try {
    const [rows] = await pool.query(
      `SELECT c.*,
        (SELECT COUNT(*) FROM products p WHERE p.category_id = c.id AND p.is_active = 1) AS product_count
       FROM categories c
       WHERE c.is_active = 1
       ORDER BY c.sort_order ASC, c.name ASC`
    );
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

// Products listing with filtering & search
router.get('/products', async (req, res, next) => {
  try {
    const { category, search, featured } = req.query;
    const params = [];
    let where = 'WHERE p.is_active = 1 AND c.is_active = 1';

    if (category && category !== 'all') {
      where += ' AND c.slug = ?';
      params.push(String(category));
    }
    if (featured === 'true' || featured === '1') {
      where += ' AND p.is_featured = 1';
    }
    if (search && String(search).trim()) {
      where += ' AND (p.name LIKE ? OR p.short_description LIKE ? OR c.name LIKE ?)';
      const like = `%${String(search).trim()}%`;
      params.push(like, like, like);
    }

    const [rows] = await pool.query(
      `SELECT p.*, c.name AS category_name, c.slug AS category_slug
       FROM products p
       JOIN categories c ON c.id = p.category_id
       ${where}
       ORDER BY p.is_featured DESC, c.sort_order ASC, p.name ASC`,
      params
    );

    const formatted = rows.map((r) => ({
      ...r,
      base_price: Number(r.base_price),
      is_customizable: Boolean(r.is_customizable),
      is_featured: Boolean(r.is_featured),
      is_active: Boolean(r.is_active),
      available_sizes: parseJsonSafe(r.available_sizes, [])
    }));

    res.json(formatted);
  } catch (err) {
    next(err);
  }
});

// Single product details + customization options
router.get('/products/:slugOrId', async (req, res, next) => {
  try {
    const key = req.params.slugOrId;
    const isId = /^\d+$/.test(key);
    const [[row]] = await pool.query(
      `SELECT p.*, c.name AS category_name, c.slug AS category_slug
       FROM products p
       JOIN categories c ON c.id = p.category_id
       WHERE p.is_active = 1 AND ${isId ? 'p.id = ?' : 'p.slug = ?'}
       LIMIT 1`,
      [isId ? Number(key) : key]
    );

    if (!row) {
      return res.status(404).json({ error: 'Product not found.' });
    }

    const [options] = await pool.query(
      'SELECT * FROM customization_options WHERE is_active = 1 ORDER BY option_type ASC, sort_order ASC'
    );

    res.json({
      ...row,
      base_price: Number(row.base_price),
      is_customizable: Boolean(row.is_customizable),
      is_featured: Boolean(row.is_featured),
      is_active: Boolean(row.is_active),
      available_sizes: parseJsonSafe(row.available_sizes, []),
      customization_options: groupOptions(options)
    });
  } catch (err) {
    next(err);
  }
});

function groupOptions(rows) {
  const grouped = { weight: [], flavour: [], diet: [], cream: [], decoration: [] };
  for (const opt of rows) {
    if (grouped[opt.option_type]) {
      grouped[opt.option_type].push({
        id: opt.id,
        label: opt.label,
        price_delta: Number(opt.price_delta),
        price_multiplier: Number(opt.price_multiplier),
        is_default: Boolean(opt.is_default)
      });
    }
  }
  return grouped;
}

// All active customization options
router.get('/customization-options', async (_req, res, next) => {
  try {
    const [rows] = await pool.query(
      'SELECT * FROM customization_options WHERE is_active = 1 ORDER BY option_type ASC, sort_order ASC'
    );
    res.json(groupOptions(rows));
  } catch (err) {
    next(err);
  }
});

// Active shop branches
router.get('/branches', async (_req, res, next) => {
  try {
    const [rows] = await pool.query(
      'SELECT id, name, address, phone, whatsapp_number, upi_id, payment_qr_url FROM branches WHERE is_active = 1 ORDER BY id ASC'
    );
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

// Available pickup slots (strictly Dec 31, 2026)
router.get('/pickup-slots', async (_req, res, next) => {
  try {
    const [rows] = await pool.query(
      `SELECT id, slot_date, start_time, end_time, label, max_orders, booked_orders, is_active
       FROM pickup_slots
       WHERE slot_date = ? AND is_active = 1
       ORDER BY start_time ASC`,
      [TARGET_DATE]
    );
    res.json(
      rows.map((slot) => ({
        ...slot,
        remaining: Math.max(0, Number(slot.max_orders) - Number(slot.booked_orders)),
        is_full: Number(slot.booked_orders) >= Number(slot.max_orders)
      }))
    );
  } catch (err) {
    next(err);
  }
});

// Check PIN code serviceability
router.post('/check-pincode', async (req, res, next) => {
  try {
    const settings = await getSettings();
    const result = isPincodeServiceable(req.body.pincode, settings);
    res.json({
      ...result,
      home_delivery_enabled: Boolean(settings.home_delivery_enabled),
      delivery_charge: Number(settings.delivery_charge),
      free_delivery_threshold: Number(settings.free_delivery_threshold)
    });
  } catch (err) {
    next(err);
  }
});

// Price quote preview (server authoritative)
router.post('/quote', async (req, res, next) => {
  try {
    const settings = await getSettings();
    const fulfillmentType = req.body.fulfillmentType === 'delivery' && settings.home_delivery_enabled
      ? 'delivery'
      : 'pickup';
    const totals = await calculateOrderTotals(pool, req.body.items || [], fulfillmentType, settings);
    res.json({
      subtotal: totals.subtotal,
      customization_total: totals.customizationTotal,
      merchandise_total: totals.merchandiseTotal,
      delivery_charge: totals.deliveryCharge,
      tax_rate_percent: totals.taxRate,
      tax_amount: totals.taxAmount,
      total_amount: totals.totalAmount
    });
  } catch (err) {
    next(err);
  }
});

const createOrderSchema = z.object({
  idempotencyKey: z.string().min(8).max(120).optional(),
  customerName: z.string().trim().min(2, 'Please enter your full name.').max(150),
  customerMobile: z.string().trim().regex(/^[+]?[\d\s-]{8,18}$/, 'Please enter a valid mobile number.'),
  customerWhatsapp: z.string().trim().min(8, 'Please enter a valid WhatsApp number for order confirmation.').max(25),
  customerEmail: z.string().trim().email('Please enter a valid email address.').max(190).optional().or(z.literal('')),
  fulfillmentType: z.enum(['pickup', 'delivery']),
  pickupDate: z.string().refine((val) => val === TARGET_DATE, {
    message: 'Orders are exclusively available for December 31, 2026 (2026-12-31).'
  }),
  pickupSlotId: z.coerce.number().int().positive('Please select a pickup/delivery time slot.'),
  branchId: z.coerce.number().int().positive().optional().nullable(),
  addressHouse: z.string().trim().max(180).optional().or(z.literal('')),
  addressStreet: z.string().trim().max(240).optional().or(z.literal('')),
  addressLandmark: z.string().trim().max(200).optional().or(z.literal('')),
  addressCity: z.string().trim().max(100).optional().or(z.literal('')),
  addressState: z.string().trim().max(100).optional().or(z.literal('')),
  addressPincode: z.string().trim().max(12).optional().or(z.literal('')),
  googleMapsLink: z.string().trim().max(600).optional().or(z.literal('')),
  latitude: z.number().min(-90).max(90).nullable().optional(),
  longitude: z.number().min(-180).max(180).nullable().optional(),
  orderNotes: z.string().trim().max(600).optional().or(z.literal('')),
  paymentMethod: z.enum(['upi', 'google_pay', 'phonepe', 'paytm']).optional(),
  items: z.array(
    z.object({
      productId: z.coerce.number().int().positive(),
      quantity: z.coerce.number().int().min(1),
      customization: z.object({
        weight: z.string().optional().nullable(),
        flavour: z.string().optional().nullable(),
        diet: z.string().optional().nullable(),
        cream: z.string().optional().nullable(),
        cakeMessage: z.string().max(120).optional().nullable(),
        decorations: z.array(z.string()).optional(),
        specialInstructions: z.string().max(400).optional().nullable()
      }).optional()
    })
  ).min(1, 'Please add at least one product to your order.')
});

// Create order + Razorpay payment order (Online Payment ONLY — NO Cash on Pickup!)
router.post('/orders', async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const parsed = createOrderSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Invalid checkout information.',
        issues: parsed.error.issues
      });
    }
    const data = parsed.data;

    // Duplicate submission protection via idempotency key
    if (data.idempotencyKey) {
      const [[existingOrder]] = await conn.query(
        'SELECT * FROM orders WHERE idempotency_key = ? LIMIT 1',
        [data.idempotencyKey]
      );
      if (existingOrder) {
        return res.status(200).json({
          duplicate: true,
          orderNumber: existingOrder.order_number,
          orderId: existingOrder.id,
          totalAmount: Number(existingOrder.total_amount),
          paymentStatus: existingOrder.payment_status,
          payment: {
            gateway: existingOrder.payment_gateway,
            gatewayOrderId: existingOrder.payment_gateway_order_id,
            amount: Math.round(Number(existingOrder.total_amount) * 100),
            currency: 'INR'
          }
        });
      }
    }

    await conn.beginTransaction();

    const settings = await getSettings(conn);
    const windowCheck = checkOrderingWindow(settings);
    if (!windowCheck.allowed) {
      await conn.rollback();
      return res.status(403).json({ error: windowCheck.reason });
    }

    if (data.fulfillmentType === 'delivery') {
      if (!settings.home_delivery_enabled) {
        await conn.rollback();
        return res.status(400).json({ error: 'Home delivery is currently disabled. Please choose Shop Pickup.' });
      }
      if (data.addressPincode) {
        const pinCheck = isPincodeServiceable(data.addressPincode, settings);
        if (!pinCheck.serviceable) {
          await conn.rollback();
          return res.status(400).json({ error: pinCheck.reason });
        }
      }
    }

    // Lock selected time slot row and validate capacity atomically
    const [[slot]] = await conn.query(
      'SELECT * FROM pickup_slots WHERE id = ? AND slot_date = ? FOR UPDATE',
      [data.pickupSlotId, TARGET_DATE]
    );
    if (!slot || !slot.is_active) {
      await conn.rollback();
      return res.status(400).json({ error: 'Selected time slot is no longer available.' });
    }
    if (Number(slot.booked_orders) >= Number(slot.max_orders)) {
      await conn.rollback();
      return res.status(409).json({ error: `The slot "${slot.label}" is now fully booked. Please select another slot.` });
    }

    // Validate selected branch when active branches exist
    let selectedBranch = null;
    const [[branchCount]] = await conn.query('SELECT COUNT(*) AS cnt FROM branches WHERE is_active = 1');
    if (Number(branchCount.cnt) > 0) {
      if (!data.branchId) {
        await conn.rollback();
        return res.status(400).json({ error: 'Please select which branch you want to order from.' });
      }
      const [[branchRow]] = await conn.query(
        'SELECT id, name, address, whatsapp_number, upi_id, payment_qr_url FROM branches WHERE id = ? AND is_active = 1 LIMIT 1',
        [data.branchId]
      );
      if (!branchRow) {
        await conn.rollback();
        return res.status(400).json({ error: 'Selected branch is no longer available.' });
      }
      selectedBranch = branchRow;
    }

    // Validate URL if provided
    let safeMapsLink = data.googleMapsLink || null;
    if (safeMapsLink && !/^https?:\/\//i.test(safeMapsLink)) {
      safeMapsLink = null;
    }

    // Recalculate totals strictly on backend
    const totals = await calculateOrderTotals(conn, data.items, data.fulfillmentType, settings);

    // Reserve slot atomically
    await conn.query(
      'UPDATE pickup_slots SET booked_orders = booked_orders + 1 WHERE id = ?',
      [slot.id]
    );

    const orderNumber = await generateOrderNumber(conn);
    const paymentMethod = data.paymentMethod || 'upi';

    const [insertRes] = await conn.query(
      `INSERT INTO orders (
        order_number, idempotency_key,
        customer_name, customer_mobile, customer_whatsapp, customer_email,
        fulfillment_type, pickup_date, pickup_slot_id, pickup_slot_label, branch_id, branch_name,
        address_house, address_street, address_landmark, address_city, address_state, address_pincode,
        google_maps_link, latitude, longitude,
        subtotal, customization_total, delivery_charge, tax_amount, total_amount,
        order_status, order_notes,
        payment_gateway, payment_method, payment_status,
        email_delivery_status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending', ?, 'manual_upi', ?, 'Payment Pending', 'skipped')`,
      [
        orderNumber,
        data.idempotencyKey || null,
        data.customerName,
        data.customerMobile,
        data.customerWhatsapp || data.customerMobile,
        data.customerEmail || '',
        data.fulfillmentType,
        TARGET_DATE,
        slot.id,
        slot.label,
        selectedBranch?.id || null,
        selectedBranch?.name || null,
        data.addressHouse || '',
        data.addressStreet || '',
        data.addressLandmark || null,
        data.addressCity || '',
        data.addressState || '',
        data.addressPincode || '',
        safeMapsLink,
        data.latitude ?? null,
        data.longitude ?? null,
        totals.subtotal,
        totals.customizationTotal,
        totals.deliveryCharge,
        totals.taxAmount,
        totals.totalAmount,
        data.orderNotes || null,
        paymentMethod
      ]
    );

    const orderId = insertRes.insertId;

    for (const item of totals.items) {
      await conn.query(
        `INSERT INTO order_items (
          order_id, product_id, product_name, product_image,
          unit_base_price, quantity, selected_weight, selected_flavour,
          selected_diet, selected_cream, cake_message, selected_decorations,
          special_instructions, customization_price, unit_final_price, line_total
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          orderId,
          item.product_id,
          item.product_name,
          item.product_image,
          item.unit_base_price,
          item.quantity,
          item.selected_weight,
          item.selected_flavour,
          item.selected_diet,
          item.selected_cream,
          item.cake_message,
          JSON.stringify(item.selected_decorations),
          item.special_instructions,
          item.customization_price,
          item.unit_final_price,
          item.line_total
        ]
      );
    }

    await conn.commit();

    res.status(201).json({
      orderId,
      orderNumber,
      totalAmount: totals.totalAmount,
      paymentStatus: 'Payment Pending',
      orderStatus: 'Pending',
      paymentMethod,
      branch: selectedBranch
    });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
});

// Track / Order Confirmation fetch (public by unique orderNumber)
router.get('/orders/:orderNumber', async (req, res, next) => {
  try {
    const orderNumber = String(req.params.orderNumber || '').trim().replace(/^#/, '');
    const [[order]] = await pool.query(
      `SELECT id, order_number, customer_name, customer_mobile, customer_whatsapp, customer_email,
              fulfillment_type, pickup_date, pickup_slot_label, branch_id, branch_name,
              address_house, address_street, address_landmark, address_city, address_state, address_pincode,
              google_maps_link, latitude, longitude,
              subtotal, customization_total, delivery_charge, tax_amount, total_amount,
              order_status, order_notes,
              payment_gateway, payment_method, payment_gateway_order_id, payment_transaction_id,
              payment_status, payment_verified_at,
              email_delivery_status, email_sent_at,
              created_at, updated_at
       FROM orders
       WHERE order_number = ?
       LIMIT 1`,
      [orderNumber]
    );

    if (!order) {
      return res.status(404).json({ error: 'No order found with that Order ID.' });
    }

    const [items] = await pool.query(
      'SELECT * FROM order_items WHERE order_id = ? ORDER BY id ASC',
      [order.id]
    );

    let branchWhatsapp = null;
    let branchAddress = null;
    if (order.branch_id) {
      const [[bRow]] = await pool.query('SELECT address, whatsapp_number FROM branches WHERE id = ? LIMIT 1', [order.branch_id]);
      branchWhatsapp = bRow?.whatsapp_number || null;
      branchAddress = bRow?.address || null;
    }

    res.json({
      ...order,
      branch_whatsapp: branchWhatsapp,
      branch_address: branchAddress,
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
      }))
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
