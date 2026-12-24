const express = require('express');
const { Order, Product, PickupSlot } = require('../models');
const { verifyWebhookSignature } = require('../services/paymentService');

const router = express.Router();

/**
 * Razorpay Webhook Endpoint (MongoDB)
 * Mounted BEFORE express.json() so raw Buffer is preserved for HMAC-SHA256 verification.
 */
router.post('/razorpay', async (req, res) => {
  try {
    const signature = req.headers['x-razorpay-signature'];
    const rawBody = req.body;
    if (!Buffer.isBuffer(rawBody)) {
      return res.status(400).json({ error: 'Raw webhook body required.' });
    }

    if (!verifyWebhookSignature(rawBody, signature)) {
      return res.status(401).json({ error: 'Invalid webhook signature.' });
    }

    let payload;
    try {
      payload = JSON.parse(rawBody.toString('utf8'));
    } catch {
      return res.status(400).json({ error: 'Invalid webhook JSON.' });
    }

    const eventType = payload.event || '';
    const paymentEntity = payload.payload?.payment?.entity || {};
    const refundEntity = payload.payload?.refund?.entity || {};
    const gatewayOrderId = paymentEntity.order_id || null;
    const paymentId = paymentEntity.id || refundEntity.payment_id || null;

    let order = null;
    if (gatewayOrderId) {
      order = await Order.findOne({ payment_gateway_order_id: gatewayOrderId });
    } else if (paymentId) {
      order = await Order.findOne({ payment_transaction_id: paymentId });
    }

    if (order) {
      if (eventType === 'payment.captured' || eventType === 'order.paid') {
        if (order.payment_status !== 'Payment Successful') {
          order.payment_status = 'Payment Successful';
          if (order.order_status === 'Pending') order.order_status = 'Confirmed';
          if (paymentId) order.payment_transaction_id = paymentId;
          if (paymentEntity.method) order.payment_method = paymentEntity.method;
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
      } else if (eventType === 'payment.failed') {
        if (order.payment_status !== 'Payment Successful' && order.payment_status !== 'Payment Failed') {
          order.payment_status = 'Payment Failed';
          order.order_status = 'Cancelled';
          if (paymentId) order.payment_transaction_id = paymentId;
          await order.save();
          if (order.pickup_slot_id) {
            await PickupSlot.updateOne(
              { id: order.pickup_slot_id, booked_orders: { $gt: 0 } },
              { $inc: { booked_orders: -1 } }
            );
          }
        }
      } else if (eventType === 'refund.processed' || eventType === 'payment.refunded') {
        order.payment_status = 'Payment Refunded';
        await order.save();
      }
    }

    return res.json({ status: 'processed', event: eventType });
  } catch (err) {
    console.error('Webhook processing error:', err);
    return res.status(500).json({ error: 'Webhook processing failed.' });
  }
});

module.exports = router;
