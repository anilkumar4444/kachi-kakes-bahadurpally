import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search, Calendar, Clock, Check, AlertCircle, FileText } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { apiRequest } from '../lib/api';
import { formatDateTime, formatMoney, formatOrderId, paymentStatusBadge } from '../lib/format';
import OrderReceiptModal from '../components/OrderReceiptModal';

const STEPS = ['Pending', 'Confirmed', 'Preparing', 'Ready for Pickup', 'Completed'];

export default function TrackOrderPage() {
  const { settings } = useStore();
  const [searchParams, setSearchParams] = useSearchParams();
  const [input, setInput] = useState(searchParams.get('order') || '');
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [showReceipt, setShowReceipt] = useState(false);

  const fetchOrder = async (code) => {
    const clean = String(code || '').trim().replace(/^#/, '');
    if (!clean) return;
    setLoading(true);
    setError('');
    try {
      const data = await apiRequest(`/orders/${encodeURIComponent(clean)}`);
      setOrder(data);
    } catch (err) {
      setOrder(null);
      setError(err.message || 'Order not found.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const code = searchParams.get('order');
    if (code) fetchOrder(code);
  }, []);

  const handleSubmit = (e) => {
    e.preventDefault();
    const clean = input.trim().replace(/^#/, '');
    setSearchParams({ order: clean });
    fetchOrder(clean);
  };

  const activeIdx = order ? STEPS.indexOf(order.order_status) : -1;

  return (
    <section className="section" style={{ paddingTop: 44 }}>
      <div className="container" style={{ maxWidth: 820 }}>
        <div style={{ textAlign: 'center', marginBottom: 28 }}>
          <div className="section-kicker">Live Pre-Order Status</div>
          <h1 className="section-title">Track Your Order</h1>
          <p className="section-desc" style={{ margin: '8px auto 0' }}>
            Enter your unique Order ID (e.g., <code>#kk1234</code>) from your order confirmation.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="card" style={{ display: 'flex', gap: 12, marginBottom: 24, flexWrap: 'wrap' }}>
          <div style={{ position: 'relative', flex: 1, minWidth: 220 }}>
            <Search size={16} style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', color: 'var(--choco-light)' }} />
            <input
              className="input"
              style={{ paddingLeft: 40 }}
              placeholder="Enter Order ID…"
              required
              value={input}
              onChange={(e) => setInput(e.target.value)}
            />
          </div>
          <button type="submit" className="btn btn-gold" disabled={loading}>
            {loading ? 'Searching…' : 'Track Order'}
          </button>
        </form>

        {error && (
          <div className="alert alert-danger">
            <AlertCircle size={18} />
            <span>{error}</span>
          </div>
        )}

        {order && (
          <div className="card fade-up">
            <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, marginBottom: 18 }}>
              <div>
                <div className="section-kicker" style={{ marginBottom: 2 }}>{formatOrderId(order.order_number)}</div>
                <h2 style={{ fontSize: '1.6rem' }}>{order.order_status}</h2>
                <div style={{ fontSize: 13, color: 'var(--choco-muted)', marginTop: 4 }}>
                  Placed on {formatDateTime(order.created_at)}
                </div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <span className={`badge ${paymentStatusBadge(order.payment_status)}`}>{order.payment_status}</span>
                <div style={{ fontSize: '1.25rem', fontWeight: 700, marginTop: 8 }}>
                  {formatMoney(order.total_amount, settings.currency_symbol)}
                </div>
              </div>
            </div>

            {order.order_status === 'Cancelled' ? (
              <div className="alert alert-danger" style={{ marginBottom: 20 }}>
                This order has been cancelled. If you paid online, please reach out to our bakery team for refund assistance.
              </div>
            ) : (
              <div className="timeline">
                {STEPS.map((step, idx) => {
                  const isDone = idx < activeIdx;
                  const isCurrent = idx === activeIdx;
                  return (
                    <div key={step} className={`timeline-step ${isDone ? 'done' : ''} ${isCurrent ? 'current' : ''}`}>
                      <div className="timeline-dot">{isDone ? <Check size={15} /> : idx + 1}</div>
                      <div style={{ fontSize: 12.5, fontWeight: isCurrent || isDone ? 700 : 500, color: isCurrent ? 'var(--choco-deep)' : 'var(--choco-muted)' }}>
                        {step}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="form-grid" style={{ background: 'var(--cream-soft)', borderRadius: 14, padding: 16, marginBottom: 18 }}>
              <div>
                <div style={{ fontSize: 12, color: 'var(--choco-light)', fontWeight: 700 }}>Schedule</div>
                <div style={{ fontWeight: 700, marginTop: 3 }}><Calendar size={13} style={{ display: 'inline', verticalAlign: '-2px' }} /> December 31, 2026</div>
                <div style={{ fontSize: 13, color: 'var(--choco-muted)' }}><Clock size={13} style={{ display: 'inline', verticalAlign: '-2px' }} /> {order.pickup_slot_label}</div>
                {order.branch_name && (
                  <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--gold-dark)', marginTop: 4 }}>Branch: {order.branch_name}</div>
                )}
              </div>
              <div>
                <div style={{ fontSize: 12, color: 'var(--choco-light)', fontWeight: 700 }}>Items</div>
                {order.items.map((item) => (
                  <div key={item.id} style={{ fontSize: 13.5, fontWeight: 600 }}>
                    {item.quantity} × {item.product_name} ({item.selected_weight})
                  </div>
                ))}
              </div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button type="button" className="btn btn-gold btn-sm" onClick={() => setShowReceipt(true)}>
                <FileText size={15} /> View / Download Receipt
              </button>
            </div>
          </div>
        )}
      </div>

      {showReceipt && order && (
        <OrderReceiptModal order={order} onClose={() => setShowReceipt(false)} />
      )}
    </section>
  );
}
