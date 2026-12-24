const nodemailer = require('nodemailer');
const { env, isSmtpConfigured } = require('../config/env');
const { pool } = require('../config/db');

let transporter = null;

function getTransporter() {
  if (!isSmtpConfigured()) return null;
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: env.smtp.host,
      port: env.smtp.port,
      secure: env.smtp.secure,
      auth: {
        user: env.smtp.user,
        pass: env.smtp.pass
      }
    });
  }
  return transporter;
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function formatMoney(amount, symbol = '₹') {
  return `${symbol}${Number(amount || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })}`;
}

function buildItemsTableHtml(items, symbol) {
  return items
    .map((item) => {
      const decs = Array.isArray(item.selected_decorations)
        ? item.selected_decorations
        : (() => {
            try { return JSON.parse(item.selected_decorations || '[]'); } catch { return []; }
          })();

      const details = [
        item.selected_weight ? `Weight/Size: ${escapeHtml(item.selected_weight)}` : null,
        item.selected_flavour ? `Flavour: ${escapeHtml(item.selected_flavour)}` : null,
        item.selected_diet ? `Preference: ${escapeHtml(item.selected_diet)}` : null,
        item.selected_cream ? `Cream: ${escapeHtml(item.selected_cream)}` : null,
        item.cake_message ? `Message: "${escapeHtml(item.cake_message)}"` : null,
        decs.length ? `Decorations: ${escapeHtml(decs.join(', '))}` : null,
        item.special_instructions ? `Note: ${escapeHtml(item.special_instructions)}` : null
      ].filter(Boolean);

      return `
        <tr>
          <td style="padding:14px 12px;border-bottom:1px solid #EFE4D8;vertical-align:top;">
            <div style="font-weight:700;color:#3B2318;font-size:14px;">${escapeHtml(item.product_name)}</div>
            ${details.length ? `<div style="margin-top:4px;font-size:12px;color:#7A5A49;line-height:1.5;">${details.join(' &bull; ')}</div>` : ''}
          </td>
          <td style="padding:14px 12px;border-bottom:1px solid #EFE4D8;text-align:center;color:#3B2318;font-size:14px;">${item.quantity}</td>
          <td style="padding:14px 12px;border-bottom:1px solid #EFE4D8;text-align:right;color:#3B2318;font-weight:600;font-size:14px;">${formatMoney(item.line_total, symbol)}</td>
        </tr>`;
    })
    .join('');
}

function buildEmailWrapper({ shopName, shopTagline, heading, preheader, bodyHtml, settings }) {
  const fullAddress = [settings.shop_address, settings.shop_city, settings.shop_state, settings.shop_pincode]
    .filter(Boolean)
    .join(', ');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1.0" />
  <title>${escapeHtml(heading)}</title>
</head>
<body style="margin:0;padding:0;background:#F7EFE7;font-family:'Segoe UI',Arial,sans-serif;color:#3B2318;">
  <span style="display:none;max-height:0;overflow:hidden;">${escapeHtml(preheader)}</span>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#F7EFE7;padding:32px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="620" cellspacing="0" cellpadding="0" style="max-width:620px;width:100%;background:#FFFFFF;border-radius:18px;overflow:hidden;border:1px solid #EBDCCB;box-shadow:0 12px 36px rgba(59,35,24,0.08);">
          <tr>
            <td style="background:linear-gradient(135deg,#3B2318 0%,#5A3525 100%);padding:30px 32px;text-align:center;border-bottom:4px solid #C89B3C;">
              <div style="font-size:11px;letter-spacing:3px;text-transform:uppercase;color:#F3D89A;font-weight:700;">New Year's Eve 2026</div>
              <div style="font-family:Georgia,serif;font-size:28px;color:#FFF9F2;font-weight:700;margin-top:6px;">${escapeHtml(shopName)}</div>
              <div style="font-size:13px;color:#F6D7DC;margin-top:4px;">${escapeHtml(shopTagline)}</div>
            </td>
          </tr>
          <tr>
            <td style="padding:32px;">
              ${bodyHtml}
            </td>
          </tr>
          <tr>
            <td style="background:#FFF8F0;padding:24px 32px;border-top:1px solid #EFE4D8;text-align:center;font-size:12px;color:#7A5A49;line-height:1.7;">
              <div style="font-weight:700;color:#3B2318;font-size:13px;">${escapeHtml(shopName)}</div>
              <div>${escapeHtml(fullAddress)}</div>
              <div>Phone: ${escapeHtml(settings.contact_phone)} &bull; Email: ${escapeHtml(settings.contact_email)}</div>
              <div style="margin-top:8px;color:#A68A7B;">Thank you for celebrating December 31, 2026 with us!</div>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

async function fetchOrderContext(orderId) {
  const [[order]] = await pool.query('SELECT * FROM orders WHERE id = ? LIMIT 1', [orderId]);
  if (!order) return null;
  const [items] = await pool.query('SELECT * FROM order_items WHERE order_id = ? ORDER BY id ASC', [orderId]);
  const [[settings]] = await pool.query('SELECT * FROM settings WHERE id = 1 LIMIT 1');
  return { order, items, settings };
}

async function deliverAndLogEmail({ order, emailType, subject, html, settings, markConfirmation = false }) {
  const mailTransporter = getTransporter();
  let status = 'sent';
  let providerMessageId = null;
  let errorMessage = null;

  try {
    if (mailTransporter) {
      const info = await mailTransporter.sendMail({
        from: env.smtp.from || `"${settings.shop_name}" <${settings.contact_email}>`,
        to: order.customer_email,
        subject,
        html
      });
      providerMessageId = info.messageId || null;
      status = 'sent';
    } else {
      // SMTP not configured yet: persist full rendered HTML preview & mark skipped (honest status)
      status = 'skipped';
      errorMessage = 'SMTP credentials not configured in server/.env. Email HTML saved for preview & resend.';
    }
  } catch (err) {
    status = 'failed';
    errorMessage = err.message || 'Failed to dispatch SMTP email.';
  }

  await pool.query(
    `INSERT INTO email_logs (order_id, recipient_email, email_type, subject, status, provider_message_id, error_message, html_preview)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [order.id, order.customer_email, emailType, subject, status, providerMessageId, errorMessage, html]
  );

  if (markConfirmation) {
    const sentFlag = status === 'sent' ? 1 : 0;
    await pool.query(
      `UPDATE orders
       SET email_delivery_status = ?,
           email_sent_at = CASE WHEN ? IN ('sent', 'skipped') THEN NOW() ELSE email_sent_at END,
           email_confirmation_sent = CASE WHEN ? = 1 THEN 1 ELSE email_confirmation_sent END,
           email_last_error = ?
       WHERE id = ?`,
      [status, status, sentFlag, errorMessage, order.id]
    );
  } else {
    await pool.query(
      `UPDATE orders
       SET email_delivery_status = ?,
           email_last_error = ?
       WHERE id = ?`,
      [status, errorMessage, order.id]
    );
  }

  return { status, providerMessageId, errorMessage };
}

/**
 * Sends confirmation email strictly after verified successful payment.
 * Prevents duplicate confirmation emails unless forceResend = true (admin resend action).
 */
async function sendOrderConfirmationEmail(orderId, { forceResend = false } = {}) {
  const ctx = await fetchOrderContext(orderId);
  if (!ctx) return { status: 'failed', errorMessage: 'Order not found.' };
  const { order, items, settings } = ctx;

  if (order.payment_status !== 'Payment Successful') {
    return { status: 'skipped', errorMessage: 'Confirmation email can only be sent after verified successful payment.' };
  }

  if (!forceResend && order.email_confirmation_sent) {
    return { status: 'skipped', errorMessage: 'Confirmation email was already sent for this order.' };
  }

  const symbol = settings.currency_symbol || '₹';
  const subject = "Your New Year's Eve Cake Order is Confirmed!";
  const fulfillmentLabel = order.fulfillment_type === 'delivery' ? 'Home Delivery' : 'Shop Pickup';
  const fullCustomerAddress = [
    order.address_house,
    order.address_street,
    order.address_landmark,
    order.address_city,
    order.address_state,
    order.address_pincode
  ].filter(Boolean).join(', ');

  const bodyHtml = `
    <div style="text-align:center;margin-bottom:24px;">
      <div style="display:inline-block;background:#E9F7EF;color:#1D7A46;padding:6px 14px;border-radius:999px;font-size:12px;font-weight:700;letter-spacing:0.5px;">
        ✓ Payment Verified &bull; Order Confirmed
      </div>
      <h1 style="font-family:Georgia,serif;font-size:24px;color:#3B2318;margin:14px 0 8px;">Your New Year's Eve Cake Order is Confirmed!</h1>
      <p style="font-size:14px;color:#6E5040;margin:0;line-height:1.6;">
        Dear <strong>${escapeHtml(order.customer_name)}</strong>, thank you for your pre-order! Our pastry chefs are thrilled to bake for your celebration.
      </p>
    </div>

    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#FFF8F0;border:1px solid #EFE4D8;border-radius:12px;margin-bottom:22px;">
      <tr>
        <td style="padding:16px 20px;width:50%;vertical-align:top;">
          <div style="font-size:11px;text-transform:uppercase;letter-spacing:1px;color:#A17F6C;font-weight:700;">Order ID</div>
          <div style="font-size:16px;font-weight:700;color:#3B2318;margin-top:3px;">${escapeHtml(order.order_number)}</div>
          <div style="font-size:11px;text-transform:uppercase;letter-spacing:1px;color:#A17F6C;font-weight:700;margin-top:12px;">Payment Status</div>
          <div style="font-size:14px;font-weight:700;color:#1D7A46;margin-top:3px;">${escapeHtml(order.payment_status)}</div>
          ${order.payment_transaction_id ? `<div style="font-size:11px;color:#7A5A49;margin-top:2px;">Txn: ${escapeHtml(order.payment_transaction_id)}</div>` : ''}
        </td>
        <td style="padding:16px 20px;width:50%;vertical-align:top;border-left:1px solid #EFE4D8;">
          <div style="font-size:11px;text-transform:uppercase;letter-spacing:1px;color:#A17F6C;font-weight:700;">Fulfillment</div>
          <div style="font-size:14px;font-weight:700;color:#3B2318;margin-top:3px;">${fulfillmentLabel}</div>
          <div style="font-size:11px;text-transform:uppercase;letter-spacing:1px;color:#A17F6C;font-weight:700;margin-top:12px;">Date &amp; Time Slot</div>
          <div style="font-size:14px;font-weight:700;color:#3B2318;margin-top:3px;">December 31, 2026</div>
          <div style="font-size:13px;color:#7A5A49;margin-top:2px;">${escapeHtml(order.pickup_slot_label || 'Scheduled Slot')}</div>
        </td>
      </tr>
    </table>

    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;margin-bottom:20px;">
      <thead>
        <tr style="background:#F7EFE7;">
          <th style="text-align:left;padding:10px 12px;font-size:12px;text-transform:uppercase;letter-spacing:0.6px;color:#6E5040;">Item &amp; Customization</th>
          <th style="text-align:center;padding:10px 12px;font-size:12px;text-transform:uppercase;letter-spacing:0.6px;color:#6E5040;">Qty</th>
          <th style="text-align:right;padding:10px 12px;font-size:12px;text-transform:uppercase;letter-spacing:0.6px;color:#6E5040;">Amount</th>
        </tr>
      </thead>
      <tbody>
        ${buildItemsTableHtml(items, symbol)}
      </tbody>
    </table>

    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-bottom:24px;">
      <tr>
        <td style="padding:4px 0;font-size:13px;color:#7A5A49;">Base Subtotal</td>
        <td style="padding:4px 0;font-size:13px;color:#3B2318;text-align:right;">${formatMoney(order.subtotal, symbol)}</td>
      </tr>
      ${Number(order.customization_total) > 0 ? `
      <tr>
        <td style="padding:4px 0;font-size:13px;color:#7A5A49;">Customizations &amp; Weight Upgrade</td>
        <td style="padding:4px 0;font-size:13px;color:#3B2318;text-align:right;">${formatMoney(order.customization_total, symbol)}</td>
      </tr>` : ''}
      ${order.fulfillment_type === 'delivery' ? `
      <tr>
        <td style="padding:4px 0;font-size:13px;color:#7A5A49;">Delivery Charge</td>
        <td style="padding:4px 0;font-size:13px;color:#3B2318;text-align:right;">${Number(order.delivery_charge) > 0 ? formatMoney(order.delivery_charge, symbol) : 'FREE'}</td>
      </tr>` : ''}
      <tr>
        <td style="padding:4px 0;font-size:13px;color:#7A5A49;">Taxes</td>
        <td style="padding:4px 0;font-size:13px;color:#3B2318;text-align:right;">${formatMoney(order.tax_amount, symbol)}</td>
      </tr>
      <tr>
        <td style="padding:12px 0 0;border-top:2px solid #C89B3C;font-size:16px;font-weight:700;color:#3B2318;">Total Paid</td>
        <td style="padding:12px 0 0;border-top:2px solid #C89B3C;font-size:18px;font-weight:700;color:#3B2318;text-align:right;">${formatMoney(order.total_amount, symbol)}</td>
      </tr>
    </table>

    <div style="background:#FFF8F0;border-left:4px solid #C89B3C;padding:14px 18px;border-radius:8px;font-size:13px;color:#5E4234;line-height:1.6;">
      <strong style="color:#3B2318;">${order.fulfillment_type === 'delivery' ? 'Delivery Address' : 'Customer Location on File'}:</strong><br />
      ${escapeHtml(fullCustomerAddress)}
    </div>
  `;

  const html = buildEmailWrapper({
    shopName: settings.shop_name,
    shopTagline: settings.tagline,
    heading: subject,
    preheader: `Order ${order.order_number} confirmed for December 31, 2026!`,
    bodyHtml,
    settings
  });

  return deliverAndLogEmail({
    order,
    emailType: forceResend ? 'manual_resend' : 'order_confirmation',
    subject,
    html,
    settings,
    markConfirmation: true
  });
}

async function sendPaymentFailedEmail(orderId, reason = '') {
  const ctx = await fetchOrderContext(orderId);
  if (!ctx) return { status: 'failed' };
  const { order, settings } = ctx;
  const symbol = settings.currency_symbol || '₹';

  const subject = `Payment Failed for Order ${order.order_number}`;
  const bodyHtml = `
    <h1 style="font-family:Georgia,serif;font-size:22px;color:#9B2C2C;margin:0 0 12px;">We couldn't verify your payment</h1>
    <p style="font-size:14px;color:#5E4234;line-height:1.6;">
      Hi <strong>${escapeHtml(order.customer_name)}</strong>, the payment of <strong>${formatMoney(order.total_amount, symbol)}</strong> for order <strong>${escapeHtml(order.order_number)}</strong> did not succeed.
    </p>
    ${reason ? `<p style="font-size:13px;color:#7A5A49;background:#FDF2F2;border:1px solid #F5C2C2;padding:12px 16px;border-radius:8px;">Reason: ${escapeHtml(reason)}</p>` : ''}
    <p style="font-size:14px;color:#5E4234;line-height:1.6;">
      If any amount was debited, it will be automatically refunded by your bank/gateway. Please place a fresh pre-order or contact us if you need assistance securing your December 31, 2026 slot.
    </p>
  `;

  const html = buildEmailWrapper({
    shopName: settings.shop_name,
    shopTagline: settings.tagline,
    heading: subject,
    preheader: `Payment update for order ${order.order_number}`,
    bodyHtml,
    settings
  });

  return deliverAndLogEmail({
    order,
    emailType: 'payment_failed',
    subject,
    html,
    settings
  });
}

async function sendOrderStatusUpdateEmail(orderId, newStatus) {
  const ctx = await fetchOrderContext(orderId);
  if (!ctx) return { status: 'failed' };
  const { order, settings } = ctx;

  const subject = `Order ${order.order_number} Status Update: ${newStatus}`;
  const statusMessages = {
    Confirmed: 'Your order has been confirmed by our bakery team and added to our December 31st bake schedule.',
    Preparing: 'Great news! Our pastry chefs have started crafting your New Year\'s Eve treats.',
    'Ready for Pickup': 'Your order is freshly finished, boxed with care, and ready for pickup/dispatch!',
    Completed: 'Thank you for picking up/receiving your order. Wishing you a joyful and sweet 2027!',
    Cancelled: 'Your order has been cancelled. If you paid online, please contact our team regarding refund processing.'
  };

  const bodyHtml = `
    <div style="text-align:center;margin-bottom:20px;">
      <div style="display:inline-block;background:#FFF4E0;color:#9A6B16;padding:6px 14px;border-radius:999px;font-size:12px;font-weight:700;">
        Status Updated
      </div>
      <h1 style="font-family:Georgia,serif;font-size:24px;color:#3B2318;margin:12px 0 8px;">${escapeHtml(newStatus)}</h1>
      <p style="font-size:14px;color:#5E4234;line-height:1.6;">
        Hi <strong>${escapeHtml(order.customer_name)}</strong>, ${escapeHtml(statusMessages[newStatus] || `Your order status is now ${newStatus}.`)}
      </p>
    </div>
    <div style="background:#FFF8F0;border:1px solid #EFE4D8;border-radius:12px;padding:16px 20px;font-size:13px;line-height:1.8;">
      <div><strong>Order ID:</strong> ${escapeHtml(order.order_number)}</div>
      <div><strong>Date:</strong> December 31, 2026</div>
      <div><strong>Time Slot:</strong> ${escapeHtml(order.pickup_slot_label || 'Scheduled')}</div>
      <div><strong>Fulfillment:</strong> ${order.fulfillment_type === 'delivery' ? 'Home Delivery' : 'Shop Pickup'}</div>
    </div>
  `;

  const html = buildEmailWrapper({
    shopName: settings.shop_name,
    shopTagline: settings.tagline,
    heading: subject,
    preheader: `Order ${order.order_number} is now ${newStatus}`,
    bodyHtml,
    settings
  });

  return deliverAndLogEmail({
    order,
    emailType: 'status_update',
    subject,
    html,
    settings
  });
}

module.exports = {
  sendOrderConfirmationEmail,
  sendPaymentFailedEmail,
  sendOrderStatusUpdateEmail
};
