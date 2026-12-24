import { useEffect, useState } from 'react';
import {
  Search, Eye, X, MapPin, ExternalLink, MessageCircle, RefreshCw, CheckCircle2,
  ShieldCheck, FileText
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { apiRequest } from '../../lib/api';
import OrderReceiptModal from '../../components/OrderReceiptModal';
import {
  buildGoogleMapsUrl, buildWhatsAppLink, formatDateTime, formatMoney,
  formatOrderId, orderStatusBadge, paymentStatusBadge
} from '../../lib/format';

const ORDER_STATUSES = ['Pending', 'Confirmed', 'Preparing', 'Ready for Pickup', 'Completed', 'Cancelled'];

export default function AdminOrdersTab() {
  const { settings, notify } = useStore();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [paymentFilter, setPaymentFilter] = useState('all');
  const [branchFilter, setBranchFilter] = useState('all');
  const [branches, setBranches] = useState([]);

  const [selected, setSelected] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [notifyCustomer, setNotifyCustomer] = useState(true);
  const [busy, setBusy] = useState(false);
  const [confirmedWaModal, setConfirmedWaModal] = useState(null);
  const [receiptOrder, setReceiptOrder] = useState(null);

  const loadOrders = () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (search.trim()) params.set('search', search.trim());
    if (statusFilter !== 'all') params.set('status', statusFilter);
    if (paymentFilter !== 'all') params.set('paymentStatus', paymentFilter);
    if (branchFilter !== 'all') params.set('branchId', branchFilter);

    apiRequest(`/admin/orders?${params.toString()}`, { auth: true })
      .then(setOrders)
      .catch((err) => notify(err.message, 'error'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    apiRequest('/admin/branches', { auth: true }).then(setBranches).catch(() => {});
  }, []);

  useEffect(() => {
    loadOrders();
  }, [statusFilter, paymentFilter, branchFilter]);

  const openDetail = async (orderId) => {
    setDetailLoading(true);
    try {
      const data = await apiRequest(`/admin/orders/${orderId}`, { auth: true });
      setSelected(data);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setDetailLoading(false);
    }
  };

  const handleStatusChange = async (newStatus) => {
    if (!selected) return;
    setBusy(true);
    try {
      await apiRequest(`/admin/orders/${selected.id}/status`, {
        method: 'PATCH',
        auth: true,
        body: { orderStatus: newStatus }
      });
      notify(`Order updated to "${newStatus}"`);
      await openDetail(selected.id);
      loadOrders();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyPayment = async (action) => {
    if (!selected) return;
    const msg =
      action === 'approve'
        ? 'Confirm that you received this UPI payment in your bank/UPI app?'
        : 'Reject this payment and cancel the order? The reserved time slot will be released.';
    if (!window.confirm(msg)) return;
    setBusy(true);
    try {
      const res = await apiRequest(`/admin/orders/${selected.id}/verify-payment`, {
        method: 'POST',
        auth: true,
        body: { action }
      });
      if (action === 'approve') {
        notify('Payment approved & order confirmed! Send WhatsApp confirmations now.');
        setConfirmedWaModal({
          orderNumber: selected.order_number,
          customerName: selected.customer_name,
          customerWhatsappUrl: res.whatsapp?.customerWhatsappUrl || null,
          ownerWhatsappUrl: res.whatsapp?.ownerWhatsappUrl || null,
          customerNumber: res.whatsapp?.customerWhatsappNumber || selected.customer_whatsapp || selected.customer_mobile,
          ownerNumber: res.whatsapp?.ownerWhatsappNumber || settings.whatsapp_number
        });
      } else {
        notify('Payment rejected and order cancelled.');
      }
      await openDetail(selected.id);
      loadOrders();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleMarkRefunded = async () => {
    if (!selected || !window.confirm('Mark this order payment as Payment Refunded?')) return;
    setBusy(true);
    try {
      await apiRequest(`/admin/orders/${selected.id}/payment-status`, {
        method: 'PATCH',
        auth: true,
        body: { paymentStatus: 'Payment Refunded' }
      });
      notify('Payment status updated to Payment Refunded.');
      await openDetail(selected.id);
      loadOrders();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleResendEmail = async () => {
    if (!selected) return;
    setBusy(true);
    try {
      const res = await apiRequest(`/admin/orders/${selected.id}/resend-email`, {
        method: 'POST',
        auth: true
      });
      notify(`Confirmation email status: ${res.status}${res.errorMessage ? ` (${res.errorMessage})` : ''}`);
      await openDetail(selected.id);
      loadOrders();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <div className="card" style={{ marginBottom: 20 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
          <form
            onSubmit={(e) => { e.preventDefault(); loadOrders(); }}
            style={{ position: 'relative', flex: '1 1 260px' }}
          >
            <Search size={15} style={{ position: 'absolute', left: 13, top: '50%', transform: 'translateY(-50%)', color: 'var(--choco-light)' }} />
            <input
              className="input"
              style={{ paddingLeft: 38 }}
              placeholder="Search by Order ID, customer name, email, or phone…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </form>

          <select className="select" style={{ width: 185 }} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="all">All Order Statuses</option>
            {ORDER_STATUSES.map((st) => <option key={st} value={st}>{st}</option>)}
          </select>

          <select className="select" style={{ width: 185 }} value={branchFilter} onChange={(e) => setBranchFilter(e.target.value)}>
            <option value="all">All Branches</option>
            {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>

          <select className="select" style={{ width: 195 }} value={paymentFilter} onChange={(e) => setPaymentFilter(e.target.value)}>
            <option value="all">All Payment Statuses</option>
            <option value="Payment Pending">Payment Pending</option>
            <option value="Payment Successful">Payment Successful</option>
            <option value="Payment Failed">Payment Failed</option>
            <option value="Payment Refunded">Payment Refunded</option>
          </select>

          <button type="button" className="btn btn-outline btn-sm" onClick={loadOrders}>
            <RefreshCw size={14} /> Refresh
          </button>
        </div>
      </div>

      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div className="table-wrap">
          <table className="table">
              <thead>
                <tr>
                  <th>Order ID</th>
                  <th>Customer &amp; WhatsApp</th>
                  <th>Slot &amp; Type</th>
                  <th>Amount</th>
                  <th>Payment</th>
                  <th>Order Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan={7} style={{ textAlign: 'center', padding: 32 }}>Loading orders…</td></tr>
                ) : orders.length === 0 ? (
                  <tr><td colSpan={7} style={{ textAlign: 'center', padding: 32, color: 'var(--choco-muted)' }}>No orders found.</td></tr>
                ) : (
                  orders.map((o) => (
                    <tr key={o.id}>
                      <td>
                        <strong>{formatOrderId(o.order_number)}</strong>
                        <div style={{ fontSize: 11.5, color: 'var(--choco-light)' }}>{formatDateTime(o.created_at)}</div>
                      </td>
                      <td>
                        <div style={{ fontWeight: 600 }}>{o.customer_name}</div>
                        <div style={{ fontSize: 12, color: 'var(--choco-muted)' }}>{o.customer_whatsapp || o.customer_mobile}</div>
                      </td>
                      <td>
                        <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--gold-dark)' }}>{o.branch_name || 'Main Shop'}</div>
                        <div style={{ fontSize: 12, textTransform: 'capitalize' }}>{o.fulfillment_type}</div>
                        <div style={{ fontSize: 11.5, color: 'var(--choco-light)' }}>{o.pickup_slot_label}</div>
                      </td>
                      <td><strong>{formatMoney(o.total_amount, settings.currency_symbol)}</strong></td>
                      <td>
                        <span className={`badge ${paymentStatusBadge(o.payment_status)}`}>{o.payment_status}</span>
                      </td>
                      <td><span className={`badge ${orderStatusBadge(o.order_status)}`}>{o.order_status}</span></td>
                      <td>
                        <button className="btn btn-outline btn-sm" onClick={() => openDetail(o.id)}>
                          <Eye size={14} /> View
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
          </table>
        </div>
      </div>

      {/* Order Detail Modal */}
      {(selected || detailLoading) && (
        <div className="modal-backdrop" onClick={() => setSelected(null)}>
          <div className="modal-panel" style={{ maxWidth: 860 }} onClick={(e) => e.stopPropagation()}>
            {detailLoading || !selected ? (
              <div style={{ textAlign: 'center', padding: 40 }}>Loading order details…</div>
            ) : (() => {
              const fullAddress = [
                selected.address_house,
                selected.address_street,
                selected.address_landmark,
                selected.address_city,
                selected.address_state,
                selected.address_pincode
              ].filter(Boolean).join(', ');
              const mapsUrl = buildGoogleMapsUrl({
                lat: selected.latitude,
                lng: selected.longitude,
                googleMapsLink: selected.google_maps_link,
                address: fullAddress
              });

              return (
                <>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 18 }}>
                    <div>
                      <div className="section-kicker" style={{ marginBottom: 2 }}>Order Details &bull; Dec 31, 2026</div>
                      <h2>{formatOrderId(selected.order_number)}</h2>
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
                        <span className={`badge ${orderStatusBadge(selected.order_status)}`}>{selected.order_status}</span>
                        <span className={`badge ${paymentStatusBadge(selected.payment_status)}`}>{selected.payment_status}</span>
                        <span className="badge badge-success">
                          <MessageCircle size={12} /> WhatsApp: {selected.customer_whatsapp || selected.customer_mobile}
                        </span>
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                      <button className="btn btn-outline btn-sm" onClick={() => setReceiptOrder(selected)}>
                        <FileText size={14} /> Receipt
                      </button>
                      <button className="icon-btn" onClick={() => setSelected(null)}><X size={18} /></button>
                    </div>
                  </div>

                  {/* Customer & Location */}
                  <div className="form-grid" style={{ background: 'var(--cream-soft)', borderRadius: 14, padding: 16, marginBottom: 18 }}>
                    <div>
                      <div className="form-label" style={{ marginBottom: 6 }}>Customer Info</div>
                      <div style={{ fontWeight: 700 }}>{selected.customer_name}</div>
                      <div style={{ fontSize: 13 }}>Mobile: {selected.customer_mobile}</div>
                      {selected.customer_whatsapp && <div style={{ fontSize: 13 }}>WhatsApp: {selected.customer_whatsapp}</div>}
                      <div style={{ fontSize: 13 }}>Email: <strong>{selected.customer_email}</strong></div>
                      <div style={{ fontSize: 12.5, color: 'var(--choco-muted)', marginTop: 6 }}>
                        {selected.branch_name && <>Branch: <strong>{selected.branch_name}</strong><br /></>}
                        Slot: <strong>{selected.pickup_slot_label}</strong> ({selected.fulfillment_type})
                      </div>
                    </div>
                    <div>
                      <div className="form-label" style={{ marginBottom: 6 }}>
                        <MapPin size={14} style={{ display: 'inline', verticalAlign: '-2px' }} /> Customer Address &amp; Location
                      </div>
                      {fullAddress ? (
                        <>
                          <div style={{ fontSize: 13, lineHeight: 1.5 }}>{fullAddress}</div>
                          {selected.latitude !== null && selected.longitude !== null && (
                            <div style={{ fontSize: 11.5, color: 'var(--choco-light)', marginTop: 4 }}>
                              Coords: {selected.latitude}, {selected.longitude}
                            </div>
                          )}
                          <a
                            href={mapsUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="btn btn-gold btn-sm"
                            style={{ marginTop: 10 }}
                          >
                            Open in Google Maps <ExternalLink size={13} />
                          </a>
                        </>
                      ) : (
                        <div style={{ fontSize: 13, color: 'var(--choco-muted)' }}>No address provided (location step removed from checkout).</div>
                      )}
                    </div>
                  </div>

                  {/* Payment Verification Details */}
                  <div className="card" style={{ padding: 16, marginBottom: 18, background: '#FFFDFB' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 10 }}>
                      <div className="form-label">
                        <ShieldCheck size={15} style={{ display: 'inline', verticalAlign: '-3px', marginRight: 5, color: 'var(--success-text)' }} />
                        UPI Payment Verification
                      </div>
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        {selected.payment_status === 'Payment Pending' && (
                          <>
                            <button className="btn btn-gold btn-sm" onClick={() => handleVerifyPayment('approve')} disabled={busy}>
                              <CheckCircle2 size={14} /> Approve Payment &amp; Confirm Order
                            </button>
                            <button className="btn btn-danger btn-sm" onClick={() => handleVerifyPayment('reject')} disabled={busy}>
                              Reject Payment
                            </button>
                          </>
                        )}
                        {selected.payment_status === 'Payment Successful' && (
                          <button className="btn btn-outline btn-sm" onClick={handleMarkRefunded} disabled={busy}>
                            Mark Refunded
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="form-grid" style={{ fontSize: 13 }}>
                      <div>Method: <strong>{selected.payment_method || 'razorpay_online'}</strong></div>
                      <div>Status: <strong>{selected.payment_status}</strong></div>
                      <div>Gateway Order ID: <code>{selected.payment_gateway_order_id || '—'}</code></div>
                      <div>Transaction ID: <code>{selected.payment_transaction_id || '—'}</code></div>
                      <div className="form-group full">Verified At: <strong>{formatDateTime(selected.payment_verified_at)}</strong></div>
                    </div>
                  </div>

                  {/* Items */}
                  <div className="table-wrap" style={{ marginBottom: 18 }}>
                    <table className="table">
                      <thead>
                        <tr>
                          <th>Product &amp; Customizations</th>
                          <th>Qty</th>
                          <th style={{ textAlign: 'right' }}>Total</th>
                        </tr>
                      </thead>
                      <tbody>
                        {selected.items.map((item) => (
                          <tr key={item.id}>
                            <td>
                              <strong>{item.product_name}</strong>
                              <div style={{ fontSize: 12, color: 'var(--choco-muted)' }}>
                                {[item.selected_weight, item.selected_diet, item.selected_flavour, item.selected_cream].filter(Boolean).join(' • ')}
                              </div>
                              {item.cake_message && <div style={{ fontSize: 12, color: 'var(--gold-dark)' }}>Message: "{item.cake_message}"</div>}
                              {item.selected_decorations?.length > 0 && (
                                <div style={{ fontSize: 12, color: 'var(--choco-light)' }}>Decor: {item.selected_decorations.join(', ')}</div>
                              )}
                              {item.special_instructions && (
                                <div style={{ fontSize: 12, color: 'var(--choco-light)' }}>Note: {item.special_instructions}</div>
                              )}
                            </td>
                            <td>{item.quantity}</td>
                            <td style={{ textAlign: 'right', fontWeight: 700 }}>{formatMoney(item.line_total, settings.currency_symbol)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Status Controls & WhatsApp Notification */}
                  <div className="form-grid" style={{ alignItems: 'start', marginBottom: 18 }}>
                    <div className="card" style={{ padding: 16 }}>
                      <div className="form-label" style={{ marginBottom: 10 }}>Update Order Status</div>
                      <div className="chip-grid">
                        {ORDER_STATUSES.map((st) => (
                          <button
                            key={st}
                            type="button"
                            disabled={busy || selected.order_status === st}
                            className={`chip ${selected.order_status === st ? 'selected' : ''}`}
                            onClick={() => handleStatusChange(st)}
                          >
                            {selected.order_status === st && <CheckCircle2 size={13} />}
                            {st}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="card" style={{ padding: 16 }}>
                      <div className="form-label" style={{ marginBottom: 6 }}>WhatsApp Order Confirmations</div>
                      <div style={{ fontSize: 12.5, color: 'var(--choco-muted)', marginBottom: 12 }}>
                        Customer: <strong>{selected.whatsapp?.customerWhatsappNumber || selected.customer_whatsapp || selected.customer_mobile}</strong>
                        <br />
                        Owner/Branch: <strong>{selected.whatsapp?.ownerWhatsappNumber || settings.whatsapp_number || '—'}</strong>
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        {selected.whatsapp?.customerWhatsappUrl && (
                          <a
                            href={selected.whatsapp.customerWhatsappUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="btn btn-sm"
                            style={{ background: '#25D366', color: '#fff' }}
                          >
                            <MessageCircle size={15} /> Send Confirmed Msg to Customer
                          </a>
                        )}
                        {selected.whatsapp?.ownerWhatsappUrl && (
                          <a
                            href={selected.whatsapp.ownerWhatsappUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="btn btn-outline btn-sm"
                          >
                            <MessageCircle size={15} /> Send Confirmed Msg to Owner
                          </a>
                        )}
                      </div>
                    </div>
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      )}
      {/* Payment Confirmed — One-Click WhatsApp Popup for Customer & Owner */}
      {confirmedWaModal && (
        <div className="modal-backdrop" onClick={() => setConfirmedWaModal(null)}>
          <div className="modal-panel narrow" style={{ textAlign: 'center' }} onClick={(e) => e.stopPropagation()}>
            <div style={{ width: 54, height: 54, borderRadius: '50%', background: 'var(--success-bg)', color: 'var(--success-text)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 12px' }}>
              <CheckCircle2 size={30} />
            </div>
            <div className="section-kicker" style={{ marginBottom: 2 }}>{formatOrderId(confirmedWaModal.orderNumber)}</div>
            <h3 style={{ fontSize: '1.35rem', marginBottom: 6 }}>Payment Confirmed!</h3>
            <p style={{ fontSize: 13.5, color: 'var(--choco-muted)', marginTop: 0, marginBottom: 18 }}>
              Send the confirmed order message directly on WhatsApp to both the customer and the shop/branch owner:
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {confirmedWaModal.customerWhatsappUrl && (
                <a
                  href={confirmedWaModal.customerWhatsappUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="btn btn-lg"
                  style={{ background: '#25D366', color: '#fff' }}
                >
                  <MessageCircle size={18} />
                  Send to Customer ({confirmedWaModal.customerNumber})
                </a>
              )}
              {confirmedWaModal.ownerWhatsappUrl && (
                <a
                  href={confirmedWaModal.ownerWhatsappUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="btn btn-gold btn-lg"
                >
                  <MessageCircle size={18} />
                  Send to Owner / Branch ({confirmedWaModal.ownerNumber})
                </a>
              )}
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setConfirmedWaModal(null)}>
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {receiptOrder && (
        <OrderReceiptModal order={receiptOrder} onClose={() => setReceiptOrder(null)} />
      )}
    </div>
  );
}
