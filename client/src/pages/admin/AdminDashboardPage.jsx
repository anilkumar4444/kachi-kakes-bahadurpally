import { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import {
  LayoutDashboard, ShoppingBag, Cake, Clock, Settings,
  LogOut, ExternalLink, Sparkles, ShieldCheck, MailCheck, Layers, MapPin
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { apiRequest } from '../../lib/api';
import { formatDateTime, formatMoney, formatOrderId, orderStatusBadge, paymentStatusBadge } from '../../lib/format';
import AdminOrdersTab from './AdminOrdersTab';
import AdminCategorySummaryTab from './AdminCategorySummaryTab';
import AdminProductsTab from './AdminProductsTab';
import AdminBranchesTab from './AdminBranchesTab';
import AdminSlotsTab from './AdminSlotsTab';
import AdminSettingsTab from './AdminSettingsTab';

const TABS = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'orders', label: 'Orders', icon: ShoppingBag },
  { id: 'category-qty', label: 'Category Qty', icon: Layers },
  { id: 'products', label: 'Products & Menu', icon: Cake },
  { id: 'branches', label: 'Branches', icon: MapPin },
  { id: 'slots', label: 'Pickup Slots', icon: Clock },
  { id: 'settings', label: 'Settings', icon: Settings }
];

export default function AdminDashboardPage() {
  const { settings, admin, adminChecked, logoutAdmin } = useStore();
  const [tab, setTab] = useState('overview');
  const [overview, setOverview] = useState(null);

  const loadOverview = () => {
    apiRequest('/admin/overview', { auth: true })
      .then(setOverview)
      .catch(() => {});
  };

  useEffect(() => {
    if (admin && tab === 'overview') {
      loadOverview();
    }
  }, [admin, tab]);

  if (!adminChecked) {
    return <div style={{ padding: 48, textAlign: 'center' }}>Checking admin session…</div>;
  }

  if (!admin) {
    return <Navigate to="/admin/login" replace />;
  }

  return (
    <div className="admin-shell">
      <aside className="admin-sidebar">
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div className="brand-mark" style={{ width: 38, height: 38 }}><Sparkles size={18} /></div>
            <div>
              <div style={{ fontFamily: 'var(--font-display)', fontSize: 16, fontWeight: 700, color: '#FFF9F2' }}>{settings.shop_name}</div>
              <div style={{ fontSize: 10.5, letterSpacing: 1.2, textTransform: 'uppercase', color: 'var(--gold-light)' }}>Admin Portal</div>
            </div>
          </div>
        </div>

        <nav className="admin-nav">
          {TABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              className={`admin-nav-btn ${tab === id ? 'active' : ''}`}
              onClick={() => setTab(id)}
            >
              <Icon size={17} /> {label}
            </button>
          ))}
        </nav>

        <div style={{ marginTop: 'auto', borderTop: '1px solid rgba(255,249,242,0.12)', paddingTop: 16 }}>
          <div style={{ fontSize: 12.5, fontWeight: 600, color: '#FFF9F2', marginBottom: 2 }}>{admin.name}</div>
          <div style={{ fontSize: 11.5, color: '#C5ACA0', marginBottom: 12 }}>{admin.email}</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <Link to="/" className="admin-nav-btn" style={{ padding: '8px 12px', fontSize: 13 }}>
              <ExternalLink size={14} /> View Storefront
            </Link>
            <button className="admin-nav-btn" style={{ padding: '8px 12px', fontSize: 13, color: '#F3B4B4' }} onClick={logoutAdmin}>
              <LogOut size={14} /> Sign Out
            </button>
          </div>
        </div>
      </aside>

      <main className="admin-main">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 24 }}>
          <div>
            <div className="section-kicker" style={{ marginBottom: 2 }}>December 31, 2026 Operations</div>
            <h1 style={{ fontSize: '1.9rem' }}>{TABS.find((t) => t.id === tab)?.label}</h1>
          </div>
        </div>

        {tab === 'overview' && overview && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
            <div className="kpi-grid">
              <div className="kpi-card">
                <div className="kpi-label">Total Orders</div>
                <div className="kpi-value">{overview.stats.total_orders}</div>
              </div>
              <div className="kpi-card" style={{ borderColor: 'var(--gold)' }}>
                <div className="kpi-label">Verified Revenue</div>
                <div className="kpi-value">{formatMoney(overview.stats.total_revenue, settings.currency_symbol)}</div>
              </div>
              <div className="kpi-card">
                <div className="kpi-label">Pending Orders</div>
                <div className="kpi-value">{overview.stats.pending_orders}</div>
              </div>
              <div className="kpi-card">
                <div className="kpi-label">Confirmed Orders</div>
                <div className="kpi-value">{overview.stats.confirmed_orders}</div>
              </div>
              <div className="kpi-card">
                <div className="kpi-label">Completed Orders</div>
                <div className="kpi-value">{overview.stats.completed_orders}</div>
              </div>
              <div className="kpi-card">
                <div className="kpi-label">Payment Pending</div>
                <div className="kpi-value">{overview.stats.payment_pending}</div>
              </div>
            </div>

            <div className="form-grid">
              <div className="alert alert-success">
                <ShieldCheck size={18} />
                <span>
                  <strong>Payment Mode:</strong> Shop Owner UPI / QR Code (Manual confirmation inside <strong>Orders</strong>)
                </span>
              </div>
              <div className="alert alert-success">
                <MailCheck size={18} />
                <span>
                  <strong>Customer Alerts:</strong> WhatsApp Order Confirmations &amp; Updates Active
                </span>
              </div>
            </div>

            <div className="split-layout">
              <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
                <div style={{ padding: '18px 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--border)' }}>
                  <h3 style={{ fontSize: '1.15rem' }}>Recent Orders</h3>
                  <button className="btn btn-outline btn-sm" onClick={() => setTab('orders')}>View All</button>
                </div>
                <div className="table-wrap">
                  <table className="table">
                    <thead><tr><th>Order</th><th>Customer</th><th>Total</th><th>Payment</th><th>Status</th></tr></thead>
                    <tbody>
                      {overview.recent_orders.length === 0 ? (
                        <tr><td colSpan={5} style={{ textAlign: 'center', padding: 28, color: 'var(--choco-muted)' }}>No orders placed yet.</td></tr>
                      ) : overview.recent_orders.map((o) => (
                        <tr key={o.id}>
                          <td><strong>{formatOrderId(o.order_number)}</strong><div style={{ fontSize: 11, color: 'var(--choco-light)' }}>{formatDateTime(o.created_at)}</div></td>
                          <td>{o.customer_name}</td>
                          <td><strong>{formatMoney(o.total_amount, settings.currency_symbol)}</strong></td>
                          <td><span className={`badge ${paymentStatusBadge(o.payment_status)}`}>{o.payment_status}</span></td>
                          <td><span className={`badge ${orderStatusBadge(o.order_status)}`}>{o.order_status}</span></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                  <h3 style={{ fontSize: '1.15rem' }}>Dec 31 Slot Capacity</h3>
                  <button className="btn btn-outline btn-sm" onClick={() => setTab('slots')}>Manage</button>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  {overview.slots.map((s) => {
                    const pct = Math.min(100, Math.round((s.booked_orders / Math.max(1, s.max_orders)) * 100));
                    return (
                      <div key={s.id}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 4 }}>
                          <strong>{s.label}</strong>
                          <span>{s.booked_orders} / {s.max_orders}</span>
                        </div>
                        <div style={{ height: 8, background: '#EEE4D8', borderRadius: 99, overflow: 'hidden' }}>
                          <div style={{ height: '100%', width: `${pct}%`, background: s.booked_orders >= s.max_orders ? '#C24141' : 'var(--gold)' }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}

        {tab === 'orders' && <AdminOrdersTab />}
        {tab === 'category-qty' && <AdminCategorySummaryTab />}
        {tab === 'products' && <AdminProductsTab />}
        {tab === 'branches' && <AdminBranchesTab />}
        {tab === 'slots' && <AdminSlotsTab />}
        {tab === 'settings' && <AdminSettingsTab />}
      </main>
    </div>
  );
}
