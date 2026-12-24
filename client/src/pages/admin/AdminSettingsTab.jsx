import { useEffect, useState } from 'react';
import { Save, Upload, QrCode, MailCheck, AlertTriangle } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { apiRequest } from '../../lib/api';

function toLocalDateTimeInput(val) {
  if (!val) return '';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return String(val).slice(0, 16);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function AdminSettingsTab() {
  const { notify, refreshBootstrap } = useStore();
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    apiRequest('/admin/settings', { auth: true })
      .then((data) => {
        setForm({
          ...data,
          preorder_open_at: toLocalDateTimeInput(data.preorder_open_at),
          preorder_close_at: toLocalDateTimeInput(data.preorder_close_at)
        });
      })
      .catch((err) => notify(err.message, 'error'));
  }, []);

  if (!form) return <div className="card" style={{ padding: 36 }}>Loading settings…</div>;

  const setField = (k, v) => setForm((p) => ({ ...p, [k]: v }));

  const uploadLogo = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const fd = new FormData();
      fd.append('image', file);
      const res = await apiRequest('/admin/upload', { method: 'POST', auth: true, body: fd, isFormData: true });
      setField('logo_url', res.url);
      notify('Logo uploaded! Remember to click Save Settings.');
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const uploadPaymentQr = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const fd = new FormData();
      fd.append('image', file);
      const res = await apiRequest('/admin/upload', { method: 'POST', auth: true, body: fd, isFormData: true });
      setField('payment_qr_url', res.url);
      notify('Payment QR code uploaded! Remember to click Save Settings.');
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiRequest('/admin/settings', {
        method: 'PUT',
        auth: true,
        body: {
          ...form,
          preorder_open_at: form.preorder_open_at ? `${form.preorder_open_at}:00` : null,
          preorder_close_at: form.preorder_close_at ? `${form.preorder_close_at}:00` : null
        }
      });
      notify('Website settings saved!');
      refreshBootstrap();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Shop Owner UPI ID & Payment QR Code */}
      <div className="card" style={{ borderTop: '4px solid var(--gold)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
          <QrCode size={20} color="#9C721F" />
          <h3 style={{ margin: 0 }}>Shop Owner UPI ID &amp; Payment QR Code</h3>
        </div>
        <p style={{ fontSize: 13.5, color: 'var(--choco-muted)', marginTop: 0, marginBottom: 16 }}>
          Displayed on Checkout and Order Confirmation pages so customers can scan your QR code or copy your UPI ID to pay the exact order amount.
        </p>
        <div className="form-grid">
          <div className="form-group">
            <label className="form-label">UPI ID</label>
            <input
              className="input"
              placeholder="e.g., kachikakes@okaxis"
              value={form.upi_id || ''}
              onChange={(e) => setField('upi_id', e.target.value)}
            />
            <span className="input-hint">
              If no custom QR image is uploaded, a scannable QR code with the exact order amount is auto-generated from this UPI ID.
            </span>
          </div>
          <div className="form-group">
            <label className="form-label">Upload Shop Payment QR Code Image</label>
            <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
              {form.payment_qr_url && (
                <img
                  src={form.payment_qr_url}
                  alt="Shop Payment QR"
                  style={{ width: 78, height: 78, borderRadius: 12, objectFit: 'contain', border: '1.5px solid var(--gold)', background: '#fff', padding: 4 }}
                />
              )}
              <input
                className="input"
                style={{ flex: 1, minWidth: 180 }}
                value={form.payment_qr_url || ''}
                onChange={(e) => setField('payment_qr_url', e.target.value)}
                placeholder="/uploads/... or paste QR image URL"
              />
              <label className="btn btn-outline btn-sm" style={{ cursor: 'pointer' }}>
                <Upload size={14} /> Upload QR
                <input type="file" accept="image/*" hidden onChange={uploadPaymentQr} />
              </label>
              {form.payment_qr_url && (
                <button type="button" className="btn btn-danger btn-sm" onClick={() => setField('payment_qr_url', '')}>
                  Remove
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* WhatsApp Notification Status */}
      <div className="alert alert-success">
        <MailCheck size={20} />
        <div>
          <strong>WhatsApp Order Confirmations Active</strong>
          <div style={{ fontSize: 12.5 }}>
            Order confirmations and status updates open directly in WhatsApp using the <strong>WhatsApp Number</strong> configured below.
          </div>
        </div>
      </div>

      {/* Shop Branding & Contact */}
      <div className="card">
        <h3 style={{ marginBottom: 16 }}>Shop Branding &amp; Contact</h3>
        <div className="form-grid">
          <div className="form-group">
            <label className="form-label">Shop Name</label>
            <input className="input" required value={form.shop_name} onChange={(e) => setField('shop_name', e.target.value)} />
          </div>
          <div className="form-group">
            <label className="form-label">Tagline</label>
            <input className="input" value={form.tagline || ''} onChange={(e) => setField('tagline', e.target.value)} />
          </div>
          <div className="form-group full">
            <label className="form-label">Shop Logo</label>
            <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
              {form.logo_url && <img src={form.logo_url} alt="logo" style={{ width: 50, height: 50, borderRadius: 12, objectFit: 'cover' }} />}
              <input className="input" style={{ flex: 1 }} value={form.logo_url || ''} onChange={(e) => setField('logo_url', e.target.value)} placeholder="Upload or paste logo URL" />
              <label className="btn btn-outline btn-sm" style={{ cursor: 'pointer' }}>
                <Upload size={14} /> Upload Logo
                <input type="file" accept="image/*" hidden onChange={uploadLogo} />
              </label>
            </div>
          </div>
          <div className="form-group full">
            <label className="form-label">Shop Address</label>
            <input className="input" value={form.shop_address || ''} onChange={(e) => setField('shop_address', e.target.value)} />
          </div>
          <div className="form-group">
            <label className="form-label">City</label>
            <input className="input" value={form.shop_city || ''} onChange={(e) => setField('shop_city', e.target.value)} />
          </div>
          <div className="form-group">
            <label className="form-label">State</label>
            <input className="input" value={form.shop_state || ''} onChange={(e) => setField('shop_state', e.target.value)} />
          </div>
          <div className="form-group">
            <label className="form-label">Contact Phone</label>
            <input className="input" value={form.contact_phone || ''} onChange={(e) => setField('contact_phone', e.target.value)} />
          </div>
          <div className="form-group">
            <label className="form-label">WhatsApp Number (with country code)</label>
            <input className="input" value={form.whatsapp_number || ''} onChange={(e) => setField('whatsapp_number', e.target.value)} />
          </div>
          <div className="form-group full">
            <label className="form-label">Contact Email</label>
            <input className="input" type="email" value={form.contact_email || ''} onChange={(e) => setField('contact_email', e.target.value)} />
          </div>
        </div>
      </div>

      {/* Pre-Order Rules & Home Delivery */}
      <div className="card">
        <h3 style={{ marginBottom: 16 }}>Pre-Order Schedule, Quantity &amp; Delivery Settings</h3>
        <div className="form-grid">
          <div className="form-group">
            <label className="form-label">Pre-Order Opening Date/Time</label>
            <input className="input" type="datetime-local" value={form.preorder_open_at} onChange={(e) => setField('preorder_open_at', e.target.value)} />
          </div>
          <div className="form-group">
            <label className="form-label">Pre-Order Closing Date/Time</label>
            <input className="input" type="datetime-local" value={form.preorder_close_at} onChange={(e) => setField('preorder_close_at', e.target.value)} />
          </div>
          <div className="form-group">
            <label className="form-label">Minimum Order Qty</label>
            <input className="input" type="number" min="1" value={form.min_order_qty} onChange={(e) => setField('min_order_qty', Number(e.target.value))} />
          </div>
          <div className="form-group">
            <label className="form-label">Maximum Order Qty per Item</label>
            <input className="input" type="number" min="1" value={form.max_order_qty} onChange={(e) => setField('max_order_qty', Number(e.target.value))} />
          </div>
          <div className="form-group">
            <label className="form-label">Delivery Charge (₹)</label>
            <input className="input" type="number" step="0.01" min="0" value={form.delivery_charge} onChange={(e) => setField('delivery_charge', Number(e.target.value))} />
          </div>
          <div className="form-group">
            <label className="form-label">Free Delivery Above (₹)</label>
            <input className="input" type="number" step="0.01" min="0" value={form.free_delivery_threshold} onChange={(e) => setField('free_delivery_threshold', Number(e.target.value))} />
          </div>
          <div className="form-group">
            <label className="form-label">Tax Rate / GST (%)</label>
            <input className="input" type="number" step="0.1" min="0" value={form.tax_rate_percent} onChange={(e) => setField('tax_rate_percent', Number(e.target.value))} />
          </div>
          <div className="form-group" style={{ justifyContent: 'center', gap: 12 }}>
            <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontWeight: 600, fontSize: 13.5 }}>
              <input type="checkbox" checked={form.online_ordering_enabled} onChange={(e) => setField('online_ordering_enabled', e.target.checked)} />
              Enable Online Ordering
            </label>
            <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontWeight: 600, fontSize: 13.5 }}>
              <input type="checkbox" checked={form.home_delivery_enabled} onChange={(e) => setField('home_delivery_enabled', e.target.checked)} />
              Enable Home Delivery
            </label>
          </div>
          <div className="form-group full">
            <label className="form-label">Serviceable PIN Codes for Home Delivery (comma separated)</label>
            <textarea
              className="textarea"
              placeholder="560001, 560038, 560095"
              value={form.serviceable_pincodes || ''}
              onChange={(e) => setField('serviceable_pincodes', e.target.value)}
            />
            <span className="input-hint">Leave blank to allow delivery to any valid 6-digit PIN code.</span>
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
        <button type="submit" className="btn btn-gold btn-lg" disabled={saving}>
          <Save size={17} /> {saving ? 'Saving Settings…' : 'Save Settings'}
        </button>
      </div>
    </form>
  );
}
