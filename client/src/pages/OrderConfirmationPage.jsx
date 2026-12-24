import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import QRCode from 'qrcode';
import { CheckCircle2, Calendar, Clock, MapPin, MessageCircle, ArrowRight, ExternalLink, QrCode, Copy, Check, FileText } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { apiRequest } from '../lib/api';
import OrderReceiptModal from '../components/OrderReceiptModal';
import {
  buildGoogleMapsUrl, buildWhatsAppLink, formatDateTime,
  formatMoney, formatOrderId, orderStatusBadge, paymentStatusBadge
} from '../lib/format';

export default function OrderConfirmationPage() {
  const { orderNumber } = useParams();
  const { settings } = useStore();
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [generatedQrUrl, setGeneratedQrUrl] = useState('');
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [showReceipt, setShowReceipt] = useState(false);

  useEffect(() => {
    apiRequest(`/orders/${orderNumber}`)
      .then(setOrder)
      .catch(() => setOrder(null))
      .finally(() => setLoading(false));
  }, [orderNumber]);

  const effectiveQrUrl = order?.branch_qr_url || settings.payment_qr_url || '';
  const effectiveUpiId = order?.branch_upi_id || settings.upi_id || '';

  useEffect(() => {
    if (!order || order.payment_status !== 'Payment Pending' || effectiveQrUrl || !effectiveUpiId) {
      setGeneratedQrUrl('');
      return;
    }
    const upiUri = `upi://pay?pa=${encodeURIComponent(effectiveUpiId)}&pn=${encodeURIComponent(order.branch_name || settings.shop_name)}&am=${Number(order.total_amount).toFixed(2)}&cu=INR&tn=${encodeURIComponent(`Order ${order.order_number}`)}`;
    QRCode.toDataURL(upiUri, { width: 220, margin: 2, color: { dark: '#24140D', light: '#FFFFFF' } })
      .then(setGeneratedQrUrl)
      .catch(() => setGeneratedQrUrl(''));
  }, [order, effectiveQrUrl, effectiveUpiId, settings.shop_name]);

  const copyUpiId = async () => {
    if (!effectiveUpiId) return;
    try {
      await navigator.clipboard.writeText(effectiveUpiId);
      setCopiedUpi(true);
      setTimeout(() => setCopiedUpi(false), 2000);
    } catch {}
  };

  if (loading) {
    return (
      <section className="section">
        <div className="container" style={{ maxWidth: 760 }}>
          <div className="card" style={{ textAlign: 'center', padding: 48 }}>Loading your order confirmation…</div>
        </div>
      </section>
    );
  }

  if (!order) {
    return (
      <section className="section">
        <div className="container" style={{ maxWidth: 640 }}>
          <div className="card" style={{ textAlign: 'center', padding: 48 }}>
            <h2>Order Not Found</h2>
            <p style={{ color: 'var(--choco-muted)' }}>We couldn't find an order with ID <strong>{orderNumber}</strong>.</p>
            <Link to="/track" className="btn btn-primary">Track Another Order</Link>
          </div>
        </div>
      </section>
    );
  }

  const fullAddress = [
    order.address_house,
    order.address_street,
    order.address_landmark,
    order.address_city,
    order.address_state,
    order.address_pincode
  ].filter(Boolean).join(', ');

  const mapsUrl = buildGoogleMapsUrl({
    lat: order.latitude,
    lng: order.longitude,
    googleMapsLink: order.google_maps_link,
    address: fullAddress
  });

  const itemLines = order.items
    .map((item) => {
      const meta = [item.selected_weight, item.selected_diet, item.selected_flavour].filter(Boolean).join(', ');
      return `• ${item.quantity}x ${item.product_name}${meta ? ` (${meta})` : ''}${item.cake_message ? ` [Msg: "${item.cake_message}"]` : ''} - ${formatMoney(item.line_total, settings.currency_symbol)}`;
    })
    .join('\n');

  const waMessage = [
    `🎉 *New Year's Eve Cake Order!*`,
    `Shop: ${settings.shop_name}`,
    order.branch_name ? `Branch: *${order.branch_name}*` : null,
    `Order ID: *${formatOrderId(order.order_number)}*`,
    `Status: *${order.order_status}*`,
    `Customer: ${order.customer_name}`,
    `WhatsApp: ${order.customer_whatsapp || order.customer_mobile}`,
    `Date: December 31, 2026`,
    `Slot: ${order.pickup_slot_label} (${order.fulfillment_type === 'delivery' ? 'Home Delivery' : 'Shop Pickup'})`,
    ``,
    `*Items:*`,
    itemLines,
    ``,
    `*Total:* ${formatMoney(order.total_amount, settings.currency_symbol)}`,
    `Payment: ${order.payment_status}`
  ].filter(Boolean).join('\n');

  return (
    <section className="section" style={{ paddingTop: 42 }}>
      <div className="container" style={{ maxWidth: 860 }}>
        <div className="card" style={{ padding: '36px 32px', borderTop: '5px solid var(--gold)' }}>
          <div style={{ textAlign: 'center', marginBottom: 28 }}>
            <div style={{ width: 64, height: 64, borderRadius: '50%', background: 'var(--success-bg)', color: 'var(--success-text)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 14px' }}>
              <CheckCircle2 size={34} />
            </div>
            <div className="section-kicker">Order ID: {formatOrderId(order.order_number)}</div>
            <h1 style={{ fontSize: '2.1rem', marginBottom: 10 }}>Your New Year's Eve cake order has been received!</h1>
            <p style={{ color: 'var(--choco-muted)', maxWidth: 560, margin: '0 auto' }}>
              Thank you, <strong>{order.customer_name}</strong>! We've registered your December 31, 2026 celebration order.
            </p>
            <div style={{ display: 'flex', justifyContent: 'center', flexWrap: 'wrap', gap: 10, marginTop: 16 }}>
              <span className={`badge ${orderStatusBadge(order.order_status)}`}>Order: {order.order_status}</span>
              <span className={`badge ${paymentStatusBadge(order.payment_status)}`}>Payment: {order.payment_status}</span>
              <span className="badge badge-success">
                <MessageCircle size={13} /> WhatsApp Ready
              </span>
            </div>
          </div>

          {order.payment_status === 'Payment Pending' && (
            <div style={{ background: 'var(--cream-soft)', border: '1.5px solid var(--gold)', borderRadius: 16, padding: 20, textAlign: 'center', marginBottom: 24 }}>
              <div style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1, color: 'var(--gold-dark)', marginBottom: 10 }}>
                Complete Your UPI Payment &bull; {formatMoney(order.total_amount, settings.currency_symbol)}
              </div>
              {effectiveQrUrl ? (
                <div style={{ display: 'inline-block', background: '#fff', padding: 10, borderRadius: 14, border: '2px solid var(--gold)' }}>
                  <img src={effectiveQrUrl} alt={`${order.branch_name || settings.shop_name} QR`} style={{ width: 185, height: 185, objectFit: 'contain', display: 'block', borderRadius: 8 }} />
                </div>
              ) : generatedQrUrl ? (
                <div style={{ display: 'inline-block', background: '#fff', padding: 10, borderRadius: 14, border: '2px solid var(--gold)' }}>
                  <img src={generatedQrUrl} alt="UPI QR Code" style={{ width: 185, height: 185, display: 'block', borderRadius: 8 }} />
                </div>
              ) : (
                <div style={{ padding: 14, color: 'var(--choco-muted)', fontSize: 13 }}>
                  <QrCode size={36} color="#9C721F" style={{ margin: '0 auto 8px', display: 'block' }} />
                  <div>Shop QR code can be uploaded in <strong>Admin → Settings</strong>.</div>
                </div>
              )}
              {effectiveUpiId && (
                <div style={{ marginTop: 12 }}>
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, background: '#fff', border: '1px solid var(--border)', borderRadius: 999, padding: '6px 8px 6px 14px', maxWidth: '100%', flexWrap: 'wrap', justifyContent: 'center' }}>
                    <span style={{ fontSize: 13, fontWeight: 700, wordBreak: 'break-all' }}>UPI: {effectiveUpiId}</span>
                    <button type="button" onClick={copyUpiId} className="btn btn-outline btn-sm" style={{ padding: '4px 10px', fontSize: 11.5 }}>
                      {copiedUpi ? <Check size={12} /> : <Copy size={12} />} {copiedUpi ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                </div>
              )}
              <p style={{ fontSize: 12.5, color: 'var(--choco-muted)', margin: '10px auto 0', maxWidth: 460 }}>
                Once you complete the payment, tap <strong>Send Confirmation on WhatsApp</strong> below to notify the shop directly.
              </p>
            </div>
          )}

          <div className="form-grid" style={{ background: 'var(--cream-soft)', borderRadius: 16, padding: 20, marginBottom: 24 }}>
            <div>
              <h4 style={{ fontFamily: 'var(--font-sans)', fontSize: 12, textTransform: 'uppercase', letterSpacing: 1, color: 'var(--choco-light)', marginBottom: 6 }}>Customer Details</h4>
              <div style={{ fontWeight: 700 }}>{order.customer_name}</div>
              <div style={{ fontSize: 13.5, color: 'var(--choco-muted)' }}>{order.customer_mobile}</div>
              <div style={{ fontSize: 13.5, color: 'var(--choco-muted)' }}>{order.customer_email}</div>
              {order.payment_transaction_id && (
                <div style={{ fontSize: 12, color: 'var(--choco-light)', marginTop: 6 }}>
                  Txn ID: <code>{order.payment_transaction_id}</code>
                </div>
              )}
              {order.payment_verified_at && (
                <div style={{ fontSize: 12, color: 'var(--success-text)', marginTop: 2 }}>
                  Verified: {formatDateTime(order.payment_verified_at)}
                </div>
              )}
            </div>

            <div>
              <h4 style={{ fontFamily: 'var(--font-sans)', fontSize: 12, textTransform: 'uppercase', letterSpacing: 1, color: 'var(--choco-light)', marginBottom: 6 }}>
                {order.fulfillment_type === 'delivery' ? 'Home Delivery' : 'Shop Pickup'} Schedule
              </h4>
              <div style={{ fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6 }}>
                <Calendar size={14} /> December 31, 2026
              </div>
              {order.branch_name && (
                <div style={{ fontSize: 13.5, color: 'var(--choco-deep)', fontWeight: 600, marginTop: 4 }}>
                  <MapPin size={13} style={{ display: 'inline', verticalAlign: '-2px', marginRight: 4, color: 'var(--gold-dark)' }} />
                  Branch: {order.branch_name}
                </div>
              )}
              <div style={{ fontSize: 13.5, color: 'var(--choco-muted)', display: 'flex', alignItems: 'center', gap: 6, marginTop: 3 }}>
                <Clock size={14} /> {order.pickup_slot_label}
              </div>
              {fullAddress && (
                <>
                  <div style={{ fontSize: 13, color: 'var(--choco-muted)', display: 'flex', alignItems: 'flex-start', gap: 6, marginTop: 8 }}>
                    <MapPin size={14} style={{ flexShrink: 0, marginTop: 3 }} />
                    <span>{fullAddress}</span>
                  </div>
                  <a href={mapsUrl} target="_blank" rel="noreferrer" style={{ fontSize: 12.5, color: 'var(--gold-dark)', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 4, marginTop: 5 }}>
                    Open Location in Google Maps <ExternalLink size={12} />
                  </a>
                </>
              )}
            </div>
          </div>

          {/* Items Table */}
          <div className="table-wrap" style={{ marginBottom: 20 }}>
            <table className="table">
              <thead>
                <tr>
                  <th>Item &amp; Customization</th>
                  <th style={{ textAlign: 'center' }}>Qty</th>
                  <th style={{ textAlign: 'right' }}>Total</th>
                </tr>
              </thead>
              <tbody>
                {order.items.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <div style={{ fontWeight: 700 }}>{item.product_name}</div>
                      <div style={{ fontSize: 12.5, color: 'var(--choco-muted)' }}>
                        {[item.selected_weight, item.selected_diet, item.selected_flavour, item.selected_cream]
                          .filter(Boolean)
                          .join(' • ')}
                      </div>
                      {item.cake_message && (
                        <div style={{ fontSize: 12, color: 'var(--gold-dark)' }}>Message: "{item.cake_message}"</div>
                      )}
                      {item.selected_decorations?.length > 0 && (
                        <div style={{ fontSize: 12, color: 'var(--choco-light)' }}>
                          Decorations: {item.selected_decorations.join(', ')}
                        </div>
                      )}
                    </td>
                    <td style={{ textAlign: 'center' }}>{item.quantity}</td>
                    <td style={{ textAlign: 'right', fontWeight: 700 }}>{formatMoney(item.line_total, settings.currency_symbol)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div style={{ maxWidth: 360, marginLeft: 'auto', marginBottom: 28 }}>
            <div className="summary-row">
              <span>Base Subtotal</span>
              <strong>{formatMoney(order.subtotal, settings.currency_symbol)}</strong>
            </div>
            {order.customization_total > 0 && (
              <div className="summary-row">
                <span>Customizations</span>
                <strong>{formatMoney(order.customization_total, settings.currency_symbol)}</strong>
              </div>
            )}
            {order.fulfillment_type === 'delivery' && (
              <div className="summary-row">
                <span>Delivery Charge</span>
                <strong>{order.delivery_charge > 0 ? formatMoney(order.delivery_charge, settings.currency_symbol) : 'FREE'}</strong>
              </div>
            )}
            <div className="summary-row">
              <span>GST / Taxes</span>
              <strong>{formatMoney(order.tax_amount, settings.currency_symbol)}</strong>
            </div>
            <div className="summary-row summary-total">
              <span>Total Amount</span>
              <span>{formatMoney(order.total_amount, settings.currency_symbol)}</span>
            </div>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, justifyContent: 'center' }}>
            <button
              type="button"
              onClick={() => setShowReceipt(true)}
              className="btn btn-gold"
            >
              <FileText size={17} /> View / Download Receipt
            </button>
            <a
              href={buildWhatsAppLink(order.branch_whatsapp || settings.whatsapp_number, waMessage)}
              target="_blank"
              rel="noreferrer"
              className="btn btn-gold"
              style={{ background: 'linear-gradient(135deg, #25D366 0%, #1DA851 100%)', color: '#fff', whiteSpace: 'normal', textAlign: 'center' }}
            >
              <MessageCircle size={17} style={{ flexShrink: 0 }} /> Send Confirmation on WhatsApp
            </a>
            <Link to={`/track?order=${order.order_number}`} className="btn btn-outline">
              Track Order Status
            </Link>
            <Link to="/menu" className="btn btn-primary">
              Order More <ArrowRight size={16} />
            </Link>
          </div>
        </div>
      </div>

      {showReceipt && (
        <OrderReceiptModal order={order} onClose={() => setShowReceipt(false)} />
      )}
    </section>
  );
}
