import { useState } from 'react';
import { X, Check } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { formatMoney } from '../lib/format';

export default function CustomizationModal({ item, onClose, onSave }) {
  const { customizationOptions, settings, computeEstimatedUnitPrice } = useStore();
  const [form, setForm] = useState({
    weight: item.customization?.weight || item.unitLabel || '0.5 KG',
    flavour: item.customization?.flavour || '',
    diet: item.customization?.diet || 'Eggless',
    cream: item.customization?.cream || '',
    cakeMessage: item.customization?.cakeMessage || '',
    decorations: item.customization?.decorations || [],
    specialInstructions: item.customization?.specialInstructions || ''
  });

  const mockProduct = {
    id: item.productId,
    base_price: item.basePrice,
    unit_label: item.unitLabel,
    is_customizable: item.isCustomizable
  };

  const livePrice = computeEstimatedUnitPrice(mockProduct, form);

  const toggleDecoration = (label) => {
    setForm((prev) => ({
      ...prev,
      decorations: prev.decorations.includes(label)
        ? prev.decorations.filter((d) => d !== label)
        : [...prev.decorations, label]
    }));
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 }}>
          <div>
            <div className="section-kicker" style={{ marginBottom: 2 }}>Customize Cake</div>
            <h3>{item.name}</h3>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Close modal">
            <X size={18} />
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div>
            <div className="form-label" style={{ marginBottom: 8 }}>Cake Weight</div>
            <div className="chip-grid">
              {customizationOptions.weight.map((w) => (
                <button
                  key={w.id}
                  type="button"
                  className={`chip ${form.weight === w.label ? 'selected' : ''}`}
                  onClick={() => setForm((p) => ({ ...p, weight: w.label }))}
                >
                  {w.label}
                  {w.price_multiplier > 1 && <small>×{w.price_multiplier}</small>}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="form-label" style={{ marginBottom: 8 }}>Egg / Eggless</div>
            <div className="chip-grid">
              {customizationOptions.diet.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  className={`chip ${form.diet === d.label ? 'selected' : ''}`}
                  onClick={() => setForm((p) => ({ ...p, diet: d.label }))}
                >
                  {d.label}
                  {d.price_delta > 0 && <small>+{formatMoney(d.price_delta, settings.currency_symbol)}</small>}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="form-label" style={{ marginBottom: 8 }}>Flavour</div>
            <div className="chip-grid">
              {customizationOptions.flavour.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  className={`chip ${form.flavour === f.label ? 'selected' : ''}`}
                  onClick={() => setForm((p) => ({ ...p, flavour: f.label }))}
                >
                  {f.label}
                  {f.price_delta > 0 && <small>+{formatMoney(f.price_delta, settings.currency_symbol)}</small>}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="form-label" style={{ marginBottom: 8 }}>Cream Type</div>
            <div className="chip-grid">
              {customizationOptions.cream.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  className={`chip ${form.cream === c.label ? 'selected' : ''}`}
                  onClick={() => setForm((p) => ({ ...p, cream: c.label }))}
                >
                  {c.label}
                  {c.price_delta > 0 && <small>+{formatMoney(c.price_delta, settings.currency_symbol)}</small>}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="form-label" style={{ marginBottom: 8 }}>Additional Decorations</div>
            <div className="chip-grid">
              {customizationOptions.decoration.map((dec) => {
                const active = form.decorations.includes(dec.label);
                return (
                  <button
                    key={dec.id}
                    type="button"
                    className={`chip ${active ? 'selected' : ''}`}
                    onClick={() => toggleDecoration(dec.label)}
                  >
                    {active && <Check size={14} />}
                    {dec.label}
                    {dec.price_delta > 0 && <small>+{formatMoney(dec.price_delta, settings.currency_symbol)}</small>}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">Cake Message</label>
            <input
              className="input"
              maxLength={120}
              placeholder="e.g., Happy New Year 2027"
              value={form.cakeMessage}
              onChange={(e) => setForm((p) => ({ ...p, cakeMessage: e.target.value }))}
            />
          </div>

          <div className="form-group">
            <label className="form-label">Special Instructions</label>
            <textarea
              className="textarea"
              maxLength={400}
              placeholder="Allergies, piping colours, or special requests…"
              value={form.specialInstructions}
              onChange={(e) => setForm((p) => ({ ...p, specialInstructions: e.target.value }))}
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid var(--border)', paddingTop: 18 }}>
            <div>
              <div style={{ fontSize: 12, color: 'var(--choco-light)' }}>Updated Unit Price</div>
              <div className="price">{formatMoney(livePrice, settings.currency_symbol)}</div>
            </div>
            <div style={{ display: 'flex', gap: 10 }}>
              <button type="button" className="btn btn-outline" onClick={onClose}>Cancel</button>
              <button type="button" className="btn btn-gold" onClick={() => onSave(mockProduct, form)}>
                Save Changes
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
