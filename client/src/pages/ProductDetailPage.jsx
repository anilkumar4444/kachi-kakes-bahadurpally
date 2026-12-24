import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Check, Minus, Plus, ShoppingBag, Sparkles, ShieldCheck } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { apiRequest } from '../lib/api';
import { availabilityBadge, formatMoney } from '../lib/format';

export default function ProductDetailPage() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const { settings, addToCart, computeEstimatedUnitPrice } = useStore();

  const [product, setProduct] = useState(null);
  const [options, setOptions] = useState({ weight: [], flavour: [], diet: [], cream: [], decoration: [] });
  const [loading, setLoading] = useState(true);
  const [qty, setQty] = useState(1);

  const [custom, setCustom] = useState({
    weight: '0.5 KG',
    flavour: '',
    diet: 'Eggless',
    cream: '',
    cakeMessage: '',
    decorations: [],
    specialInstructions: ''
  });

  useEffect(() => {
    setLoading(true);
    apiRequest(`/products/${slug}`)
      .then((data) => {
        setProduct(data);
        const opts = data.customization_options || { weight: [], flavour: [], diet: [], cream: [], decoration: [] };
        setOptions(opts);
        const sizes = Array.isArray(data.available_sizes) && data.available_sizes.length > 0
          ? data.available_sizes
          : [data.unit_label];

        setCustom({
          weight: sizes[0] || opts.weight[0]?.label || data.unit_label,
          flavour: opts.flavour.find((o) => o.is_default)?.label || opts.flavour[0]?.label || '',
          diet: opts.diet.find((o) => o.is_default)?.label || 'Eggless',
          cream: opts.cream.find((o) => o.is_default)?.label || opts.cream[0]?.label || '',
          cakeMessage: '',
          decorations: [],
          specialInstructions: ''
        });
      })
      .catch(() => setProduct(null))
      .finally(() => setLoading(false));
  }, [slug]);

  if (loading) {
    return (
      <section className="section">
        <div className="container">
          <div className="card" style={{ padding: 48, textAlign: 'center' }}>Loading cake details…</div>
        </div>
      </section>
    );
  }

  if (!product) {
    return (
      <section className="section">
        <div className="container">
          <div className="card" style={{ padding: 48, textAlign: 'center' }}>
            <h2>Product Not Found</h2>
            <p style={{ color: 'var(--choco-muted)' }}>This cake may no longer be available.</p>
            <Link to="/menu" className="btn btn-primary">Back to Menu</Link>
          </div>
        </div>
      </section>
    );
  }

  const avail = availabilityBadge(product.availability_status);
  const soldOut = product.availability_status === 'sold_out' || Number(product.available_stock) <= 0;
  const sizes = Array.isArray(product.available_sizes) && product.available_sizes.length > 0
    ? product.available_sizes
    : [product.unit_label];

  const unitPrice = computeEstimatedUnitPrice(product, custom);
  const totalPrice = unitPrice * qty;

  const toggleDecoration = (label) => {
    setCustom((prev) => ({
      ...prev,
      decorations: prev.decorations.includes(label)
        ? prev.decorations.filter((d) => d !== label)
        : [...prev.decorations, label]
    }));
  };

  const handleAdd = (goCart = false) => {
    if (soldOut) return;
    addToCart(product, qty, product.is_customizable ? custom : { weight: custom.weight });
    if (goCart) navigate('/cart');
  };

  return (
    <section className="section" style={{ paddingTop: 32 }}>
      <div className="container">
        <Link to="/menu" className="btn btn-outline btn-sm" style={{ marginBottom: 22 }}>
          <ArrowLeft size={15} /> Back to Menu
        </Link>

        <div className="split-layout">
          {/* Left: Image & Story */}
          <div>
            <div className="card" style={{ padding: 14, overflow: 'hidden' }}>
              <img
                src={product.image_url || '/images/cat-nye-special.jpg'}
                alt={product.name}
                style={{ width: '100%', aspectRatio: '1 / 1', objectFit: 'cover', borderRadius: 16 }}
              />
            </div>

            <div className="card" style={{ marginTop: 20 }}>
              <h3 style={{ fontSize: '1.2rem', marginBottom: 10 }}>About This Creation</h3>
              <p style={{ color: 'var(--choco-muted)', margin: 0, fontSize: 14.5, lineHeight: 1.7 }}>
                {product.description || product.short_description}
              </p>
              <div className="alert alert-info" style={{ marginTop: 16, fontSize: 13 }}>
                <ShieldCheck size={18} style={{ flexShrink: 0, marginTop: 2 }} />
                <span>
                  Baked fresh for <strong>December 31, 2026</strong>. Orders are confirmed after the shop verifies your UPI payment.
                </span>
              </div>
            </div>
          </div>

          {/* Right: Customization & Pricing */}
          <div className="card sticky-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 8 }}>
              <span className="product-cat" style={{ margin: 0 }}>{product.category_name}</span>
              <span className={`badge ${avail.cls}`}>{avail.label} ({product.available_stock} left)</span>
            </div>

            <h1 style={{ fontSize: '2rem', marginBottom: 8 }}>{product.name}</h1>
            <p style={{ color: 'var(--choco-muted)', margin: '0 0 18px', fontSize: 14.5 }}>
              {product.short_description}
            </p>

            <div style={{ background: 'var(--cream-soft)', padding: '14px 18px', borderRadius: 14, display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 22 }}>
              <div>
                <div style={{ fontSize: 11.5, textTransform: 'uppercase', letterSpacing: 1, color: 'var(--choco-light)', fontWeight: 700 }}>
                  Calculated Unit Price
                </div>
                <div style={{ fontSize: '1.85rem', fontWeight: 700, fontFamily: 'var(--font-display)', color: 'var(--choco-deep)' }}>
                  {formatMoney(unitPrice, settings.currency_symbol)}
                </div>
              </div>
              <div style={{ textAlign: 'right', fontSize: 12.5, color: 'var(--choco-muted)' }}>
                Base: {formatMoney(product.base_price, settings.currency_symbol)} / {product.unit_label}
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
              {/* Weight / Size */}
              <div>
                <div className="form-label" style={{ marginBottom: 8 }}>
                  {product.is_customizable ? 'Cake Weight' : 'Pack Size'}
                </div>
                <div className="chip-grid">
                  {sizes.map((sz) => {
                    const opt = options.weight.find((w) => w.label === sz);
                    return (
                      <button
                        key={sz}
                        type="button"
                        className={`chip ${custom.weight === sz ? 'selected' : ''}`}
                        onClick={() => setCustom((p) => ({ ...p, weight: sz }))}
                      >
                        {sz}
                        {product.is_customizable && opt && opt.price_multiplier > 1 && (
                          <small>×{opt.price_multiplier}</small>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {product.is_customizable && (
                <>
                  {/* Egg / Eggless */}
                  <div>
                    <div className="form-label" style={{ marginBottom: 8 }}>Egg / Eggless Selection</div>
                    <div className="chip-grid">
                      {options.diet.map((d) => (
                        <button
                          key={d.id}
                          type="button"
                          className={`chip ${custom.diet === d.label ? 'selected' : ''}`}
                          onClick={() => setCustom((p) => ({ ...p, diet: d.label }))}
                        >
                          {d.label}
                          {d.price_delta > 0 && <small>+{formatMoney(d.price_delta, settings.currency_symbol)}</small>}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Flavour */}
                  <div>
                    <div className="form-label" style={{ marginBottom: 8 }}>Flavour Selection</div>
                    <div className="chip-grid">
                      {options.flavour.map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          className={`chip ${custom.flavour === f.label ? 'selected' : ''}`}
                          onClick={() => setCustom((p) => ({ ...p, flavour: f.label }))}
                        >
                          {f.label}
                          {f.price_delta > 0 && <small>+{formatMoney(f.price_delta, settings.currency_symbol)}</small>}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Cream Type */}
                  <div>
                    <div className="form-label" style={{ marginBottom: 8 }}>Cream Type</div>
                    <div className="chip-grid">
                      {options.cream.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          className={`chip ${custom.cream === c.label ? 'selected' : ''}`}
                          onClick={() => setCustom((p) => ({ ...p, cream: c.label }))}
                        >
                          {c.label}
                          {c.price_delta > 0 && <small>+{formatMoney(c.price_delta, settings.currency_symbol)}</small>}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Decorations */}
                  <div>
                    <div className="form-label" style={{ marginBottom: 8 }}>
                      <Sparkles size={14} style={{ display: 'inline', verticalAlign: '-2px', marginRight: 4, color: 'var(--gold-dark)' }} />
                      Additional Decorations
                    </div>
                    <div className="chip-grid">
                      {options.decoration.map((dec) => {
                        const active = custom.decorations.includes(dec.label);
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

                  {/* Message */}
                  <div className="form-group">
                    <label className="form-label">Cake Message</label>
                    <input
                      className="input"
                      maxLength={120}
                      placeholder="e.g., Happy New Year 2027"
                      value={custom.cakeMessage}
                      onChange={(e) => setCustom((p) => ({ ...p, cakeMessage: e.target.value }))}
                    />
                  </div>

                  {/* Special Instructions */}
                  <div className="form-group">
                    <label className="form-label">Special Instructions</label>
                    <textarea
                      className="textarea"
                      maxLength={400}
                      placeholder="Color palette, less sugar, nut allergy notes…"
                      value={custom.specialInstructions}
                      onChange={(e) => setCustom((p) => ({ ...p, specialInstructions: e.target.value }))}
                    />
                  </div>
                </>
              )}

              {/* Quantity & Add */}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center', paddingTop: 10, borderTop: '1px solid var(--border)' }}>
                <div className="qty-stepper" style={{ height: 46 }}>
                  <button type="button" onClick={() => setQty((q) => Math.max(1, q - 1))} disabled={soldOut}>
                    <Minus size={15} />
                  </button>
                  <span style={{ minWidth: 34 }}>{qty}</span>
                  <button
                    type="button"
                    onClick={() => setQty((q) => Math.min(Number(product.available_stock || 10), Number(settings.max_order_qty || 10), q + 1))}
                    disabled={soldOut}
                  >
                    <Plus size={15} />
                  </button>
                </div>

                <button
                  type="button"
                  className="btn btn-primary btn-lg"
                  style={{ flex: 1 }}
                  disabled={soldOut}
                  onClick={() => handleAdd(false)}
                >
                  <ShoppingBag size={18} />
                  {soldOut ? 'Sold Out' : `Add to Cart • ${formatMoney(totalPrice, settings.currency_symbol)}`}
                </button>
              </div>

              {!soldOut && (
                <button
                  type="button"
                  className="btn btn-gold"
                  style={{ width: '100%' }}
                  onClick={() => handleAdd(true)}
                >
                  Add &amp; Proceed to Cart
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
