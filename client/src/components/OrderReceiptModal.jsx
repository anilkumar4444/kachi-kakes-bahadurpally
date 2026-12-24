import { Printer, Download, X, CheckCircle2, Clock } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { formatDateTime, formatMoney, formatOrderId } from '../lib/format';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildStandaloneReceiptHtml(order, settings) {
  const symbol = settings.currency_symbol || '₹';
  const orderId = formatOrderId(order.order_number);
  const isPaid = order.payment_status === 'Payment Successful';
  const branchAddress = order.branch_address || [settings.shop_address, settings.shop_city, settings.shop_state, settings.shop_pincode].filter(Boolean).join(', ');

  const rowsHtml = (order.items || [])
    .map((item) => {
      const decs = Array.isArray(item.selected_decorations) ? item.selected_decorations : [];
      const meta = [
        item.selected_weight,
        item.selected_diet,
        item.selected_flavour,
        item.selected_cream,
        item.cake_message ? `Msg: "${item.cake_message}"` : null,
        decs.length ? `Decor: ${decs.join(', ')}` : null
      ].filter(Boolean);

      return `
        <tr>
          <td style="padding:12px 10px;border-bottom:1px solid #eadcd0;">
            <div style="font-weight:700;color:#24140d;">${escapeHtml(item.product_name)}</div>
            ${meta.length ? `<div style="font-size:12px;color:#7a5a49;margin-top:3px;">${escapeHtml(meta.join(' • '))}</div>` : ''}
          </td>
          <td style="padding:12px 10px;border-bottom:1px solid #eadcd0;text-align:center;">${item.quantity}</td>
          <td style="padding:12px 10px;border-bottom:1px solid #eadcd0;text-align:right;">${formatMoney(item.unit_final_price, symbol)}</td>
          <td style="padding:12px 10px;border-bottom:1px solid #eadcd0;text-align:right;font-weight:700;">${formatMoney(item.line_total, symbol)}</td>
        </tr>`;
    })
    .join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Receipt ${escapeHtml(orderId)} — ${escapeHtml(settings.shop_name)}</title>
</head>
<body style="margin:0;padding:28px;background:#f8efe5;font-family:'Segoe UI',Arial,sans-serif;color:#3b2318;">
  <div style="max-width:680px;margin:0 auto;background:#fff;border:1px solid #eadcd0;border-radius:18px;overflow:hidden;box-shadow:0 12px 32px rgba(59,35,24,0.08);">
    <div style="background:#24140d;color:#fff9f2;padding:26px 32px;border-bottom:4px solid #c89b3c;display:flex;justify-content:space-between;align-items:center;gap:16px;">
      <div>
        <div style="font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#f0d797;font-weight:700;">Payment Receipt</div>
        <div style="font-family:Georgia,serif;font-size:26px;font-weight:700;margin-top:4px;">${escapeHtml(settings.shop_name)}</div>
        ${order.branch_name ? `<div style="font-size:13px;color:#f6d7dc;margin-top:3px;">${escapeHtml(order.branch_name)}</div>` : ''}
      </div>
      <div style="text-align:right;">
        <div style="display:inline-block;padding:6px 14px;border-radius:999px;font-size:12px;font-weight:700;background:${isPaid ? '#e8f6ee' : '#fff5e0'};color:${isPaid ? '#1c6b3f' : '#94620e'};">
          ${isPaid ? 'PAID ✓' : escapeHtml(order.payment_status)}
        </div>
        <div style="font-size:15px;font-weight:700;color:#f0d797;margin-top:8px;">${escapeHtml(orderId)}</div>
      </div>
    </div>

    <div style="padding:26px 32px;">
      <table style="width:100%;border-collapse:collapse;margin-bottom:20px;font-size:13.5px;">
        <tr>
          <td style="width:50%;vertical-align:top;padding:12px;background:#fff9f2;border-radius:10px;">
            <div style="font-size:11px;text-transform:uppercase;letter-spacing:1px;color:#9e7f6e;font-weight:700;margin-bottom:5px;">Billed To</div>
            <div style="font-weight:700;color:#24140d;">${escapeHtml(order.customer_name)}</div>
            <div>Mobile: ${escapeHtml(order.customer_mobile)}</div>
            <div>WhatsApp: ${escapeHtml(order.customer_whatsapp || order.customer_mobile)}</div>
            ${order.customer_email ? `<div>Email: ${escapeHtml(order.customer_email)}</div>` : ''}
          </td>
          <td style="width:50%;vertical-align:top;padding:12px;background:#fff9f2;border-radius:10px;border-left:8px solid #fff;">
            <div style="font-size:11px;text-transform:uppercase;letter-spacing:1px;color:#9e7f6e;font-weight:700;margin-bottom:5px;">Order &amp; Schedule</div>
            <div>Date: <strong>December 31, 2026</strong></div>
            <div>Slot: <strong>${escapeHtml(order.pickup_slot_label)}</strong></div>
            <div>Type: ${order.fulfillment_type === 'delivery' ? 'Home Delivery' : 'Shop Pickup'}</div>
            <div>Payment: ${escapeHtml(order.payment_method || 'UPI')}</div>
            ${order.payment_verified_at ? `<div>Verified: ${escapeHtml(formatDateTime(order.payment_verified_at))}</div>` : ''}
          </td>
        </tr>
      </table>

      <table style="width:100%;border-collapse:collapse;font-size:13.5px;margin-bottom:20px;">
        <thead>
          <tr style="background:#f8efe5;">
            <th style="text-align:left;padding:10px;">Item &amp; Details</th>
            <th style="text-align:center;padding:10px;">Qty</th>
            <th style="text-align:right;padding:10px;">Rate</th>
            <th style="text-align:right;padding:10px;">Amount</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>

      <table style="width:100%;max-width:300px;margin-left:auto;font-size:14px;">
        <tr><td style="padding:4px 0;color:#7a5a49;">Base Subtotal</td><td style="text-align:right;">${formatMoney(order.subtotal, symbol)}</td></tr>
        ${Number(order.customization_total) > 0 ? `<tr><td style="padding:4px 0;color:#7a5a49;">Customizations</td><td style="text-align:right;">${formatMoney(order.customization_total, symbol)}</td></tr>` : ''}
        ${order.fulfillment_type === 'delivery' ? `<tr><td style="padding:4px 0;color:#7a5a49;">Delivery Charge</td><td style="text-align:right;">${Number(order.delivery_charge) > 0 ? formatMoney(order.delivery_charge, symbol) : 'FREE'}</td></tr>` : ''}
        <tr><td style="padding:4px 0;color:#7a5a49;">GST / Taxes</td><td style="text-align:right;">${formatMoney(order.tax_amount, symbol)}</td></tr>
        <tr><td style="padding:10px 0 0;border-top:2px solid #c89b3c;font-weight:700;font-size:16px;">${isPaid ? 'Total Paid' : 'Total Amount'}</td><td style="padding:10px 0 0;border-top:2px solid #c89b3c;text-align:right;font-weight:700;font-size:17px;">${formatMoney(order.total_amount, symbol)}</td></tr>
      </table>

      <div style="margin-top:28px;padding-top:16px;border-top:1px dashed #d8c2b0;text-align:center;font-size:12.5px;color:#7a5a49;">
        <strong style="color:#24140d;">${escapeHtml(settings.shop_name)}</strong>${branchAddress ? ` &bull; ${escapeHtml(branchAddress)}` : ''}<br />
        Contact: ${escapeHtml(settings.contact_phone)}<br />
        <div style="margin-top:6px;color:#9c721f;font-weight:600;">Thank you for celebrating New Year's Eve 2026 with us!</div>
      </div>
    </div>
  </div>
</body>
</html>`;
}

export default function OrderReceiptModal({ order, onClose }) {
  const { settings } = useStore();
  if (!order) return null;

  const isPaid = order.payment_status === 'Payment Successful';
  const orderId = formatOrderId(order.order_number);
  const branchAddress = order.branch_address || [settings.shop_address, settings.shop_city, settings.shop_state, settings.shop_pincode].filter(Boolean).join(', ');

  const handlePrint = () => {
    window.print();
  };

  const handleDownload = () => {
    const html = buildStandaloneReceiptHtml(order, settings);
    const blob = new Blob([html], { type: 'text/html;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Receipt-${order.order_number}.html`;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 500);
  };

  return (
    <div className="modal-backdrop receipt-backdrop" onClick={onClose}>
      <div className="modal-panel" style={{ maxWidth: 740, padding: 0, overflow: 'hidden' }} onClick={(e) => e.stopPropagation()}>
        {/* Action bar (hidden when printing) */}
        <div className="no-print" style={{ padding: '14px 20px', background: 'var(--cream-soft)', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <strong style={{ fontSize: 14 }}>Receipt Preview — {orderId}</strong>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <button type="button" className="btn btn-outline btn-sm" onClick={handleDownload}>
              <Download size={14} /> Download
            </button>
            <button type="button" className="btn btn-gold btn-sm" onClick={handlePrint}>
              <Printer size={14} /> Print / Save PDF
            </button>
            <button type="button" className="icon-btn" onClick={onClose} aria-label="Close receipt">
              <X size={17} />
            </button>
          </div>
        </div>

        {/* Printable Receipt Body */}
        <div id="printable-receipt" style={{ background: '#fff' }}>
          <div style={{ background: '#24140D', color: '#FFF9F2', padding: '24px 28px', borderBottom: '4px solid #C89B3C', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 14 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              {settings.logo_url && (
                <img src={settings.logo_url} alt={settings.shop_name} style={{ width: 52, height: 52, borderRadius: 12, objectFit: 'cover', border: '1.5px solid #C89B3C' }} />
              )}
              <div>
                <div style={{ fontSize: 11, letterSpacing: 2, textTransform: 'uppercase', color: '#F0D797', fontWeight: 700 }}>Payment Receipt</div>
                <div style={{ fontFamily: 'var(--font-display)', fontSize: 24, fontWeight: 700, lineHeight: 1.15 }}>{settings.shop_name}</div>
                {order.branch_name && <div style={{ fontSize: 12.5, color: '#F6D7DC', marginTop: 2 }}>{order.branch_name}</div>}
              </div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <span className={`badge ${isPaid ? 'badge-success' : 'badge-warning'}`} style={{ fontSize: 12.5, padding: '6px 13px' }}>
                {isPaid ? <><CheckCircle2 size={14} /> PAID</> : <><Clock size={14} /> {order.payment_status}</>}
              </span>
              <div style={{ fontSize: 16, fontWeight: 700, color: '#F0D797', marginTop: 6 }}>{orderId}</div>
            </div>
          </div>

          <div style={{ padding: '24px 28px' }}>
            <div className="form-grid" style={{ marginBottom: 20 }}>
              <div style={{ background: '#FFF9F2', borderRadius: 12, padding: 14, border: '1px solid #EFE4D8', fontSize: 13 }}>
                <div style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: 1, color: 'var(--choco-light)', fontWeight: 700, marginBottom: 5 }}>Billed To</div>
                <div style={{ fontWeight: 700, fontSize: 14 }}>{order.customer_name}</div>
                <div>Mobile: {order.customer_mobile}</div>
                <div>WhatsApp: {order.customer_whatsapp || order.customer_mobile}</div>
                {order.customer_email && <div>Email: {order.customer_email}</div>}
              </div>
              <div style={{ background: '#FFF9F2', borderRadius: 12, padding: 14, border: '1px solid #EFE4D8', fontSize: 13 }}>
                <div style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: 1, color: 'var(--choco-light)', fontWeight: 700, marginBottom: 5 }}>Order &amp; Payment Details</div>
                <div>Order Status: <strong>{order.order_status}</strong></div>
                <div>Date: <strong>December 31, 2026</strong></div>
                <div>Slot: <strong>{order.pickup_slot_label}</strong> ({order.fulfillment_type === 'delivery' ? 'Delivery' : 'Pickup'})</div>
                <div>Method: <strong>{String(order.payment_method || 'UPI').toUpperCase()}</strong></div>
                {order.payment_verified_at && <div>Paid On: <strong>{formatDateTime(order.payment_verified_at)}</strong></div>}
                {order.payment_transaction_id && <div style={{ fontSize: 12 }}>Txn ID: <code>{order.payment_transaction_id}</code></div>}
              </div>
            </div>

            <div className="table-wrap" style={{ marginBottom: 18 }}>
              <table className="table">
                <thead>
                  <tr>
                    <th>Item &amp; Customization</th>
                    <th style={{ textAlign: 'center' }}>Qty</th>
                    <th style={{ textAlign: 'right' }}>Rate</th>
                    <th style={{ textAlign: 'right' }}>Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {(order.items || []).map((item) => {
                    const decs = Array.isArray(item.selected_decorations) ? item.selected_decorations : [];
                    const meta = [
                      item.selected_weight,
                      item.selected_diet,
                      item.selected_flavour,
                      item.selected_cream,
                      item.cake_message ? `Msg: "${item.cake_message}"` : null,
                      decs.length ? `Decor: ${decs.join(', ')}` : null
                    ].filter(Boolean);
                    return (
                      <tr key={item.id}>
                        <td>
                          <strong>{item.product_name}</strong>
                          {meta.length > 0 && <div style={{ fontSize: 12, color: 'var(--choco-muted)' }}>{meta.join(' • ')}</div>}
                        </td>
                        <td style={{ textAlign: 'center' }}>{item.quantity}</td>
                        <td style={{ textAlign: 'right' }}>{formatMoney(item.unit_final_price, settings.currency_symbol)}</td>
                        <td style={{ textAlign: 'right', fontWeight: 700 }}>{formatMoney(item.line_total, settings.currency_symbol)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div style={{ maxWidth: 320, marginLeft: 'auto', marginBottom: 20 }}>
              <div className="summary-row"><span>Base Subtotal</span><strong>{formatMoney(order.subtotal, settings.currency_symbol)}</strong></div>
              {Number(order.customization_total) > 0 && (
                <div className="summary-row"><span>Customizations</span><strong>{formatMoney(order.customization_total, settings.currency_symbol)}</strong></div>
              )}
              {order.fulfillment_type === 'delivery' && (
                <div className="summary-row"><span>Delivery Charge</span><strong>{Number(order.delivery_charge) > 0 ? formatMoney(order.delivery_charge, settings.currency_symbol) : 'FREE'}</strong></div>
              )}
              <div className="summary-row"><span>GST / Taxes</span><strong>{formatMoney(order.tax_amount, settings.currency_symbol)}</strong></div>
              <div className="summary-row summary-total">
                <span>{isPaid ? 'Total Paid' : 'Total Amount'}</span>
                <span>{formatMoney(order.total_amount, settings.currency_symbol)}</span>
              </div>
            </div>

            <div style={{ borderTop: '1px dashed var(--border-strong)', paddingTop: 14, textAlign: 'center', fontSize: 12.5, color: 'var(--choco-muted)', lineHeight: 1.7 }}>
              <strong style={{ color: 'var(--choco-deep)' }}>{settings.shop_name}</strong>
              {branchAddress && <> &bull; {branchAddress}</>}
              <br />
              Phone / WhatsApp: {settings.contact_phone}
              <div style={{ marginTop: 4, color: 'var(--gold-dark)', fontWeight: 600 }}>
                Thank you for celebrating New Year's Eve 2026 with us!
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
