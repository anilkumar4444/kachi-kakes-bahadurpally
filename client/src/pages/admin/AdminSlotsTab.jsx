import { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { apiRequest } from '../../lib/api';

export default function AdminSlotsTab() {
  const { notify } = useStore();
  const [slots, setSlots] = useState([]);
  const [form, setForm] = useState({ start_time: '22:00:00', end_time: '23:30:00', label: '10:00 PM – 11:30 PM', max_orders: 15 });

  const loadSlots = () => {
    apiRequest('/admin/pickup-slots', { auth: true })
      .then(setSlots)
      .catch((err) => notify(err.message, 'error'));
  };

  useEffect(() => {
    loadSlots();
  }, []);

  const addSlot = async (e) => {
    e.preventDefault();
    try {
      await apiRequest('/admin/pickup-slots', { method: 'POST', auth: true, body: form });
      notify('Time slot added for December 31, 2026!');
      loadSlots();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const updateSlot = async (slot, patch) => {
    try {
      await apiRequest(`/admin/pickup-slots/${slot.id}`, {
        method: 'PUT',
        auth: true,
        body: { ...slot, ...patch }
      });
      notify('Slot updated.');
      loadSlots();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const deleteSlot = async (id) => {
    if (!window.confirm('Delete this pickup slot?')) return;
    try {
      await apiRequest(`/admin/pickup-slots/${id}`, { method: 'DELETE', auth: true });
      notify('Slot deleted.');
      loadSlots();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div className="card">
        <h3 style={{ marginBottom: 14 }}>Add Pickup / Delivery Slot (December 31, 2026)</h3>
        <form onSubmit={addSlot} style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'flex-end' }}>
          <div className="form-group">
            <label className="form-label">Start Time</label>
            <input className="input" type="time" required value={form.start_time.slice(0, 5)} onChange={(e) => setForm((p) => ({ ...p, start_time: `${e.target.value}:00` }))} />
          </div>
          <div className="form-group">
            <label className="form-label">End Time</label>
            <input className="input" type="time" required value={form.end_time.slice(0, 5)} onChange={(e) => setForm((p) => ({ ...p, end_time: `${e.target.value}:00` }))} />
          </div>
          <div className="form-group" style={{ flex: '1 1 200px' }}>
            <label className="form-label">Display Label</label>
            <input className="input" required value={form.label} onChange={(e) => setForm((p) => ({ ...p, label: e.target.value }))} />
          </div>
          <div className="form-group">
            <label className="form-label">Max Orders</label>
            <input className="input" type="number" min="1" style={{ width: 110 }} required value={form.max_orders} onChange={(e) => setForm((p) => ({ ...p, max_orders: Number(e.target.value) }))} />
          </div>
          <button type="submit" className="btn btn-gold"><Plus size={15} /> Add Slot</button>
        </form>
      </div>

      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr><th>Time Slot</th><th>Booked / Capacity</th><th>Utilization</th><th>Status</th><th>Action</th></tr>
            </thead>
            <tbody>
              {slots.map((slot) => {
                const pct = Math.min(100, Math.round((slot.booked_orders / Math.max(1, slot.max_orders)) * 100));
                const full = slot.booked_orders >= slot.max_orders;
                return (
                  <tr key={slot.id}>
                    <td><strong>{slot.label}</strong></td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span>{slot.booked_orders} /</span>
                        <input
                          className="input"
                          type="number"
                          min="1"
                          style={{ width: 76, padding: '5px 8px' }}
                          defaultValue={slot.max_orders}
                          onBlur={(e) => {
                            if (Number(e.target.value) !== slot.max_orders) updateSlot(slot, { max_orders: Number(e.target.value) });
                          }}
                        />
                      </div>
                    </td>
                    <td style={{ minWidth: 160 }}>
                      <div style={{ height: 8, background: '#EEE4D8', borderRadius: 99, overflow: 'hidden' }}>
                        <div style={{ height: '100%', width: `${pct}%`, background: full ? '#C24141' : 'var(--gold)' }} />
                      </div>
                      <div style={{ fontSize: 11.5, color: 'var(--choco-light)', marginTop: 4 }}>{pct}% booked {full ? '(Auto-disabled)' : ''}</div>
                    </td>
                    <td>
                      <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer', fontSize: 13 }}>
                        <input type="checkbox" checked={slot.is_active} onChange={(e) => updateSlot(slot, { is_active: e.target.checked })} />
                        {slot.is_active ? 'Enabled' : 'Disabled'}
                      </label>
                    </td>
                    <td>
                      <button className="icon-btn" onClick={() => deleteSlot(slot.id)} style={{ color: 'var(--danger-text)' }} title="Delete slot">
                        <Trash2 size={14} />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
