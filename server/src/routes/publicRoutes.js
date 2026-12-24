const express = require('express');
const crypto = require('crypto');
const { z } = require('zod');
const {
  nextId, Settings, Category, Product,
  CustomizationOption, Branch, PickupSlot, Order
} = require('../models');
const {
  calculateOrderTotals,
  checkOrderingWindow,
  isPincodeServiceable,
  parseServiceablePincodes
} = require('../services/pricingService');
const { isRazorpayConfigured } = require('../config/env');
const { createPaymentOrder, verifyCheckoutSignature } = require('../services/paymentService');

const router = express.Router();
const TARGET_DATE = '2026-12-31';

async function generateOrderNumber() {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const code = `kk${crypto.randomInt(1000, 9999)}`;
    const existing = await Order.exists({ order_number: code });
    if (!existing) return code;
  }
  return `kk${Date.now().toString().slice(-4)}`;
}

async function getSettings() {
  let row = await Settings.findOne({ id: 1 }).lean();
  if (!row) {
    row = (await Settings.create({ id: 1 })).toObject();
  }
  return row;
}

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

// Public settings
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
      payment_mode: isRazorpayConfigured() ? 'hybrid' : 'manual_upi',
      razorpay_configured: isRazorpayConfigured()
    });
  } catch (err) {
    next(err);
  }
});

// Categories
router.get('/categories', async (_req, res, next) => {
  try {
    const [categories, productCounts] = await Promise.all([
      Category.find({ is_active: true }).sort({ sort_order: 1, name: 1 }).lean(),
      Product.aggregate([
        { $match: { is_active: true } },
        { $group: { _id: '$category_id', cnt: { $sum: 1 } } }
      ])
    ]);
    const countMap = new Map(productCounts.map((c) => [Number(c._id), c.cnt]));
    res.json(categories.map((c) => ({ ...c, product_count: countMap.get(Number(c.id)) || 0 })));
  } catch (err) {
    next(err);
  }
});

// Products listing with filtering & search
router.get('/products', async (req, res, next) => {
  try {
    const { category, search, featured } = req.query;
    const activeCats = await Category.find({ is_active: true }).lean();
    const catMap = new Map(activeCats.map((c) => [Number(c.id), c]));

    const query = { is_active: true, category_id: { $in: [...catMap.keys()] } };
    if (category && category !== 'all') {
      const targetCat = activeCats.find((c) => c.slug === String(category));
      if (!targetCat) return res.json([]);
      query.category_id = targetCat.id;
    }
    if (featured === 'true' || featured === '1') {
      query.is_featured = true;
    }
    if (search && String(search).trim()) {
      const rx = new RegExp(String(search).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      const matchingCatIds = activeCats.filter((c) => rx.test(c.name)).map((c) => c.id);
      query.$or = [
        { name: rx },
        { short_description: rx },
        ...(matchingCatIds.length ? [{ category_id: { $in: matchingCatIds } }] : [])
      ];
    }

    const rows = await Product.find(query).lean();
    rows.sort((a, b) => {
      if (Boolean(b.is_featured) !== Boolean(a.is_featured)) return b.is_featured ? 1 : -1;
      const sortA = catMap.get(Number(a.category_id))?.sort_order ?? 99;
      const sortB = catMap.get(Number(b.category_id))?.sort_order ?? 99;
      if (sortA !== sortB) return sortA - sortB;
      return String(a.name).localeCompare(String(b.name));
    });

    res.json(
      rows.map((r) => {
        const cat = catMap.get(Number(r.category_id));
        return {
          ...r,
          category_name: cat?.name || 'Uncategorized',
          category_slug: cat?.slug || '',
          base_price: Number(r.base_price),
          is_customizable: Boolean(r.is_customizable),
          is_featured: Boolean(r.is_featured),
          is_active: Boolean(r.is_active),
          available_sizes: Array.isArray(r.available_sizes) ? r.available_sizes : []
        };
      })
    );
  } catch (err) {
    next(err);
  }
});

// Single product details + customization options
router.get('/products/:slugOrId', async (req, res, next) => {
  try {
    const key = req.params.slugOrId;
    const isId = /^\d+$/.test(key);
    const row = await Product.findOne(
      isId ? { is_active: true, id: Number(key) } : { is_active: true, slug: key }
    ).lean();

    if (!row) return res.status(404).json({ error: 'Product not found.' });

    const [cat, options] = await Promise.all([
      Category.findOne({ id: row.category_id }).lean(),
      CustomizationOption.find({ is_active: true }).sort({ option_type: 1, sort_order: 1 }).lean()
    ]);

    res.json({
      ...row,
      category_name: cat?.name || 'Uncategorized',
      category_slug: cat?.slug || '',
      base_price: Number(row.base_price),
      is_customizable: Boolean(row.is_customizable),
      is_featured: Boolean(row.is_featured),
      is_active: Boolean(row.is_active),
      available_sizes: Array.isArray(row.available_sizes) ? row.available_sizes : [],
      customization_options: groupOptions(options)
    });
  } catch (err) {
    next(err);
  }
});

// Customization options
router.get('/customization-options', async (_req, res, next) => {
  try {
    const rows = await CustomizationOption.find({ is_active: true }).sort({ option_type: 1, sort_order: 1 }).lean();
    res.json(groupOptions(rows));
  } catch (err) {
    next(err);
  }
});

// Active branches
router.get('/branches', async (_req, res, next) => {
  try {
    const rows = await Branch.find(
      { is_active: true },
      { _id: 0, id: 1, name: 1, address: 1, phone: 1, whatsapp_number: 1, upi_id: 1, payment_qr_url: 1 }
    ).sort({ id: 1 }).lean();
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

// Available pickup slots
router.get('/pickup-slots', async (_req, res, next) => {
  try {
    const rows = await PickupSlot.find({ slot_date: TARGET_DATE, is_active: true })
      .sort({ start_time: 1 })
      .lean();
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

// PIN code check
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

// Price quote preview
router.post('/quote', async (req, res, next) => {
  try {
    const settings = await getSettings();
    const fulfillmentType = req.body.fulfillmentType === 'delivery' && settings.home_delivery_enabled
      ? 'delivery'
      : 'pickup';
    const totals = await calculateOrderTotals(req.body.items || [], fulfillmentType, settings);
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
  checkoutPaymentOption: z.enum(['razorpay', 'manual_upi']).optional(),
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
        specialInstructions: z.string().max(400).optional().or(z.literal('')).nullable()
      }).optional()
    })
  ).min(1, 'Please add at least one product to your order.')
});

// Create order (Manual Shop Owner UPI / QR Code confirmation)
router.post('/orders', async (req, res, next) => {
  let reservedSlotId = null;
  try {
    const parsed = createOrderSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Invalid checkout information.',
        issues: parsed.error.issues
      });
    }
    const data = parsed.data;

    if (data.idempotencyKey) {
      const existingOrder = await Order.findOne({ idempotency_key: data.idempotencyKey }).lean();
      if (existingOrder) {
        return res.status(200).json({
          duplicate: true,
          orderNumber: existingOrder.order_number,
          orderId: existingOrder.id,
          totalAmount: Number(existingOrder.total_amount),
          paymentStatus: existingOrder.payment_status,
          orderStatus: existingOrder.order_status
        });
      }
    }

    const settings = await getSettings();
    const windowCheck = checkOrderingWindow(settings);
    if (!windowCheck.allowed) {
      return res.status(403).json({ error: windowCheck.reason });
    }

    if (data.fulfillmentType === 'delivery') {
      if (!settings.home_delivery_enabled) {
        return res.status(400).json({ error: 'Home delivery is currently disabled. Please choose Shop Pickup.' });
      }
      if (data.addressPincode) {
        const pinCheck = isPincodeServiceable(data.addressPincode, settings);
        if (!pinCheck.serviceable) {
          return res.status(400).json({ error: pinCheck.reason });
        }
      }
    }

    // Validate selected branch
    let selectedBranch = null;
    const activeBranchCount = await Branch.countDocuments({ is_active: true });
    if (activeBranchCount > 0) {
      if (!data.branchId) {
        return res.status(400).json({ error: 'Please select which branch you want to order from.' });
      }
      selectedBranch = await Branch.findOne(
        { id: data.branchId, is_active: true },
        { _id: 0, id: 1, name: 1, address: 1, whatsapp_number: 1, upi_id: 1, payment_qr_url: 1 }
      ).lean();
      if (!selectedBranch) {
        return res.status(400).json({ error: 'Selected branch is no longer available.' });
      }
    }

    // Validate totals before reserving slot
    const totals = await calculateOrderTotals(data.items, data.fulfillmentType, settings);

    // Atomically reserve a pickup slot only if capacity remains
    const slot = await PickupSlot.findOneAndUpdate(
      {
        id: data.pickupSlotId,
        slot_date: TARGET_DATE,
        is_active: true,
        $expr: { $lt: ['$booked_orders', '$max_orders'] }
      },
      { $inc: { booked_orders: 1 } },
      { new: true }
    ).lean();

    if (!slot) {
      const exists = await PickupSlot.findOne({ id: data.pickupSlotId, slot_date: TARGET_DATE }).lean();
      if (!exists || !exists.is_active) {
        return res.status(400).json({ error: 'Selected time slot is no longer available.' });
      }
      return res.status(409).json({ error: `The slot "${exists.label}" is now fully booked. Please select another slot.` });
    }
    reservedSlotId = slot.id;

    let safeMapsLink = data.googleMapsLink || null;
    if (safeMapsLink && !/^https?:\/\//i.test(safeMapsLink)) safeMapsLink = null;

    const orderNumber = await generateOrderNumber();
    const orderId = await nextId('orders');
    const useRazorpay = data.checkoutPaymentOption === 'razorpay' && isRazorpayConfigured();
    const paymentMethod = useRazorpay ? 'razorpay_online' : (data.paymentMethod || 'upi');

    let paymentOrder = null;
    if (useRazorpay) {
      paymentOrder = await createPaymentOrder({
        orderNumber,
        amountInr: totals.totalAmount,
        customer: {
          name: data.customerName,
          email: data.customerEmail || `${data.customerMobile.replace(/[^\d]/g, '')}@customer.local`,
          mobile: data.customerMobile
        }
      });
    }

    await Order.create({
      id: orderId,
      order_number: orderNumber,
      idempotency_key: data.idempotencyKey || undefined,
      customer_name: data.customerName,
      customer_mobile: data.customerMobile,
      customer_whatsapp: data.customerWhatsapp || data.customerMobile,
      customer_email: data.customerEmail || '',
      fulfillment_type: data.fulfillmentType,
      pickup_date: TARGET_DATE,
      pickup_slot_id: slot.id,
      pickup_slot_label: slot.label,
      branch_id: selectedBranch?.id || null,
      branch_name: selectedBranch?.name || null,
      address_house: data.addressHouse || '',
      address_street: data.addressStreet || '',
      address_landmark: data.addressLandmark || null,
      address_city: data.addressCity || '',
      address_state: data.addressState || '',
      address_pincode: data.addressPincode || '',
      google_maps_link: safeMapsLink,
      latitude: data.latitude ?? null,
      longitude: data.longitude ?? null,
      subtotal: totals.subtotal,
      customization_total: totals.customizationTotal,
      delivery_charge: totals.deliveryCharge,
      tax_amount: totals.taxAmount,
      total_amount: totals.totalAmount,
      order_status: 'Pending',
      order_notes: data.orderNotes || null,
      payment_gateway: useRazorpay ? 'razorpay' : 'manual_upi',
      payment_gateway_order_id: useRazorpay ? paymentOrder.gatewayOrderId : null,
      payment_method: paymentMethod,
      payment_status: 'Payment Pending',
      email_delivery_status: 'skipped',
      items: totals.items
    });

    res.status(201).json({
      orderId,
      orderNumber,
      totalAmount: totals.totalAmount,
      paymentStatus: 'Payment Pending',
      orderStatus: 'Pending',
      mode: useRazorpay ? 'razorpay' : 'manual_upi',
      paymentMethod,
      branch: selectedBranch,
      payment: paymentOrder
    });
  } catch (err) {
    if (reservedSlotId) {
      await PickupSlot.updateOne(
        { id: reservedSlotId, booked_orders: { $gt: 0 } },
        { $inc: { booked_orders: -1 } }
      ).catch(() => {});
    }
    next(err);
  }
});

// Strict Razorpay HMAC-SHA256 verification -> auto-confirms order & marks PAID
router.post('/payments/verify', async (req, res, next) => {
  try {
    const {
      orderNumber,
      razorpay_order_id: gatewayOrderId,
      razorpay_payment_id: paymentId,
      razorpay_signature: signature
    } = req.body;

    if (!orderNumber || !gatewayOrderId || !paymentId || !signature) {
      return res.status(400).json({ error: 'Missing required payment verification fields.' });
    }

    const order = await Order.findOne({ order_number: String(orderNumber).replace(/^#/, ''), payment_gateway_order_id: gatewayOrderId });
    if (!order) {
      return res.status(404).json({ error: 'Order or payment session not found.' });
    }

    if (order.payment_status === 'Payment Successful') {
      return res.json({
        verified: true,
        alreadyProcessed: true,
        orderNumber: order.order_number,
        paymentStatus: order.payment_status,
        orderStatus: order.order_status
      });
    }

    const isValid = verifyCheckoutSignature({ gatewayOrderId, paymentId, signature });
    if (!isValid) {
      return res.status(400).json({
        verified: false,
        error: 'Payment signature verification failed. Order remains unconfirmed.'
      });
    }

    order.payment_status = 'Payment Successful';
    order.order_status = 'Confirmed';
    order.payment_transaction_id = paymentId;
    order.payment_method = 'razorpay_online';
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

    res.json({
      verified: true,
      orderNumber: order.order_number,
      paymentStatus: 'Payment Successful',
      orderStatus: 'Confirmed',
      transactionId: paymentId
    });
  } catch (err) {
    next(err);
  }
});

// Mark failed/dismissed Razorpay payment and release reserved Dec 31 slot
router.post('/payments/mark-failed', async (req, res, next) => {
  try {
    const orderNumber = String(req.body.orderNumber || '').replace(/^#/, '');
    if (!orderNumber) return res.status(400).json({ error: 'Order number is required.' });

    const order = await Order.findOne({ order_number: orderNumber });
    if (!order) return res.status(404).json({ error: 'Order not found.' });
    if (order.payment_status === 'Payment Successful') {
      return res.status(409).json({ error: 'Cannot mark a verified paid order as failed.' });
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

    res.json({ ok: true, paymentStatus: 'Payment Failed' });
  } catch (err) {
    next(err);
  }
});

// Track / Order Confirmation fetch (strips leading #)
router.get('/orders/:orderNumber', async (req, res, next) => {
  try {
    const orderNumber = String(req.params.orderNumber || '').trim().replace(/^#/, '');
    const order = await Order.findOne({ order_number: orderNumber }, { _id: 0, idempotency_key: 0 }).lean();
    if (!order) return res.status(404).json({ error: 'No order found with that Order ID.' });

    let branchWhatsapp = null;
    let branchAddress = null;
    let branchUpiId = null;
    let branchQrUrl = null;
    if (order.branch_id) {
      const bRow = await Branch.findOne(
        { id: order.branch_id },
        { _id: 0, address: 1, whatsapp_number: 1, upi_id: 1, payment_qr_url: 1 }
      ).lean();
      branchWhatsapp = bRow?.whatsapp_number || null;
      branchAddress = bRow?.address || null;
      branchUpiId = bRow?.upi_id || null;
      branchQrUrl = bRow?.payment_qr_url || null;
    }

    res.json({
      ...order,
      branch_whatsapp: branchWhatsapp,
      branch_address: branchAddress,
      branch_upi_id: branchUpiId,
      branch_qr_url: branchQrUrl,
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
      }))
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
