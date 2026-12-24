const express = require('express');
const { pool } = require('../config/db');
const { verifyWebhookSignature } = require('../services/paymentService');

const router = express.Router();

/**
 * Razorpay Webhook Endpoint
 * Mounted with express.raw({ type: 'application/json' }) so req.body is the EXACT raw Buffer
 * required for HMAC-SHA256 X-Razorpay-Signature verification.
 */
router.post('/razorpay', async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const signature = req.headers['x-razorpay-signature'];
    const rawBody = req.body;

    if (!Buffer.isBuffer(rawBody)) {
      return res.status(400).json({ error: 'Raw webhook body required.' });
    }

    let eventPayload;
    try {
      eventPayload = JSON.parse(rawBody.toString('utf8'));
    } catch {
      return res.status(400).json({ error: 'Invalid webhook JSON.' });
    }

    const eventType = eventPayload.event || 'unknown';
    const paymentEntity = eventPayload.payload?.payment?.entity || {};
    const refundEntity = eventPayload.payload?.refund?.entity || {};
    const gatewayOrderId = paymentEntity.order_id || null;
    const paymentId = paymentEntity.id || refundEntity.payment_id || null;
    const eventId =
      req.headers['x-razorpay-event-id'] ||
      `${eventType}_${paymentId || gatewayOrderId || Date.now()}`;

    await conn.beginTransaction();

    let order = null;
    if (gatewayOrderId) {
      const [rows] = await conn.query(
        'SELECT * FROM orders WHERE payment_gateway_order_id = ? FOR UPDATE',
        [gatewayOrderId]
      );
      order = rows[0] || null;
    } else if (paymentId) {
      const [rows] = await conn.query(
        'SELECT * FROM orders WHERE payment_transaction_id = ? FOR UPDATE',
        [paymentId]
      );
      order = rows[0] || null;
    }

    const mode = order?.payment_gateway || undefined;
    const isSignatureValid = verifyWebhookSignature(rawBody, signature, mode);

    // Deduplicate webhook events using UNIQUE gateway_event_id
    const [existingEvt] = await conn.query(
      'SELECT id FROM payment_events WHERE gateway_event_id = ? LIMIT 1',
      [eventId]
    );
    if (existingEvt.length > 0) {
      await conn.commit();
      return res.json({ status: 'already_processed' });
    }

    await conn.query(
      `INSERT INTO payment_events
        (order_id, gateway_event_id, event_type, payment_gateway_order_id, payment_transaction_id, signature_valid, payload_json)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        order?.id || null,
        eventId,
        eventType,
        gatewayOrderId,
        paymentId,
        isSignatureValid ? 1 : 0,
        JSON.stringify(eventPayload)
      ]
    );

    if (!isSignatureValid) {
      await conn.commit();
      return res.status(401).json({ error: 'Invalid webhook signature.' });
    }

    if (order) {
      if (eventType === 'payment.captured' || eventType === 'order.paid') {
        if (order.payment_status !== 'Payment Successful') {
          await conn.query(
            `UPDATE orders
             SET payment_status = 'Payment Successful',
                 order_status = CASE WHEN order_status = 'Pending' THEN 'Confirmed' ELSE order_status END,
                 payment_transaction_id = COALESCE(?, payment_transaction_id),
                 payment_method = COALESCE(?, payment_method),
                 payment_verified_at = NOW(),
                 email_delivery_status = 'skipped'
             WHERE id = ?`,
            [paymentId, paymentEntity.method || null, order.id]
          );
        }
      } else if (eventType === 'payment.failed') {
        if (order.payment_status !== 'Payment Successful' && order.payment_status !== 'Payment Failed') {
          await conn.query(
            `UPDATE orders
             SET payment_status = 'Payment Failed',
                 order_status = 'Cancelled',
                 payment_transaction_id = COALESCE(?, payment_transaction_id)
             WHERE id = ?`,
            [paymentId, order.id]
          );
          if (order.pickup_slot_id) {
            await conn.query(
              'UPDATE pickup_slots SET booked_orders = GREATEST(0, booked_orders - 1) WHERE id = ?',
              [order.pickup_slot_id]
            );
          }
        }
      } else if (eventType === 'refund.processed' || eventType === 'payment.refunded') {
        await conn.query(
          `UPDATE orders SET payment_status = 'Payment Refunded' WHERE id = ?`,
          [order.id]
        );
      }
    }

    await conn.commit();

    return res.json({ status: 'processed', event: eventType });
  } catch (err) {
    await conn.rollback();
    console.error('Webhook processing error:', err);
    return res.status(500).json({ error: 'Webhook processing failed.' });
  } finally {
    conn.release();
  }
});

module.exports = router;
