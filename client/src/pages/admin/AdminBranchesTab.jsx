import { useEffect, useState } from 'react';
import { Plus, Pencil, Trash2, Upload, X, MapPin } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { apiRequest } from '../../lib/api';

export default function AdminBranchesTab() {
  const { notify } = useStore();
  const [branches, setBranches] = useState([]);
  const [editing, setEditing] = useState(null);
  const [uploading, setUploading] = useState(false);

  const loadBranches = () => {
    apiRequest('/admin/branches', { auth: true })
      .then(setBranches)
      .catch((err) => notify(err.message, 'error'));
  };

  useEffect(() => {
    loadBranches();
  }, []);

  const openNew = () => {
    setEditing({
      isNew: true,
      name: '',
      address: '',
      phone: '',
      whatsapp_number: '',
      upi_id: '',
      payment_qr_url: '',
      is_active: true
    });
  };

  const handleQrUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('image', file);
      const res = await apiRequest('/admin/upload', { method: 'POST', auth: true, body: fd, isFormData: true });
      setEditing((prev) => ({ ...prev, payment_qr_url: res.url }));
      notify('Branch QR code uploaded!');
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setUploading(false);
    }
  };

  const saveBranch = async (e) => {
    e.preventDefault();
    try {
      if (editing.isNew) {
        await apiRequest('/admin/branches', { method: 'POST', auth: true, body: editing });
        notify('Branch added!');
      } else {
        await apiRequest(`/admin/branches/${editing.id}`, { method: 'PUT', auth: true, body: editing });
        notify('Branch updated!');
      }
      setEditing(null);
      loadBranches();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const deleteBranch = async (id) => {
    if (!window.confirm('Delete this branch? Existing orders will keep the saved branch name.')) return;
    try {
      await apiRequest(`/admin/branches/${id}`, { method: 'DELETE', auth: true });
      notify('Branch deleted.');
      loadBranches();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <p style={{ margin: 0, color: 'var(--choco-muted)', fontSize: 14 }}>
          Customers choose which branch they want to order from during checkout. You can also give each branch its own WhatsApp number, UPI ID, and QR code.
        </p>
        <button className="btn btn-gold btn-sm" onClick={openNew}>
          <Plus size={15} /> Add Branch
        </button>
      </div>

      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Branch Name</th>
                <th>Address</th>
                <th>Phone / WhatsApp</th>
                <th>UPI / QR</th>
                <th>Orders</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {branches.length === 0 ? (
                <tr><td colSpan={7} style={{ textAlign: 'center', padding: 32, color: 'var(--choco-muted)' }}>No branches configured yet.</td></tr>
              ) : (
                branches.map((b) => (
                  <tr key={b.id}>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <MapPin size={15} color="#9C721F" />
                        <strong>{b.name}</strong>
                      </div>
                    </td>
                    <td style={{ fontSize: 13, color: 'var(--choco-muted)' }}>{b.address || '—'}</td>
                    <td style={{ fontSize: 12.5 }}>
                      <div>{b.phone || '—'}</div>
                      {b.whatsapp_number && <div style={{ color: 'var(--choco-light)' }}>WA: {b.whatsapp_number}</div>}
                    </td>
                    <td style={{ fontSize: 12 }}>
                      {b.payment_qr_url ? (
                        <img src={b.payment_qr_url} alt="QR" style={{ width: 38, height: 38, borderRadius: 8, objectFit: 'contain', border: '1px solid var(--gold)', background: '#fff' }} />
                      ) : b.upi_id ? (
                        <code>{b.upi_id}</code>
                      ) : (
                        <span style={{ color: 'var(--choco-light)' }}>Uses shop default</span>
                      )}
                    </td>
                    <td><strong>{b.order_count}</strong></td>
                    <td>
                      <span className={`badge ${b.is_active ? 'badge-success' : 'badge-danger'}`}>
                        {b.is_active ? 'Active' : 'Hidden'}
                      </span>
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button className="icon-btn" onClick={() => setEditing({ ...b, isNew: false })} title="Edit"><Pencil size={14} /></button>
                        <button className="icon-btn" onClick={() => deleteBranch(b.id)} title="Delete" style={{ color: 'var(--danger-text)' }}><Trash2 size={14} /></button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {editing && (
        <div className="modal-backdrop" onClick={() => setEditing(null)}>
          <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 }}>
              <h3>{editing.isNew ? 'Add New Branch' : `Edit: ${editing.name}`}</h3>
              <button className="icon-btn" onClick={() => setEditing(null)}><X size={18} /></button>
            </div>

            <form onSubmit={saveBranch} className="form-grid">
              <div className="form-group full">
                <label className="form-label">Branch Name *</label>
                <input
                  className="input"
                  required
                  placeholder="e.g., Banjara Hills Branch"
                  value={editing.name}
                  onChange={(e) => setEditing((p) => ({ ...p, name: e.target.value }))}
                />
              </div>
              <div className="form-group full">
                <label className="form-label">Branch Address</label>
                <input
                  className="input"
                  placeholder="Street, Area, Landmark, City"
                  value={editing.address || ''}
                  onChange={(e) => setEditing((p) => ({ ...p, address: e.target.value }))}
                />
              </div>
              <div className="form-group">
                <label className="form-label">Branch Phone</label>
                <input
                  className="input"
                  placeholder="+91 98765 43210"
                  value={editing.phone || ''}
                  onChange={(e) => setEditing((p) => ({ ...p, phone: e.target.value }))}
                />
              </div>
              <div className="form-group">
                <label className="form-label">Branch WhatsApp Number</label>
                <input
                  className="input"
                  placeholder="919876543210 (optional)"
                  value={editing.whatsapp_number || ''}
                  onChange={(e) => setEditing((p) => ({ ...p, whatsapp_number: e.target.value }))}
                />
              </div>
              <div className="form-group">
                <label className="form-label">Branch UPI ID (Optional)</label>
                <input
                  className="input"
                  placeholder="Leave blank to use main shop UPI ID"
                  value={editing.upi_id || ''}
                  onChange={(e) => setEditing((p) => ({ ...p, upi_id: e.target.value }))}
                />
              </div>
              <div className="form-group">
                <label className="form-label">Branch QR Code Image (Optional)</label>
                <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                  {editing.payment_qr_url && (
                    <img src={editing.payment_qr_url} alt="QR" style={{ width: 52, height: 52, borderRadius: 10, objectFit: 'contain', border: '1px solid var(--gold)', background: '#fff' }} />
                  )}
                  <label className="btn btn-outline btn-sm" style={{ cursor: 'pointer' }}>
                    <Upload size={14} /> {uploading ? 'Uploading…' : 'Upload QR'}
                    <input type="file" accept="image/*" hidden onChange={handleQrUpload} />
                  </label>
                  {editing.payment_qr_url && (
                    <button type="button" className="btn btn-danger btn-sm" onClick={() => setEditing((p) => ({ ...p, payment_qr_url: '' }))}>Remove</button>
                  )}
                </div>
              </div>
              <div className="form-group full">
                <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontWeight: 600, fontSize: 13.5 }}>
                  <input type="checkbox" checked={editing.is_active} onChange={(e) => setEditing((p) => ({ ...p, is_active: e.target.checked }))} />
                  Active (visible to customers at checkout)
                </label>
              </div>
              <div className="form-group full" style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 10 }}>
                <button type="button" className="btn btn-outline" onClick={() => setEditing(null)}>Cancel</button>
                <button type="submit" className="btn btn-gold">Save Branch</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
