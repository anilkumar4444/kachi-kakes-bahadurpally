const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { z } = require('zod');
const {
  nextId, Admin, Settings, Category, Product,
  CustomizationOption, Branch, PickupSlot, Order
} = require('../models');
const { env } = require('../config/env');
const { requireAdmin } = require('../middleware/auth');
const { uploadImage } = require('../middleware/upload');

const router = express.Router();

function slugify(str) {
  return String(str || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function normalizeWaDigits(raw) {
  const digits = String(raw || '').replace(/[^\d]/g, '');
  if (!digits) return '';
  return digits.length === 10 ? `91${digits}` : digits;
}

async function buildOrderWhatsAppLinks(orderId) {
  const order = await Order.findOne({ id: Number(orderId) }).lean();
  if (!order) return { customerWhatsappUrl: null, ownerWhatsappUrl: null, ownerWhatsappNumber: null, customerWhatsappNumber: null };

  const settings = (await Settings.findOne({ id: 1 }).lean()) || {};
  const branch = order.branch_id ? await Branch.findOne({ id: order.branch_id }).lean() : null;

  const symbol = settings.currency_symbol || '₹';
  const orderCode = `#${String(order.order_number).replace(/^#/, '')}`;
  const itemLines = (order.items || [])
    .map((i) => {
      const meta = [i.selected_weight, i.selected_diet, i.selected_flavour].filter(Boolean).join(', ');
      return `• ${i.quantity}x ${i.product_name}${meta ? ` (${meta})` : ''}${i.cake_message ? ` [Msg: "${i.cake_message}"]` : ''} - ${symbol}${Number(i.line_total).toFixed(2)}`;
    })
    .join('\n');

  const branchLine = order.branch_name ? `Branch: *${order.branch_name}*` : null;
  const branchAddrLine = branch?.address ? `Branch Address: ${branch.address}` : null;

  const customerMsg = [
    `🎉 *Order Confirmed — ${settings.shop_name || 'Cake Shop'}*`,
    `Hi *${order.customer_name}*, your New Year's Eve cake payment is verified and your order is *CONFIRMED*!`,
    ``,
    `Order ID: *${orderCode}*`,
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
    `✅ *CONFIRMED & PAID ORDER — ${settings.shop_name || 'Cake Shop'}*`,
    `Order ID: *${orderCode}*`,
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

  const ownerDigits = normalizeWaDigits(branch?.whatsapp_number || settings.whatsapp_number);
  const customerDigits = normalizeWaDigits(order.customer_whatsapp || order.customer_mobile);

  return {
    ownerWhatsappNumber: branch?.whatsapp_number || settings.whatsapp_number || null,
    customerWhatsappNumber: order.customer_whatsapp || order.customer_mobile || null,
    ownerWhatsappUrl: ownerDigits ? `https://wa.me/${ownerDigits}?text=${encodeURIComponent(ownerMsg)}` : null,
    customerWhatsappUrl: customerDigits ? `https://wa.me/${customerDigits}?text=${encodeURIComponent(customerMsg)}` : null
  };
}

// ---------- Auth ----------
router.post('/login', async (req, res, next) => {
  try {
    const schema = z.object({ email: z.string().email(), password: z.string().min(1) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Please provide a valid email and password.' });

    const admin = await Admin.findOne({ email: parsed.data.email.trim().toLowerCase() });
    if (!admin || !admin.is_active) return res.status(401).json({ error: 'Invalid email or password.' });

    const match = await bcrypt.compare(parsed.data.password, admin.password_hash);
    if (!match) return res.status(401).json({ error: 'Invalid email or password.' });

    admin.last_login_at = new Date();
    await admin.save();

    const token = jwt.sign(
      { sub: admin.id, email: admin.email, role: admin.role },
      env.jwtSecret,
      { expiresIn: '24h' }
    );

    res.json({
      token,
      admin: { id: admin.id, name: admin.name, email: admin.email, role: admin.role }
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

router.post('/upload', uploadImage.single('image'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Please attach an image file.' });
  res.json({ url: `/uploads/${req.file.filename}` });
});

// ---------- Overview ----------
router.get('/overview', async (_req, res, next) => {
  try {
    const [allOrders, slots] = await Promise.all([
      Order.find({}, { _id: 0, id: 1, order_number: 1, customer_name: 1, customer_email: 1, fulfillment_type: 1, pickup_slot_label: 1, total_amount: 1, order_status: 1, payment_status: 1, email_delivery_status: 1, created_at: 1 }).sort({ created_at: -1 }).lean(),
      PickupSlot.find({ slot_date: '2026-12-31' }).sort({ start_time: 1 }).lean()
    ]);

    const stats = {
      total_orders: allOrders.length,
      total_revenue: 0,
      pending_orders: 0,
      confirmed_orders: 0,
      preparing_orders: 0,
      ready_orders: 0,
      completed_orders: 0,
      cancelled_orders: 0,
      payment_pending: 0,
      payment_successful: 0,
      payment_failed: 0,
      payment_refunded: 0,
      email_failed: 0,
      delivery_orders: 0
    };

    for (const o of allOrders) {
      if (o.payment_status === 'Payment Successful') {
        stats.total_revenue += Number(o.total_amount || 0);
        stats.payment_successful += 1;
        if (o.fulfillment_type === 'delivery') stats.delivery_orders += 1;
      } else if (o.payment_status === 'Payment Pending') stats.payment_pending += 1;
      else if (o.payment_status === 'Payment Failed') stats.payment_failed += 1;
      else if (o.payment_status === 'Payment Refunded') stats.payment_refunded += 1;

      if (o.order_status === 'Pending') stats.pending_orders += 1;
      else if (o.order_status === 'Confirmed') stats.confirmed_orders += 1;
      else if (o.order_status === 'Preparing') stats.preparing_orders += 1;
      else if (o.order_status === 'Ready for Pickup') stats.ready_orders += 1;
      else if (o.order_status === 'Completed') stats.completed_orders += 1;
      else if (o.order_status === 'Cancelled') stats.cancelled_orders += 1;
    }

    res.json({
      stats,
      integrations: { payment_mode: 'manual_upi' },
      recent_orders: allOrders.slice(0, 8).map((o) => ({ ...o, total_amount: Number(o.total_amount) })),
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
    const match = {};

    if (status === 'active') match.order_status = { $ne: 'Cancelled' };
    else if (status && status !== 'all') match.order_status = String(status);

    if (paymentStatus && paymentStatus !== 'all') match.payment_status = String(paymentStatus);
    if (slotId && slotId !== 'all' && /^\d+$/.test(String(slotId))) match.pickup_slot_id = Number(slotId);
    if (branchId && branchId !== 'all' && /^\d+$/.test(String(branchId))) match.branch_id = Number(branchId);

    const [orders, categories, products, slots, branches] = await Promise.all([
      Order.find(match).lean(),
      Category.find().lean(),
      Product.find().lean(),
      PickupSlot.find({ slot_date: '2026-12-31' }).sort({ start_time: 1 }).lean(),
      Branch.find().sort({ id: 1 }).lean()
    ]);

    const catMap = new Map(categories.map((c) => [Number(c.id), c]));
    const prodMap = new Map(products.map((p) => [Number(p.id), p]));

    const catAgg = new Map();
    const prodAgg = new Map();
    let totalQty = 0;
    let totalRevenue = 0;

    for (const o of orders) {
      for (const item of o.items || []) {
        const prod = item.product_id ? prodMap.get(Number(item.product_id)) : null;
        const catId = Number(prod?.category_id ?? item.category_id ?? 0);
        const catObj = catMap.get(catId);
        const catName = catObj?.name || item.category_name || 'Uncategorized';
        const qty = Number(item.quantity || 0);
        const line = Number(item.line_total || 0);

        totalQty += qty;
        totalRevenue += line;

        if (!catAgg.has(catId)) {
          catAgg.set(catId, {
            category_id: catId,
            category_name: catName,
            image_url: catObj?.image_url || null,
            total_qty: 0,
            order_ids: new Set(),
            pending_qty: 0,
            confirmed_qty: 0,
            preparing_qty: 0,
            ready_qty: 0,
            completed_qty: 0,
            total_revenue: 0
          });
        }
        const cEntry = catAgg.get(catId);
        cEntry.total_qty += qty;
        cEntry.order_ids.add(o.id);
        cEntry.total_revenue += line;
        if (o.order_status === 'Pending') cEntry.pending_qty += qty;
        else if (o.order_status === 'Confirmed') cEntry.confirmed_qty += qty;
        else if (o.order_status === 'Preparing') cEntry.preparing_qty += qty;
        else if (o.order_status === 'Ready for Pickup') cEntry.ready_qty += qty;
        else if (o.order_status === 'Completed') cEntry.completed_qty += qty;

        const w = item.selected_weight || 'Standard';
        const d = item.selected_diet || 'Standard';
        const pKey = `${catId}|${item.product_name}|${w}|${d}`;
        if (!prodAgg.has(pKey)) {
          prodAgg.set(pKey, {
            category_id: catId,
            category_name: catName,
            product_name: item.product_name,
            selected_weight: w,
            selected_diet: d,
            total_qty: 0,
            order_ids: new Set(),
            total_revenue: 0
          });
        }
        const pEntry = prodAgg.get(pKey);
        pEntry.total_qty += qty;
        pEntry.order_ids.add(o.id);
        pEntry.total_revenue += line;
      }
    }

    const by_category = [...catAgg.values()]
      .map(({ order_ids, ...rest }) => ({ ...rest, order_count: order_ids.size }))
      .sort((a, b) => b.total_qty - a.total_qty || a.category_name.localeCompare(b.category_name));

    const by_product = [...prodAgg.values()]
      .map(({ order_ids, ...rest }) => ({ ...rest, order_count: order_ids.size }))
      .sort((a, b) => a.category_name.localeCompare(b.category_name) || b.total_qty - a.total_qty);

    res.json({
      totals: {
        total_qty: totalQty,
        total_orders: orders.length,
        total_revenue: totalRevenue,
        categories_count: by_category.length
      },
      by_category,
      by_product,
      slots: slots.map((s) => ({ id: s.id, label: s.label })),
      branches: branches.map((b) => ({ id: b.id, name: b.name }))
    });
  } catch (err) {
    next(err);
  }
});

// ---------- Branches CRUD ----------
router.get('/branches', async (_req, res, next) => {
  try {
    const [branches, counts] = await Promise.all([
      Branch.find().sort({ id: 1 }).lean(),
      Order.aggregate([{ $match: { branch_id: { $ne: null } } }, { $group: { _id: '$branch_id', cnt: { $sum: 1 } } }])
    ]);
    const countMap = new Map(counts.map((c) => [Number(c._id), c.cnt]));
    res.json(branches.map((b) => ({ ...b, is_active: Boolean(b.is_active), order_count: countMap.get(Number(b.id)) || 0 })));
  } catch (err) {
    next(err);
  }
});

router.post('/branches', async (req, res, next) => {
  try {
    const { name, address, phone, whatsapp_number, upi_id, payment_qr_url, is_active = true } = req.body;
    if (!name || !String(name).trim()) return res.status(400).json({ error: 'Branch name is required.' });
    const id = await nextId('branches');
    await Branch.create({
      id,
      name: String(name).trim(),
      address: address ? String(address).trim() : null,
      phone: phone ? String(phone).trim() : null,
      whatsapp_number: whatsapp_number ? String(whatsapp_number).trim() : null,
      upi_id: upi_id ? String(upi_id).trim() : null,
      payment_qr_url: payment_qr_url ? String(payment_qr_url).trim() : null,
      is_active: Boolean(is_active)
    });
    res.status(201).json({ id, name: String(name).trim() });
  } catch (err) {
    next(err);
  }
});

router.put('/branches/:id', async (req, res, next) => {
  try {
    const { name, address, phone, whatsapp_number, upi_id, payment_qr_url, is_active = true } = req.body;
    if (!name || !String(name).trim()) return res.status(400).json({ error: 'Branch name is required.' });
    await Branch.updateOne(
      { id: Number(req.params.id) },
      {
        $set: {
          name: String(name).trim(),
          address: address ? String(address).trim() : null,
          phone: phone ? String(phone).trim() : null,
          whatsapp_number: whatsapp_number ? String(whatsapp_number).trim() : null,
          upi_id: upi_id ? String(upi_id).trim() : null,
          payment_qr_url: payment_qr_url ? String(payment_qr_url).trim() : null,
          is_active: Boolean(is_active)
        }
      }
    );
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.delete('/branches/:id', async (req, res, next) => {
  try {
    await Branch.deleteOne({ id: Number(req.params.id) });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// ---------- Orders Management ----------
router.get('/orders', async (req, res, next) => {
  try {
    const { search, status, paymentStatus, fulfillment, branchId } = req.query;
    const query = {};
    if (search && String(search).trim()) {
      const clean = String(search).trim().replace(/^#/, '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const rx = new RegExp(clean, 'i');
      query.$or = [
        { order_number: rx },
        { customer_name: rx },
        { customer_email: rx },
        { customer_mobile: rx },
        { branch_name: rx }
      ];
    }
    if (status && status !== 'all') query.order_status = String(status);
    if (paymentStatus && paymentStatus !== 'all') query.payment_status = String(paymentStatus);
    if (fulfillment && fulfillment !== 'all') query.fulfillment_type = String(fulfillment);
    if (branchId && branchId !== 'all' && /^\d+$/.test(String(branchId))) query.branch_id = Number(branchId);

    const orders = await Order.find(query).sort({ created_at: -1 }).limit(200).lean();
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
    const order = await Order.findOne({ id: orderId }).lean();
    if (!order) return res.status(404).json({ error: 'Order not found.' });

    const whatsapp = await buildOrderWhatsAppLinks(orderId);
    res.json({
      ...order,
      subtotal: Number(order.subtotal),
      customization_total: Number(order.customization_total),
      delivery_charge: Number(order.delivery_charge),
      tax_amount: Number(order.tax_amount),
      total_amount: Number(order.total_amount),
      items: (order.items || []).map((item) => ({
        ...item,
        unit_base_price: Number(item.unit_base_price),
        customization_price: Number(item.customization_price),
        unit_final_price: Number(item.unit_final_price),
        line_total: Number(item.line_total),
        selected_decorations: Array.isArray(item.selected_decorations) ? item.selected_decorations : []
      })),
      payment_events: [],
      email_logs: [],
      whatsapp
    });
  } catch (err) {
    next(err);
  }
});

const ALLOWED_ORDER_STATUSES = ['Pending', 'Confirmed', 'Preparing', 'Ready for Pickup', 'Completed', 'Cancelled'];
const ALLOWED_PAYMENT_STATUSES = ['Payment Pending', 'Payment Successful', 'Payment Failed', 'Payment Refunded'];

router.patch('/orders/:id/status', async (req, res, next) => {
  try {
    const orderId = Number(req.params.id);
    const { orderStatus } = req.body;
    if (!ALLOWED_ORDER_STATUSES.includes(orderStatus)) {
      return res.status(400).json({ error: 'Invalid order status.' });
    }

    const order = await Order.findOne({ id: orderId });
    if (!order) return res.status(404).json({ error: 'Order not found.' });

    if (orderStatus === 'Cancelled' && order.order_status !== 'Cancelled' && order.pickup_slot_id) {
      await PickupSlot.updateOne(
        { id: order.pickup_slot_id, booked_orders: { $gt: 0 } },
        { $inc: { booked_orders: -1 } }
      );
    }

    order.order_status = orderStatus;
    await order.save();
    res.json({ ok: true, orderStatus });
  } catch (err) {
    next(err);
  }
});

router.post('/orders/:id/verify-payment', async (req, res, next) => {
  try {
    const orderId = Number(req.params.id);
    const { action } = req.body;
    if (!['approve', 'reject'].includes(action)) {
      return res.status(400).json({ error: 'Action must be "approve" or "reject".' });
    }

    const order = await Order.findOne({ id: orderId });
    if (!order) return res.status(404).json({ error: 'Order not found.' });

    if (action === 'approve') {
      if (order.payment_status !== 'Payment Successful') {
        order.payment_status = 'Payment Successful';
        order.order_status = 'Confirmed';
        order.payment_verified_at = new Date();
        await order.save();

        for (const item of order.items || []) {
          if (item.product_id) {
            const p = await Product.findOne({ id: item.product_id });
            if (p) {
              p.available_stock = Math.max(0, Number(p.available_stock) - Number(item.quantity));
              p.availability_status = p.available_stock === 0 ? 'sold_out' : p.available_stock <= 5 ? 'low_stock' : 'available';
              await p.save();
            }
          }
        }
      }

      const whatsapp = await buildOrderWhatsAppLinks(orderId);
      return res.json({
        ok: true,
        paymentStatus: 'Payment Successful',
        orderStatus: 'Confirmed',
        notificationChannel: 'whatsapp',
        whatsapp
      });
    }

    if (order.payment_status === 'Payment Successful') {
      return res.status(400).json({ error: 'Cannot reject an already approved payment. Mark it as refunded instead.' });
    }

    if (order.payment_status !== 'Payment Failed') {
      order.payment_status = 'Payment Failed';
      order.order_status = 'Cancelled';
      await order.save();
      if (order.pickup_slot_id) {
        await PickupSlot.updateOne(
          { id: order.pickup_slot_id, booked_orders: { $gt: 0 } },
          { $inc: { booked_orders: -1 } }
        );
      }
    }

    res.json({ ok: true, paymentStatus: 'Payment Failed', orderStatus: 'Cancelled', notificationChannel: 'whatsapp' });
  } catch (err) {
    next(err);
  }
});

router.patch('/orders/:id/payment-status', async (req, res, next) => {
  try {
    const orderId = Number(req.params.id);
    const { paymentStatus } = req.body;
    if (!ALLOWED_PAYMENT_STATUSES.includes(paymentStatus)) {
      return res.status(400).json({ error: 'Invalid payment status.' });
    }
    const order = await Order.findOne({ id: orderId });
    if (!order) return res.status(404).json({ error: 'Order not found.' });
    order.payment_status = paymentStatus;
    if (paymentStatus === 'Payment Successful' && !order.payment_verified_at) {
      order.payment_verified_at = new Date();
    }
    await order.save();
    res.json({ ok: true, paymentStatus });
  } catch (err) {
    next(err);
  }
});

// ---------- Categories CRUD ----------
router.get('/categories', async (_req, res, next) => {
  try {
    const [cats, counts] = await Promise.all([
      Category.find().sort({ sort_order: 1, name: 1 }).lean(),
      Product.aggregate([{ $group: { _id: '$category_id', cnt: { $sum: 1 } } }])
    ]);
    const countMap = new Map(counts.map((c) => [Number(c._id), c.cnt]));
    res.json(cats.map((c) => ({ ...c, product_count: countMap.get(Number(c.id)) || 0 })));
  } catch (err) {
    next(err);
  }
});

router.post('/categories', async (req, res, next) => {
  try {
    const { name, description, image_url, sort_order = 0, is_active = true } = req.body;
    if (!name || !String(name).trim()) return res.status(400).json({ error: 'Category name is required.' });
    const id = await nextId('categories');
    const slug = slugify(name);
    await Category.create({ id, name: String(name).trim(), slug, description: description || null, image_url: image_url || null, sort_order: Number(sort_order), is_active: Boolean(is_active) });
    res.status(201).json({ id, name, slug });
  } catch (err) {
    next(err);
  }
});

router.put('/categories/:id', async (req, res, next) => {
  try {
    const { name, description, image_url, sort_order = 0, is_active = true } = req.body;
    if (!name || !String(name).trim()) return res.status(400).json({ error: 'Category name is required.' });
    await Category.updateOne(
      { id: Number(req.params.id) },
      { $set: { name: String(name).trim(), slug: slugify(name), description: description || null, image_url: image_url || null, sort_order: Number(sort_order), is_active: Boolean(is_active) } }
    );
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.delete('/categories/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const cnt = await Product.countDocuments({ category_id: id });
    if (cnt > 0) return res.status(400).json({ error: 'Cannot delete a category that still contains products. Move or delete products first.' });
    await Category.deleteOne({ id });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// ---------- Products CRUD ----------
router.get('/products', async (_req, res, next) => {
  try {
    const [products, cats] = await Promise.all([
      Product.find().sort({ name: 1 }).lean(),
      Category.find().lean()
    ]);
    const catMap = new Map(cats.map((c) => [Number(c.id), c]));
    products.sort((a, b) => ((catMap.get(Number(a.category_id))?.sort_order ?? 99) - (catMap.get(Number(b.category_id))?.sort_order ?? 99)) || String(a.name).localeCompare(String(b.name)));
    res.json(
      products.map((r) => ({
        ...r,
        category_name: catMap.get(Number(r.category_id))?.name || 'Uncategorized',
        base_price: Number(r.base_price),
        is_customizable: Boolean(r.is_customizable),
        is_featured: Boolean(r.is_featured),
        is_active: Boolean(r.is_active),
        available_sizes: Array.isArray(r.available_sizes) ? r.available_sizes : []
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
    const id = await nextId('products');
    const slug = `${slugify(name)}-${Date.now().toString(36).slice(-4)}`;
    const sizesArr = Array.isArray(available_sizes)
      ? available_sizes
      : String(available_sizes).split(',').map((s) => s.trim()).filter(Boolean);

    await Product.create({
      id,
      category_id: Number(category_id),
      name: String(name).trim(),
      slug,
      short_description: short_description || null,
      description: description || null,
      base_price: Number(base_price),
      image_url: image_url || null,
      unit_label,
      is_customizable: Boolean(is_customizable),
      available_sizes: sizesArr,
      available_stock: Number(available_stock),
      availability_status,
      is_featured: Boolean(is_featured),
      is_active: Boolean(is_active)
    });
    res.status(201).json({ id, slug });
  } catch (err) {
    next(err);
  }
});

router.put('/products/:id', async (req, res, next) => {
  try {
    const {
      category_id, name, short_description, description, base_price,
      image_url, unit_label = '0.5 KG', is_customizable = true,
      available_sizes = [], available_stock = 0, availability_status = 'available',
      is_featured = false, is_active = true
    } = req.body;
    const sizesArr = Array.isArray(available_sizes)
      ? available_sizes
      : String(available_sizes).split(',').map((s) => s.trim()).filter(Boolean);

    await Product.updateOne(
      { id: Number(req.params.id) },
      {
        $set: {
          category_id: Number(category_id),
          name: String(name).trim(),
          short_description: short_description || null,
          description: description || null,
          base_price: Number(base_price),
          image_url: image_url || null,
          unit_label,
          is_customizable: Boolean(is_customizable),
          available_sizes: sizesArr,
          available_stock: Number(available_stock),
          availability_status,
          is_featured: Boolean(is_featured),
          is_active: Boolean(is_active)
        }
      }
    );
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.delete('/products/:id', async (req, res, next) => {
  try {
    await Product.deleteOne({ id: Number(req.params.id) });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// ---------- Customization Options CRUD ----------
router.get('/customization-options', async (_req, res, next) => {
  try {
    const rows = await CustomizationOption.find().sort({ option_type: 1, sort_order: 1 }).lean();
    res.json(rows.map((r) => ({ ...r, price_delta: Number(r.price_delta), price_multiplier: Number(r.price_multiplier), is_default: Boolean(r.is_default), is_active: Boolean(r.is_active) })));
  } catch (err) {
    next(err);
  }
});

router.post('/customization-options', async (req, res, next) => {
  try {
    const { option_type, label, price_delta = 0, price_multiplier = 1, is_active = true, sort_order = 0 } = req.body;
    const id = await nextId('customization_options');
    await CustomizationOption.create({ id, option_type, label: String(label).trim(), price_delta: Number(price_delta), price_multiplier: Number(price_multiplier), is_active: Boolean(is_active), sort_order: Number(sort_order) });
    res.status(201).json({ id });
  } catch (err) {
    next(err);
  }
});

router.put('/customization-options/:id', async (req, res, next) => {
  try {
    const { label, price_delta = 0, price_multiplier = 1, is_active = true, sort_order = 0 } = req.body;
    await CustomizationOption.updateOne(
      { id: Number(req.params.id) },
      { $set: { label: String(label).trim(), price_delta: Number(price_delta), price_multiplier: Number(price_multiplier), is_active: Boolean(is_active), sort_order: Number(sort_order) } }
    );
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.delete('/customization-options/:id', async (req, res, next) => {
  try {
    await CustomizationOption.deleteOne({ id: Number(req.params.id) });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// ---------- Pickup Slots CRUD ----------
router.get('/pickup-slots', async (_req, res, next) => {
  try {
    const rows = await PickupSlot.find({ slot_date: '2026-12-31' }).sort({ start_time: 1 }).lean();
    res.json(rows.map((s) => ({ ...s, is_active: Boolean(s.is_active) })));
  } catch (err) {
    next(err);
  }
});

router.post('/pickup-slots', async (req, res, next) => {
  try {
    const { start_time, end_time, label, max_orders = 15, is_active = true } = req.body;
    if (!start_time || !end_time || !label) return res.status(400).json({ error: 'Start time, end time, and label are required.' });
    const id = await nextId('pickup_slots');
    await PickupSlot.create({ id, slot_date: '2026-12-31', start_time, end_time, label: String(label).trim(), max_orders: Number(max_orders), booked_orders: 0, is_active: Boolean(is_active) });
    res.status(201).json({ id });
  } catch (err) {
    next(err);
  }
});

router.put('/pickup-slots/:id', async (req, res, next) => {
  try {
    const { start_time, end_time, label, max_orders, is_active } = req.body;
    await PickupSlot.updateOne(
      { id: Number(req.params.id) },
      { $set: { start_time, end_time, label: String(label).trim(), max_orders: Number(max_orders), is_active: Boolean(is_active) } }
    );
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.delete('/pickup-slots/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const slot = await PickupSlot.findOne({ id }).lean();
    if (slot && Number(slot.booked_orders) > 0) return res.status(400).json({ error: 'Cannot delete a slot that has booked orders. Disable it instead.' });
    await PickupSlot.deleteOne({ id });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// ---------- Settings ----------
router.get('/settings', async (_req, res, next) => {
  try {
    let settings = await Settings.findOne({ id: 1 }).lean();
    if (!settings) settings = (await Settings.create({ id: 1 })).toObject();
    res.json({
      ...settings,
      online_ordering_enabled: Boolean(settings.online_ordering_enabled),
      home_delivery_enabled: Boolean(settings.home_delivery_enabled),
      delivery_charge: Number(settings.delivery_charge),
      free_delivery_threshold: Number(settings.free_delivery_threshold),
      tax_rate_percent: Number(settings.tax_rate_percent),
      integrations: { payment_mode: 'manual_upi' }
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

    await Settings.updateOne(
      { id: 1 },
      {
        $set: {
          shop_name,
          tagline,
          logo_url: logo_url || null,
          shop_address,
          shop_city,
          shop_state,
          shop_pincode,
          shop_lat: shop_lat || null,
          shop_lng: shop_lng || null,
          contact_phone,
          whatsapp_number,
          contact_email,
          preorder_open_at,
          preorder_close_at,
          min_order_qty: Number(min_order_qty || 1),
          max_order_qty: Number(max_order_qty || 10),
          online_ordering_enabled: Boolean(online_ordering_enabled),
          home_delivery_enabled: Boolean(home_delivery_enabled),
          delivery_charge: Number(delivery_charge || 0),
          free_delivery_threshold: Number(free_delivery_threshold || 0),
          serviceable_pincodes: serviceable_pincodes || '',
          tax_rate_percent: Number(tax_rate_percent || 0),
          upi_id: upi_id ? String(upi_id).trim() : '',
          payment_qr_url: payment_qr_url ? String(payment_qr_url).trim() : ''
        }
      },
      { upsert: true }
    );
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
