import { Fragment, useEffect, useState } from 'react';
import { ChevronDown, ChevronRight, Download, Printer, RefreshCw, Layers } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { apiRequest } from '../../lib/api';
import { formatMoney } from '../../lib/format';

export default function AdminCategorySummaryTab() {
  const { settings, notify } = useStore();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('active');
  const [paymentFilter, setPaymentFilter] = useState('all');
  const [slotFilter, setSlotFilter] = useState('all');
  const [branchFilter, setBranchFilter] = useState('all');
  const [expanded, setExpanded] = useState({});

  const loadSummary = () => {
    setLoading(true);
    const params = new URLSearchParams();
    params.set('status', statusFilter);
    if (paymentFilter !== 'all') params.set('paymentStatus', paymentFilter);
    if (slotFilter !== 'all') params.set('slotId', slotFilter);
    if (branchFilter !== 'all') params.set('branchId', branchFilter);

    apiRequest(`/admin/category-summary?${params.toString()}`, { auth: true })
      .then(setData)
      .catch((err) => notify(err.message, 'error'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadSummary();
  }, [statusFilter, paymentFilter, slotFilter, branchFilter]);

  const toggleExpand = (catId) => {
    setExpanded((prev) => ({ ...prev, [catId]: !prev[catId] }));
  };

  const exportCsv = () => {
    if (!data?.by_category?.length) return;
    const header = [
      'Category', 'Total Qty', 'Orders', 'Pending Qty', 'Confirmed Qty',
      'Preparing Qty', 'Ready Qty', 'Completed Qty', 'Revenue'
    ];
    const rows = data.by_category.map((c) => [
      `"${String(c.category_name).replace(/"/g, '""')}"`,
      c.total_qty, c.order_count, c.pending_qty, c.confirmed_qty,
      c.preparing_qty, c.ready_qty, c.completed_qty, c.total_revenue.toFixed(2)
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `category-qty-summary-2026-12-31.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const totalQty = data?.totals?.total_qty || 0;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Filters & Actions */}
      <div className="card">
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
            <select className="select" style={{ width: 210 }} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="active">Active Orders (Excl. Cancelled)</option>
              <option value="all">All Orders (Incl. Cancelled)</option>
              <option value="Pending">Pending Only</option>
              <option value="Confirmed">Confirmed Only</option>
              <option value="Preparing">Preparing Only</option>
              <option value="Ready for Pickup">Ready for Pickup Only</option>
              <option value="Completed">Completed Only</option>
            </select>

            <select className="select" style={{ width: 195 }} value={paymentFilter} onChange={(e) => setPaymentFilter(e.target.value)}>
              <option value="all">All Payment Statuses</option>
              <option value="Payment Successful">Payment Successful</option>
              <option value="Payment Pending">Payment Pending</option>
            </select>

            <select className="select" style={{ width: 205 }} value={slotFilter} onChange={(e) => setSlotFilter(e.target.value)}>
              <option value="all">All Dec 31 Time Slots</option>
              {(data?.slots || []).map((s) => (
                <option key={s.id} value={s.id}>{s.label}</option>
              ))}
            </select>

            <select className="select" style={{ width: 190 }} value={branchFilter} onChange={(e) => setBranchFilter(e.target.value)}>
              <option value="all">All Branches</option>
              {(data?.branches || []).map((b) => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </select>
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-outline btn-sm" onClick={loadSummary}>
              <RefreshCw size={14} /> Refresh
            </button>
            <button type="button" className="btn btn-outline btn-sm" onClick={exportCsv} disabled={!data?.by_category?.length}>
              <Download size={14} /> Export CSV
            </button>
            <button type="button" className="btn btn-gold btn-sm" onClick={() => window.print()}>
              <Printer size={14} /> Print Bake Sheet
            </button>
          </div>
        </div>
      </div>

      {/* KPI Totals */}
      {data && (
        <div className="kpi-grid">
          <div className="kpi-card" style={{ borderColor: 'var(--gold)' }}>
            <div className="kpi-label">Total Qty Ordered</div>
            <div className="kpi-value">{data.totals.total_qty}</div>
          </div>
          <div className="kpi-card">
            <div className="kpi-label">Categories with Orders</div>
            <div className="kpi-value">{data.totals.categories_count}</div>
          </div>
          <div className="kpi-card">
            <div className="kpi-label">Unique Orders</div>
            <div className="kpi-value">{data.totals.total_orders}</div>
          </div>
          <div className="kpi-card">
            <div className="kpi-label">Items Value</div>
            <div className="kpi-value">{formatMoney(data.totals.total_revenue, settings.currency_symbol)}</div>
          </div>
        </div>
      )}

      {/* Category Breakdown Table */}
      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', gap: 8 }}>
          <Layers size={18} color="#9C721F" />
          <h3 style={{ fontSize: '1.15rem', margin: 0 }}>Total Cake / Item Quantity by Category</h3>
          <span style={{ fontSize: 12, color: 'var(--choco-light)', marginLeft: 'auto' }}>
            Click a category row to expand exact cake &amp; weight breakdown
          </span>
        </div>

        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Category</th>
                <th style={{ textAlign: 'center' }}>Total Qty</th>
                <th style={{ minWidth: 150 }}>Share</th>
                <th style={{ textAlign: 'center' }}>Pending</th>
                <th style={{ textAlign: 'center' }}>Confirmed</th>
                <th style={{ textAlign: 'center' }}>Preparing</th>
                <th style={{ textAlign: 'center' }}>Ready</th>
                <th style={{ textAlign: 'center' }}>Completed</th>
                <th style={{ textAlign: 'center' }}>Orders</th>
                <th style={{ textAlign: 'right' }}>Revenue</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={10} style={{ textAlign: 'center', padding: 32 }}>Loading category summary…</td></tr>
              ) : !data?.by_category?.length ? (
                <tr><td colSpan={10} style={{ textAlign: 'center', padding: 32, color: 'var(--choco-muted)' }}>No orders match the selected filters yet.</td></tr>
              ) : (
                data.by_category.map((cat) => {
                  const pct = totalQty > 0 ? Math.round((cat.total_qty / totalQty) * 100) : 0;
                  const isOpen = Boolean(expanded[cat.category_id]);
                  const items = (data.by_product || []).filter((p) => p.category_id === cat.category_id);

                  return (
                    <Fragment key={cat.category_id}>
                      <tr onClick={() => toggleExpand(cat.category_id)} style={{ cursor: 'pointer' }}>
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                            {isOpen ? <ChevronDown size={16} color="#9C721F" /> : <ChevronRight size={16} color="#9E7F6E" />}
                            {cat.image_url && (
                              <img src={cat.image_url} alt={cat.category_name} style={{ width: 36, height: 36, borderRadius: 8, objectFit: 'cover' }} />
                            )}
                            <strong>{cat.category_name}</strong>
                          </div>
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          <span className="badge badge-gold" style={{ fontSize: 13.5, padding: '5px 12px' }}>
                            {cat.total_qty}
                          </span>
                        </td>
                        <td>
                          <div style={{ height: 8, background: '#EEE4D8', borderRadius: 99, overflow: 'hidden' }}>
                            <div style={{ height: '100%', width: `${pct}%`, background: 'var(--gold)' }} />
                          </div>
                          <div style={{ fontSize: 11, color: 'var(--choco-light)', marginTop: 3 }}>{pct}% of total</div>
                        </td>
                        <td style={{ textAlign: 'center' }}>{cat.pending_qty || '—'}</td>
                        <td style={{ textAlign: 'center', fontWeight: cat.confirmed_qty ? 700 : 400 }}>{cat.confirmed_qty || '—'}</td>
                        <td style={{ textAlign: 'center' }}>{cat.preparing_qty || '—'}</td>
                        <td style={{ textAlign: 'center' }}>{cat.ready_qty || '—'}</td>
                        <td style={{ textAlign: 'center' }}>{cat.completed_qty || '—'}</td>
                        <td style={{ textAlign: 'center' }}>{cat.order_count}</td>
                        <td style={{ textAlign: 'right', fontWeight: 700 }}>
                          {formatMoney(cat.total_revenue, settings.currency_symbol)}
                        </td>
                      </tr>

                      {isOpen && items.length > 0 && (
                        <tr style={{ background: '#FFF9F2' }}>
                          <td colSpan={10} style={{ padding: '12px 24px 16px 52px' }}>
                            <div style={{ fontSize: 11.5, textTransform: 'uppercase', letterSpacing: 1, color: 'var(--gold-dark)', fontWeight: 700, marginBottom: 8 }}>
                              Product &amp; Weight Breakdown ({cat.category_name})
                            </div>
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 10 }}>
                              {items.map((prod, idx) => (
                                <div
                                  key={`${prod.product_name}-${prod.selected_weight}-${prod.selected_diet}-${idx}`}
                                  style={{ background: '#fff', border: '1px solid var(--border)', borderRadius: 10, padding: '10px 14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}
                                >
                                  <div>
                                    <div style={{ fontWeight: 700, fontSize: 13 }}>{prod.product_name}</div>
                                    <div style={{ fontSize: 11.5, color: 'var(--choco-muted)' }}>
                                      {prod.selected_weight} &bull; {prod.selected_diet}
                                    </div>
                                  </div>
                                  <span className="badge badge-dark">{prod.total_qty} qty</span>
                                </div>
                              ))}
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
