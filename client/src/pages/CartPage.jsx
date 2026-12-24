import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Trash2, Plus, Minus, SlidersHorizontal, ArrowRight, ShoppingBag, Calendar, Clock } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { apiRequest } from '../lib/api';
import { formatMoney } from '../lib/format';
import CustomizationModal from '../components/CustomizationModal';

export default function CartPage() {
  const {
    settings,
    cart,
    pickupPref,
    updateCartQty,
    removeFromCart,
    updateCartCustomization
  } = useStore();

  const [editingItem, setEditingItem] = useState(null);
  const [quote, setQuote] = useState(null);

  useEffect(() => {
    if (cart.length === 0) {
      setQuote(null);
      return;
    }
    apiRequest('/quote', {
      method: 'POST',
      body: {
        fulfillmentType: pickupPref.fulfillmentType || 'pickup',
        items: cart.map((i) => ({
          productId: i.productId,
          quantity: i.quantity,
          customization: i.customization
        }))
      }
    })
      .then(setQuote)
      .catch(() => setQuote(null));
  }, [cart, pickupPref.fulfillmentType]);

  if (cart.length === 0) {
    return (
      <section className="section">
        <div className="container" style={{ maxWidth: 640 }}>
          <div className="card" style={{ textAlign: 'center', padding: '56px 28px' }}>
            <ShoppingBag size={40} style={{ margin: '0 auto 14px', color: 'var(--gold)' }} />
            <h1 style={{ fontSize: '2rem', marginBottom: 10 }}>Your Cart is Empty</h1>
            <p style={{ color: 'var(--choco-muted)', marginBottom: 24 }}>
              Explore our limited-edition December 31, 2026 New Year's Eve cakes and patisserie boxes!
            </p>
            <Link to="/menu" className="btn btn-gold btn-lg">
              Browse Menu <ArrowRight size={17} />
            </Link>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="section" style={{ paddingTop: 40 }}>
      <div className="container">
        <div style={{ marginBottom: 26 }}>
          <div className="section-kicker">Review Your Pre-Order</div>
          <h1 className="section-title">Shopping Cart</h1>
        </div>

        <div className="checkout-layout">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {cart.map((item) => (
              <div key={item.key} className="card" style={{ display: 'flex', gap: 18, alignItems: 'flex-start', flexWrap: 'wrap' }}>
                <img
                  src={item.image || '/images/cat-nye-special.jpg'}
                  alt={item.name}
                  style={{ width: 104, height: 104, borderRadius: 14, objectFit: 'cover', flexShrink: 0 }}
                />

                <div style={{ flex: 1, minWidth: 220 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
                    <div>
                      <Link to={`/products/${item.slug}`}>
                        <h3 style={{ fontSize: '1.15rem' }}>{item.name}</h3>
                      </Link>
                      <div style={{ fontSize: 13, color: 'var(--choco-muted)', marginTop: 4, lineHeight: 1.6 }}>
                        {item.customization?.weight && <span><strong>Size:</strong> {item.customization.weight} &bull; </span>}
                        {item.customization?.diet && <span>{item.customization.diet} &bull; </span>}
                        {item.customization?.flavour && <span><strong>Flavour:</strong> {item.customization.flavour} &bull; </span>}
                        {item.customization?.cream && <span><strong>Cream:</strong> {item.customization.cream}</span>}
                      </div>
                      {item.customization?.cakeMessage && (
                        <div style={{ fontSize: 12.5, color: 'var(--gold-dark)', marginTop: 4 }}>
                          <strong>Message:</strong> "{item.customization.cakeMessage}"
                        </div>
                      )}
                      {item.customization?.decorations?.length > 0 && (
                        <div style={{ fontSize: 12.5, color: 'var(--choco-muted)', marginTop: 3 }}>
                          <strong>Decorations:</strong> {item.customization.decorations.join(', ')}
                        </div>
                      )}
                      {item.customization?.specialInstructions && (
                        <div style={{ fontSize: 12.5, color: 'var(--choco-light)', marginTop: 3 }}>
                          <strong>Note:</strong> {item.customization.specialInstructions}
                        </div>
                      )}
                    </div>

                    <div style={{ textAlign: 'right' }}>
                      <div style={{ fontWeight: 700, fontSize: '1.1rem', color: 'var(--choco-deep)' }}>
                        {formatMoney(item.unitPrice * item.quantity, settings.currency_symbol)}
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--choco-light)' }}>
                        {formatMoney(item.unitPrice, settings.currency_symbol)} each
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', marginTop: 14 }}>
                    <div className="qty-stepper" style={{ height: 34 }}>
                      <button type="button" onClick={() => updateCartQty(item.key, item.quantity - 1)}>
                        <Minus size={13} />
                      </button>
                      <span>{item.quantity}</span>
                      <button type="button" onClick={() => updateCartQty(item.key, item.quantity + 1)}>
                        <Plus size={13} />
                      </button>
                    </div>

                    {item.isCustomizable && (
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() => setEditingItem(item)}
                      >
                        <SlidersHorizontal size={13} /> Edit Customization
                      </button>
                    )}

                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      onClick={() => removeFromCart(item.key)}
                    >
                      <Trash2 size={13} /> Remove
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Summary */}
          <div className="card sticky-card">
            <h3 style={{ fontSize: '1.35rem', marginBottom: 14 }}>Order Summary</h3>

            <div style={{ background: 'var(--gold-soft)', borderRadius: 12, padding: '12px 14px', marginBottom: 16, fontSize: 13 }}>
              <div style={{ fontWeight: 700, color: 'var(--choco-deep)', display: 'flex', alignItems: 'center', gap: 6 }}>
                <Calendar size={14} /> December 31, 2026
              </div>
              <div style={{ color: 'var(--choco-muted)', marginTop: 4, display: 'flex', alignItems: 'center', gap: 6 }}>
                <Clock size={14} />
                {pickupPref.slotLabel
                  ? `${pickupPref.fulfillmentType === 'delivery' ? 'Delivery' : 'Pickup'} Slot: ${pickupPref.slotLabel}`
                  : 'Select your preferred slot at checkout'}
              </div>
            </div>

            {quote ? (
              <>
                <div className="summary-row">
                  <span>Base Subtotal</span>
                  <strong>{formatMoney(quote.subtotal, settings.currency_symbol)}</strong>
                </div>
                {quote.customization_total > 0 && (
                  <div className="summary-row">
                    <span>Weights &amp; Customizations</span>
                    <strong>{formatMoney(quote.customization_total, settings.currency_symbol)}</strong>
                  </div>
                )}
                {pickupPref.fulfillmentType === 'delivery' && (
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
                  <span>Final Total</span>
                  <span>{formatMoney(quote.total_amount, settings.currency_symbol)}</span>
                </div>
              </>
            ) : (
              <div className="summary-row summary-total">
                <span>Estimated Total</span>
                <span>Calculating…</span>
              </div>
            )}

            <Link to="/checkout" className="btn btn-gold btn-lg" style={{ width: '100%', marginTop: 18 }}>
              Proceed to Checkout <ArrowRight size={17} />
            </Link>
            <Link to="/menu" className="btn btn-outline btn-sm" style={{ width: '100%', marginTop: 10 }}>
              Continue Shopping
            </Link>
          </div>
        </div>
      </div>

      {editingItem && (
        <CustomizationModal
          item={editingItem}
          onClose={() => setEditingItem(null)}
          onSave={(productInfo, form) => {
            updateCartCustomization(editingItem.key, productInfo, form);
            setEditingItem(null);
          }}
        />
      )}
    </section>
  );
}
