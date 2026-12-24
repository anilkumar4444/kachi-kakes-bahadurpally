import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import QRCode from 'qrcode';
import {
  Calendar, Clock, Store, Truck, CheckCircle2,
  AlertCircle, QrCode, Copy, Check, Smartphone, X, ArrowRight, MapPin, ShieldCheck, Lock
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { apiRequest } from '../lib/api';
import { formatMoney, formatOrderId } from '../lib/format';

const TARGET_DATE = '2026-12-31';

const UPI_APPS = [
  { id: 'upi', label: 'UPI' },
  { id: 'google_pay', label: 'Google Pay' },
  { id: 'phonepe', label: 'PhonePe' },
  { id: 'paytm', label: 'Paytm' }
];

export default function CheckoutPage() {
  const navigate = useNavigate();
  const { settings, cart, pickupPref, setPickupPref, clearCart, notify } = useStore();

  const [slots, setSlots] = useState([]);
  const [branches, setBranches] = useState([]);
  const [quote, setQuote] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const [upiApp, setUpiApp] = useState('upi');
  const [paymentOption, setPaymentOption] = useState(settings.razorpay_configured ? 'razorpay' : 'manual_upi');
  const [qrModalOrder, setQrModalOrder] = useState(null);
  const [generatedQrUrl, setGeneratedQrUrl] = useState('');
  const [copiedUpi, setCopiedUpi] = useState(false);

  useEffect(() => {
    if (settings.razorpay_configured) {
      setPaymentOption('razorpay');
    }
  }, [settings.razorpay_configured]);

  const idempotencyKey = useMemo(() => {
    const raw = `${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
    return `vc-${raw}`;
  }, []);

  const [form, setForm] = useState({
    customerName: '',
    customerMobile: '',
    customerWhatsapp: '',
    customerEmail: '',
    fulfillmentType: settings.home_delivery_enabled ? (pickupPref.fulfillmentType || 'pickup') : 'pickup',
    pickupDate: TARGET_DATE,
    pickupSlotId: pickupPref.slotId || '',
    branchId: '',
    orderNotes: ''
  });

  const showError = (msg) => {
    setError(msg);
    notify(msg, 'error');
  };

  useEffect(() => {
    apiRequest('/branches')
      .then((rows) => {
        setBranches(rows);
        if (rows.length > 0) {
          setForm((p) => (p.branchId ? p : { ...p, branchId: rows[0].id }));
        }
      })
      .catch(() => setBranches([]));

    apiRequest('/pickup-slots')
      .then((rows) => {
        setSlots(rows);
        if (!form.pickupSlotId) {
          const firstOpen = rows.find((s) => !s.is_full);
          if (firstOpen) {
            setForm((p) => ({ ...p, pickupSlotId: firstOpen.id }));
            setPickupPref({
              fulfillmentType: form.fulfillmentType,
              slotId: firstOpen.id,
              slotLabel: firstOpen.label
            });
          }
        }
      })
      .catch(() => setSlots([]));
  }, []);

  useEffect(() => {
    if (cart.length === 0) return;
    apiRequest('/quote', {
      method: 'POST',
      body: {
        fulfillmentType: form.fulfillmentType,
        items: cart.map((i) => ({
          productId: i.productId,
          quantity: i.quantity,
          customization: i.customization
        }))
      }
    })
      .then(setQuote)
      .catch(() => setQuote(null));
  }, [cart, form.fulfillmentType]);

  const activeBranch = branches.find((b) => Number(b.id) === Number(form.branchId)) || null;
  const effectiveQrUrl = qrModalOrder?.branch?.payment_qr_url || activeBranch?.payment_qr_url || settings.payment_qr_url || '';
  const effectiveUpiId = qrModalOrder?.branch?.upi_id || activeBranch?.upi_id || settings.upi_id || '';

  // Generate exact-amount UPI QR if neither branch nor shop owner has uploaded a custom QR image
  useEffect(() => {
    if (!qrModalOrder || effectiveQrUrl || !effectiveUpiId) {
      setGeneratedQrUrl('');
      return;
    }
    const upiUri = `upi://pay?pa=${encodeURIComponent(effectiveUpiId)}&pn=${encodeURIComponent(qrModalOrder.branch?.name || settings.shop_name)}&am=${Number(qrModalOrder.totalAmount).toFixed(2)}&cu=INR&tn=${encodeURIComponent(`Order ${qrModalOrder.orderNumber}`)}`;
    QRCode.toDataURL(upiUri, { width: 240, margin: 2, color: { dark: '#24140D', light: '#FFFFFF' } })
      .then(setGeneratedQrUrl)
      .catch(() => setGeneratedQrUrl(''));
  }, [qrModalOrder, effectiveQrUrl, effectiveUpiId, settings.shop_name]);

  const setField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const handleSelectSlot = (slot) => {
    if (slot.is_full) return;
    setField('pickupSlotId', slot.id);
    setPickupPref({
      fulfillmentType: form.fulfillmentType,
      slotId: slot.id,
      slotLabel: slot.label
    });
  };

  const handleFulfillmentChange = (type) => {
    setField('fulfillmentType', type);
    setPickupPref((prev) => ({ ...prev, fulfillmentType: type }));
  };

  const copyUpiId = async () => {
    if (!effectiveUpiId) return;
    try {
      await navigator.clipboard.writeText(effectiveUpiId);
      setCopiedUpi(true);
      notify('UPI ID copied to clipboard!');
      setTimeout(() => setCopiedUpi(false), 2000);
    } catch {
      notify('Could not copy UPI ID.', 'error');
    }
  };

  const verifyWithBackend = async ({ orderNumber, razorpay_order_id, razorpay_payment_id, razorpay_signature }) => {
    const verifyRes = await apiRequest('/payments/verify', {
      method: 'POST',
      body: { orderNumber, razorpay_order_id, razorpay_payment_id, razorpay_signature }
    });
    if (!verifyRes.verified) {
      throw new Error(verifyRes.error || 'Payment verification failed on server.');
    }
    clearCart();
    notify('Payment verified! Order automatically confirmed.');
    navigate(`/order-confirmation/${orderNumber}`);
  };

  const openRazorpayCheckout = (orderData) => {
    const { payment, orderNumber, totalAmount } = orderData;
    if (!window.Razorpay) {
      showError('Razorpay checkout failed to load. Please refresh and check your internet connection.');
      setSubmitting(false);
      return;
    }
    const rzp = new window.Razorpay({
      key: payment.keyId,
      amount: payment.amount,
      currency: payment.currency || 'INR',
      name: settings.shop_name,
      description: `NYE 2026 Order ${formatOrderId(orderNumber)}`,
      order_id: payment.gatewayOrderId,
      prefill: {
        name: form.customerName.trim(),
        email: form.customerEmail.trim() || undefined,
        contact: form.customerMobile.trim()
      },
      notes: { order_number: orderNumber, branch: activeBranch?.name || '' },
      config: {
        display: {
          blocks: {
            upi_block: {
              name: 'Pay via UPI / QR Code (GPay, PhonePe, Paytm)',
              instruments: [{ method: 'upi' }]
            }
          },
          sequence: ['block.upi_block'],
          preferences: { show_default_blocks: true }
        }
      },
      theme: { color: '#3B2318' },
      handler: async (response) => {
        try {
          await verifyWithBackend({
            orderNumber,
            razorpay_order_id: response.razorpay_order_id,
            razorpay_payment_id: response.razorpay_payment_id,
            razorpay_signature: response.razorpay_signature
          });
        } catch (err) {
          showError(err.message);
        } finally {
          setSubmitting(false);
        }
      },
      modal: {
        ondismiss: async () => {
          await apiRequest('/payments/mark-failed', { method: 'POST', body: { orderNumber } }).catch(() => {});
          showError(`Payment cancelled for ${formatOrderId(orderNumber)} (${formatMoney(totalAmount, settings.currency_symbol)}). Slot released.`);
          setSubmitting(false);
        }
      }
    });
    rzp.on('payment.failed', async (resp) => {
      await apiRequest('/payments/mark-failed', { method: 'POST', body: { orderNumber } }).catch(() => {});
      showError(`Payment failed: ${resp.error?.description || 'Gateway declined payment.'}`);
      setSubmitting(false);
    });
    rzp.open();
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (branches.length > 0 && !form.branchId) {
      showError('Please select which branch you want to order from.');
      return;
    }

    if (!form.pickupSlotId) {
      showError('Please choose a pickup/delivery time slot for December 31, 2026.');
      return;
    }

    setSubmitting(true);
    try {
      const orderData = await apiRequest('/orders', {
        method: 'POST',
        body: {
          idempotencyKey,
          customerName: form.customerName.trim(),
          customerMobile: form.customerMobile.trim(),
          customerWhatsapp: (form.customerWhatsapp || form.customerMobile).trim(),
          customerEmail: form.customerEmail.trim(),
          fulfillmentType: form.fulfillmentType,
          pickupDate: TARGET_DATE,
          pickupSlotId: Number(form.pickupSlotId),
          branchId: form.branchId ? Number(form.branchId) : null,
          orderNotes: form.orderNotes.trim(),
          checkoutPaymentOption: paymentOption,
          paymentMethod: upiApp,
          items: cart.map((i) => ({
            productId: i.productId,
            quantity: i.quantity,
            customization: i.customization
          }))
        }
      });

      if (orderData.mode === 'razorpay' && orderData.payment) {
        openRazorpayCheckout(orderData);
      } else {
        setQrModalOrder({
          orderNumber: orderData.orderNumber,
          totalAmount: orderData.totalAmount,
          paymentMethod: orderData.paymentMethod || upiApp,
          branch: orderData.branch || activeBranch
        });
        setSubmitting(false);
      }
    } catch (err) {
      showError(err.message || 'Could not place your order. Please try again.');
      setSubmitting(false);
    }
  };

  const handleFinishOrder = () => {
    if (!qrModalOrder) return;
    const orderNumber = qrModalOrder.orderNumber;
    clearCart();
    setQrModalOrder(null);
    notify('Order submitted! Awaiting manual confirmation by the shop.');
    navigate(`/order-confirmation/${orderNumber}`);
  };

  if (cart.length === 0 && !qrModalOrder) {
    return (
      <section className="section">
        <div className="container" style={{ maxWidth: 620 }}>
          <div className="card" style={{ textAlign: 'center', padding: 48 }}>
            <h2>No items to checkout</h2>
            <p style={{ color: 'var(--choco-muted)' }}>Add your favourite New Year's Eve cakes first.</p>
            <Link to="/menu" className="btn btn-gold">Go to Menu</Link>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="section" style={{ paddingTop: 38 }}>
      <div className="container">
        <div style={{ marginBottom: 24 }}>
          <div className="section-kicker">Exclusively December 31, 2026</div>
          <h1 className="section-title">Checkout</h1>
        </div>

        {settings.ordering_window && !settings.ordering_window.allowed && (
          <div className="alert alert-danger" style={{ marginBottom: 20 }}>
            <AlertCircle size={18} />
            <span>{settings.ordering_window?.reason || 'Online pre-ordering is currently paused.'}</span>
          </div>
        )}

        {error && (
          <div className="alert alert-danger" style={{ marginBottom: 20 }}>
            <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 2 }} />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="checkout-layout">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
            {/* 1. Customer Information */}
            <div className="card">
              <h3 style={{ fontSize: '1.3rem', marginBottom: 16 }}>1. Customer Information</h3>
              <div className="form-grid">
                <div className="form-group">
                  <label className="form-label">Full Name <span className="req">*</span></label>
                  <input
                    className="input"
                    required
                    placeholder="e.g., Priya Sharma"
                    value={form.customerName}
                    onChange={(e) => setField('customerName', e.target.value)}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Mobile Number <span className="req">*</span></label>
                  <input
                    className="input"
                    type="tel"
                    required
                    placeholder="+91 98765 43210"
                    value={form.customerMobile}
                    onChange={(e) => setField('customerMobile', e.target.value)}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">WhatsApp Number <span className="req">*</span></label>
                  <input
                    className="input"
                    type="tel"
                    required
                    placeholder="e.g., 919876543210"
                    value={form.customerWhatsapp}
                    onChange={(e) => setField('customerWhatsapp', e.target.value)}
                  />
                  <span className="input-hint">Used for WhatsApp order confirmation &amp; pickup updates.</span>
                </div>
                <div className="form-group">
                  <label className="form-label">Email Address (Optional)</label>
                  <input
                    className="input"
                    type="email"
                    placeholder="you@example.com"
                    value={form.customerEmail}
                    onChange={(e) => setField('customerEmail', e.target.value)}
                  />
                </div>
              </div>
            </div>

            {/* 2. Branch, Fulfillment & Slot Selection */}
            <div className="card">
              <h3 style={{ fontSize: '1.3rem', marginBottom: 16 }}>2. Branch, Fulfillment &amp; December 31st Slot</h3>

              {branches.length > 0 && (
                <div style={{ marginBottom: 18 }}>
                  <div className="form-label" style={{ marginBottom: 8 }}>
                    <MapPin size={14} style={{ display: 'inline', verticalAlign: '-2px', marginRight: 5 }} />
                    Select Branch to Order From <span className="req">*</span>
                  </div>
                  <div className="slot-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))' }}>
                    {branches.map((b) => (
                      <button
                        key={b.id}
                        type="button"
                        className={`slot-card ${Number(form.branchId) === Number(b.id) ? 'selected' : ''}`}
                        onClick={() => setField('branchId', b.id)}
                        style={{ padding: 14 }}
                      >
                        <div style={{ fontWeight: 700, fontSize: 14, color: 'var(--choco-deep)' }}>{b.name}</div>
                        {b.address && <div style={{ fontSize: 12, color: 'var(--choco-muted)', marginTop: 3 }}>{b.address}</div>}
                        {b.phone && <div style={{ fontSize: 11.5, color: 'var(--gold-dark)', marginTop: 3, fontWeight: 600 }}>{b.phone}</div>}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div style={{ display: 'grid', gridTemplateColumns: settings.home_delivery_enabled ? '1fr 1fr' : '1fr', gap: 12, marginBottom: 18 }}>
                <button
                  type="button"
                  className={`slot-card ${form.fulfillmentType === 'pickup' ? 'selected' : ''}`}
                  onClick={() => handleFulfillmentChange('pickup')}
                  style={{ display: 'flex', alignItems: 'center', gap: 12, padding: 14 }}
                >
                  <Store size={20} color="#9C721F" />
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 14 }}>Shop Pickup</div>
                    <div style={{ fontSize: 12, color: 'var(--choco-muted)' }}>Free &bull; Collect at bakery</div>
                  </div>
                </button>

                {settings.home_delivery_enabled && (
                  <button
                    type="button"
                    className={`slot-card ${form.fulfillmentType === 'delivery' ? 'selected' : ''}`}
                    onClick={() => handleFulfillmentChange('delivery')}
                    style={{ display: 'flex', alignItems: 'center', gap: 12, padding: 14 }}
                  >
                    <Truck size={20} color="#9C721F" />
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 14 }}>Home Delivery</div>
                      <div style={{ fontSize: 12, color: 'var(--choco-muted)' }}>
                        {formatMoney(settings.delivery_charge, settings.currency_symbol)}
                        {settings.free_delivery_threshold > 0
                          ? ` (Free above ${formatMoney(settings.free_delivery_threshold, settings.currency_symbol)})`
                          : ''}
                      </div>
                    </div>
                  </button>
                )}
              </div>

              <div className="form-grid" style={{ marginBottom: 16 }}>
                <div className="form-group full">
                  <label className="form-label">
                    <Calendar size={14} style={{ display: 'inline', verticalAlign: '-2px', marginRight: 5 }} />
                    Pickup / Delivery Date (Locked to New Year's Eve)
                  </label>
                  <input
                    type="date"
                    className="input"
                    value={TARGET_DATE}
                    min={TARGET_DATE}
                    max={TARGET_DATE}
                    readOnly
                    style={{ background: '#F6EDE3', fontWeight: 700, cursor: 'not-allowed' }}
                  />
                  <span className="input-hint">
                    This store accepts pre-orders exclusively for <strong>December 31, 2026</strong>.
                  </span>
                </div>
              </div>

              <div className="form-label" style={{ marginBottom: 8 }}>
                <Clock size={14} style={{ display: 'inline', verticalAlign: '-2px', marginRight: 5 }} />
                Select Time Slot <span className="req">*</span>
              </div>
              <div className="slot-grid">
                {slots.map((slot) => (
                  <button
                    key={slot.id}
                    type="button"
                    className={`slot-card ${Number(form.pickupSlotId) === Number(slot.id) ? 'selected' : ''}`}
                    disabled={slot.is_full}
                    onClick={() => handleSelectSlot(slot)}
                  >
                    <div style={{ fontWeight: 700, fontSize: 13.5 }}>{slot.label}</div>
                    <div style={{ fontSize: 11.5, marginTop: 4, color: slot.is_full ? '#9B2C2C' : 'var(--success-text)', fontWeight: 600 }}>
                      {slot.is_full ? 'Fully Booked' : `${slot.remaining} slot(s) left`}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* 3. Order Notes */}
            <div className="card">
              <h3 style={{ fontSize: '1.3rem', marginBottom: 14 }}>3. Order Notes</h3>
              <div className="form-group" style={{ marginBottom: 14 }}>
                <label className="form-label">Order Notes (Optional)</label>
                <textarea
                  className="textarea"
                  placeholder="Special requests, pickup instructions, or celebration notes…"
                  value={form.orderNotes}
                  onChange={(e) => setField('orderNotes', e.target.value)}
                />
              </div>

              {settings.razorpay_configured && (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 14 }}>
                  <button
                    type="button"
                    className={`slot-card ${paymentOption === 'razorpay' ? 'selected' : ''}`}
                    onClick={() => setPaymentOption('razorpay')}
                    style={{ padding: 14 }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: 14 }}>
                      <ShieldCheck size={18} color="#1C6B3F" /> Instant Auto-Confirm
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--choco-muted)', marginTop: 4 }}>
                      Pay via UPI / QR, GPay, PhonePe, Cards (Razorpay)
                    </div>
                  </button>

                  <button
                    type="button"
                    className={`slot-card ${paymentOption === 'manual_upi' ? 'selected' : ''}`}
                    onClick={() => setPaymentOption('manual_upi')}
                    style={{ padding: 14 }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: 14 }}>
                      <QrCode size={18} color="#9C721F" /> Shop QR (Manual)
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--choco-muted)', marginTop: 4 }}>
                      Scan shop QR &bull; Owner verifies manually
                    </div>
                  </button>
                </div>
              )}

              <div className={`alert ${paymentOption === 'razorpay' && settings.razorpay_configured ? 'alert-success' : 'alert-info'}`} style={{ fontSize: 12.5 }}>
                <span>
                  {paymentOption === 'razorpay' && settings.razorpay_configured ? (
                    <>
                      <strong>Automatic Confirmation:</strong> As soon as your payment succeeds in Razorpay (UPI/QR/Card), our server verifies the signature, marks your order <strong>Confirmed &amp; PAID</strong>, and generates your receipt automatically.
                    </>
                  ) : (
                    <>
                      Click <strong>Place Pre-Order &amp; Show QR</strong> to open the shop owner's payment QR code. After you pay, your order stays <strong>Pending Verification</strong> until the shop owner manually confirms receipt in <strong>Admin → Orders</strong>.
                    </>
                  )}
                </span>
              </div>
            </div>
          </div>

          {/* Right Summary Sidebar */}
          <div className="card sticky-card">
            <h3 style={{ fontSize: '1.35rem', marginBottom: 14 }}>Order Summary</h3>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, maxHeight: 280, overflowY: 'auto', marginBottom: 14 }}>
              {cart.map((item) => (
                <div key={item.key} style={{ display: 'flex', justifyContent: 'space-between', gap: 10, fontSize: 13.5, paddingBottom: 10, borderBottom: '1px solid #F0E6DC' }}>
                  <div>
                    <div style={{ fontWeight: 700, color: 'var(--choco-deep)' }}>
                      {item.quantity} × {item.name}
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--choco-light)' }}>
                      {[item.customization?.weight, item.customization?.diet, item.customization?.flavour].filter(Boolean).join(' • ')}
                    </div>
                  </div>
                  <strong style={{ whiteSpace: 'nowrap' }}>
                    {formatMoney(item.unitPrice * item.quantity, settings.currency_symbol)}
                  </strong>
                </div>
              ))}
            </div>

            {quote ? (
              <>
                <div className="summary-row">
                  <span>Base Subtotal</span>
                  <strong>{formatMoney(quote.subtotal, settings.currency_symbol)}</strong>
                </div>
                {quote.customization_total > 0 && (
                  <div className="summary-row">
                    <span>Customizations &amp; Weight</span>
                    <strong>{formatMoney(quote.customization_total, settings.currency_symbol)}</strong>
                  </div>
                )}
                {form.fulfillmentType === 'delivery' && (
                  <div className="summary-row">
                    <span>Delivery Charge</span>
                    <strong>
                      {quote.delivery_charge > 0 ? formatMoney(quote.delivery_charge, settings.currency_symbol) : 'FREE'}
                    </strong>
                  </div>
                )}
                <div className="summary-row">
                  <span>GST / Taxes ({quote.tax_rate_percent}%)</span>
                  <strong>{formatMoney(quote.tax_amount, settings.currency_symbol)}</strong>
                </div>
                <div className="summary-row summary-total">
                  <span>Total Payable</span>
                  <span>{formatMoney(quote.total_amount, settings.currency_symbol)}</span>
                </div>
              </>
            ) : (
              <div className="summary-row summary-total">
                <span>Total Payable</span>
                <span>Calculating…</span>
              </div>
            )}

            {error && (
              <div className="alert alert-danger" style={{ marginTop: 14, fontSize: 12.5 }}>
                <AlertCircle size={15} style={{ flexShrink: 0, marginTop: 2 }} />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              className="btn btn-gold btn-lg"
              style={{ width: '100%', marginTop: 16 }}
              disabled={submitting || (settings.ordering_window && !settings.ordering_window.allowed)}
            >
              {paymentOption === 'razorpay' && settings.razorpay_configured ? <Lock size={16} /> : <QrCode size={17} />}
              {submitting
                ? (paymentOption === 'razorpay' && settings.razorpay_configured ? 'Opening Payment…' : 'Opening Payment QR…')
                : (paymentOption === 'razorpay' && settings.razorpay_configured ? 'Pay & Confirm Automatically' : 'Place Pre-Order & Show QR')}
            </button>

            <div style={{ display: 'flex', justifyContent: 'center', gap: 14, marginTop: 14, fontSize: 11.5, color: 'var(--choco-light)' }}>
              <span><Smartphone size={12} style={{ display: 'inline', verticalAlign: '-2px' }} /> Scan Owner QR &bull; Manual Confirmation</span>
            </div>
          </div>
        </form>
      </div>

      {/* Shop Owner QR Code Modal */}
      {qrModalOrder && (
        <div className="modal-backdrop">
          <div className="modal-panel narrow" style={{ textAlign: 'center' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, textAlign: 'left' }}>
              <div>
                <div className="section-kicker" style={{ marginBottom: 2 }}>Manual Confirmation &bull; {settings.shop_name}</div>
                <h3 style={{ fontSize: '1.35rem' }}>Scan Shop Owner QR Code</h3>
              </div>
              <button className="icon-btn" onClick={handleFinishOrder} aria-label="Close">
                <X size={18} />
              </button>
            </div>

            <div style={{ background: 'var(--choco-deep)', color: 'var(--cream)', padding: '14px 18px', borderRadius: 14, marginBottom: 16 }}>
              <div style={{ fontSize: 12, color: 'var(--gold-light)' }}>Order ID: {formatOrderId(qrModalOrder.orderNumber)}</div>
              <div style={{ fontSize: '1.85rem', fontFamily: 'var(--font-display)', fontWeight: 700, marginTop: 2 }}>
                {formatMoney(qrModalOrder.totalAmount, settings.currency_symbol)}
              </div>
              <div style={{ fontSize: 11.5, color: '#E3CFC2', marginTop: 2, textTransform: 'uppercase', letterSpacing: 0.6 }}>
                Scan with any UPI App
              </div>
            </div>

            <div style={{ background: 'var(--cream-soft)', border: '1.5px solid var(--gold)', borderRadius: 16, padding: 18, marginBottom: 16 }}>
              {qrModalOrder.branch?.name && (
                <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--gold-dark)', marginBottom: 10 }}>
                  Branch: {qrModalOrder.branch.name}
                </div>
              )}
              {effectiveQrUrl ? (
                <div style={{ display: 'inline-block', background: '#fff', padding: 10, borderRadius: 14, border: '2px solid var(--gold)' }}>
                  <img
                    src={effectiveQrUrl}
                    alt={`${qrModalOrder.branch?.name || settings.shop_name} Payment QR Code`}
                    style={{ width: 220, height: 220, objectFit: 'contain', display: 'block', borderRadius: 8 }}
                  />
                </div>
              ) : generatedQrUrl ? (
                <div style={{ display: 'inline-block', background: '#fff', padding: 10, borderRadius: 14, border: '2px solid var(--gold)' }}>
                  <img
                    src={generatedQrUrl}
                    alt={`UPI QR Code for ${qrModalOrder.branch?.name || settings.shop_name}`}
                    style={{ width: 220, height: 220, display: 'block', borderRadius: 8 }}
                  />
                </div>
              ) : (
                <div style={{ padding: '22px 14px', background: '#fff', borderRadius: 12, border: '1.5px dashed var(--border-strong)' }}>
                  <QrCode size={44} color="#9C721F" style={{ margin: '0 auto 8px' }} />
                  <div style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--choco-deep)' }}>No Payment QR Code Added Yet</div>
                  <div style={{ fontSize: 12, color: 'var(--choco-muted)', marginTop: 4 }}>
                    Upload your QR code or set your UPI ID in <strong>Admin → Branches / Settings</strong>.
                  </div>
                </div>
              )}

              {effectiveUpiId && (
                <div style={{ marginTop: 14 }}>
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, background: '#fff', border: '1px solid var(--border)', borderRadius: 999, padding: '6px 8px 6px 14px' }}>
                    <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--choco-deep)' }}>UPI ID: {effectiveUpiId}</span>
                    <button
                      type="button"
                      onClick={copyUpiId}
                      className="btn btn-outline btn-sm"
                      style={{ padding: '4px 10px', fontSize: 11.5 }}
                    >
                      {copiedUpi ? <Check size={12} /> : <Copy size={12} />}
                      {copiedUpi ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                </div>
              )}
            </div>

            <p style={{ fontSize: 12.5, color: 'var(--choco-muted)', margin: '0 0 16px' }}>
              After completing your payment, click below. Your order will stay <strong>Payment Pending</strong> until the shop owner manually confirms it in <strong>Admin → Orders</strong>.
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <button type="button" className="btn btn-gold btn-lg" onClick={handleFinishOrder}>
                <CheckCircle2 size={17} /> I Have Paid — Submit for Manual Confirmation
              </button>
              <button type="button" className="btn btn-outline btn-sm" onClick={handleFinishOrder}>
                View Order Details <ArrowRight size={14} />
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

function manualQrOrderLabel(val) {
  return val || '';
}
