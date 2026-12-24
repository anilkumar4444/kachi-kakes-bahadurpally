const crypto = require('crypto');
const Razorpay = require('razorpay');
const { env, isRazorpayConfigured } = require('../config/env');

let razorpayInstance = null;

function getRazorpayClient() {
  if (!isRazorpayConfigured()) return null;
  if (!razorpayInstance) {
    razorpayInstance = new Razorpay({
      key_id: env.payment.keyId,
      key_secret: env.payment.keySecret
    });
  }
  return razorpayInstance;
}

function getActiveGatewayMode() {
  return isRazorpayConfigured() ? 'razorpay' : 'unconfigured';
}

function safeCompareHex(a, b) {
  if (!a || !b) return false;
  const bufA = Buffer.from(String(a), 'utf8');
  const bufB = Buffer.from(String(b), 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Creates a live/test payment order on Razorpay.
 * Requires valid RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in server/.env.
 */
async function createPaymentOrder({ orderNumber, amountInr, customer }) {
  if (!isRazorpayConfigured()) {
    const err = new Error(
      'Razorpay is not configured yet. Please add your RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in server/.env and restart the backend server.'
    );
    err.status = 503;
    throw err;
  }

  const amountPaise = Math.round(Number(amountInr) * 100);
  const client = getRazorpayClient();
  const rzpOrder = await client.orders.create({
    amount: amountPaise,
    currency: 'INR',
    receipt: orderNumber,
    notes: {
      order_number: orderNumber,
      customer_name: customer.name,
      customer_email: customer.email,
      event: 'NYE_2026_PREORDER'
    }
  });

  return {
    gateway: 'razorpay',
    gatewayOrderId: rzpOrder.id,
    amount: rzpOrder.amount,
    currency: rzpOrder.currency,
    keyId: env.payment.keyId
  };
}

/**
 * Computes HMAC-SHA256 signature matching Razorpay's specification:
 * HMAC_SHA256(razorpay_order_id + "|" + razorpay_payment_id, key_secret)
 */
function signCheckoutPayload(gatewayOrderId, paymentId) {
  if (!env.payment.keySecret) return '';
  return crypto
    .createHmac('sha256', env.payment.keySecret)
    .update(`${gatewayOrderId}|${paymentId}`)
    .digest('hex');
}

function verifyCheckoutSignature({ gatewayOrderId, paymentId, signature }) {
  if (!isRazorpayConfigured() || !gatewayOrderId || !paymentId || !signature) return false;
  const expected = signCheckoutPayload(gatewayOrderId, paymentId);
  return safeCompareHex(expected, signature);
}

/**
 * Verifies X-Razorpay-Signature against the raw HTTP request body buffer.
 */
function verifyWebhookSignature(rawBodyBuffer, receivedSignature) {
  const secret = env.payment.webhookSecret;
  if (!secret || secret.includes('your_razorpay') || !rawBodyBuffer || !receivedSignature) return false;
  const expected = crypto
    .createHmac('sha256', secret)
    .update(rawBodyBuffer)
    .digest('hex');
  return safeCompareHex(expected, receivedSignature);
}

module.exports = {
  getActiveGatewayMode,
  createPaymentOrder,
  signCheckoutPayload,
  verifyCheckoutSignature,
  verifyWebhookSignature
};
