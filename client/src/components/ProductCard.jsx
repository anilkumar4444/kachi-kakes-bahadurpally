import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Minus, ShoppingBag, SlidersHorizontal } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { availabilityBadge, formatMoney } from '../lib/format';

export default function ProductCard({ product }) {
  const { settings, addToCart } = useStore();
  const [qty, setQty] = useState(1);
  const avail = availabilityBadge(product.availability_status);
  const soldOut = product.availability_status === 'sold_out' || Number(product.available_stock) <= 0;
  const sizes = Array.isArray(product.available_sizes) ? product.available_sizes : [];

  const handleQuickAdd = () => {
    if (soldOut) return;
    addToCart(product, qty, {
      weight: sizes[0] || product.unit_label,
      diet: product.is_customizable ? 'Eggless' : ''
    });
    setQty(1);
  };

  return (
    <article className="product-card">
      <Link to={`/products/${product.slug}`} className="product-media">
        <img
          src={product.image_url || '/images/cat-nye-special.jpg'}
          alt={product.name}
          loading="lazy"
        />
        <div className="product-badges">
          <span className={`badge ${avail.cls}`}>{avail.label}</span>
          {product.is_featured && <span className="badge badge-dark">NYE Pick</span>}
        </div>
      </Link>

      <div className="product-content">
        <div className="product-cat">{product.category_name}</div>
        <Link to={`/products/${product.slug}`}>
          <h3 className="product-title">{product.name}</h3>
        </Link>
        <p className="product-desc">{product.short_description || product.description}</p>

        {sizes.length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginBottom: 12 }}>
            {sizes.slice(0, 4).map((sz) => (
              <span
                key={sz}
                style={{
                  fontSize: 11,
                  fontWeight: 600,
                  padding: '3px 8px',
                  borderRadius: 6,
                  background: '#F8EFE5',
                  color: '#6E5040'
                }}
              >
                {sz}
              </span>
            ))}
            {sizes.length > 4 && (
              <span style={{ fontSize: 11, color: '#9E7F6E', padding: '3px 4px' }}>+{sizes.length - 4}</span>
            )}
          </div>
        )}

        <div className="product-price-row">
          <div>
            <span className="price">{formatMoney(product.base_price, settings.currency_symbol)}</span>
            <span className="price-unit"> / {product.unit_label}</span>
          </div>
          {product.is_customizable && (
            <Link to={`/products/${product.slug}`} className="badge badge-gold" style={{ fontSize: 11 }}>
              <SlidersHorizontal size={11} />
              Customize
            </Link>
          )}
        </div>

        <div className="product-actions">
          <div className="qty-stepper" aria-label="Quantity">
            <button type="button" onClick={() => setQty((q) => Math.max(1, q - 1))} disabled={soldOut}>
              <Minus size={13} />
            </button>
            <span>{qty}</span>
            <button
              type="button"
              onClick={() => setQty((q) => Math.min(Number(product.available_stock || 10), Number(settings.max_order_qty || 10), q + 1))}
              disabled={soldOut}
            >
              <Plus size={13} />
            </button>
          </div>

          <button
            type="button"
            className="btn btn-primary btn-sm"
            style={{ flex: 1 }}
            disabled={soldOut}
            onClick={handleQuickAdd}
          >
            <ShoppingBag size={14} />
            {soldOut ? 'Sold Out' : 'Add to Cart'}
          </button>
        </div>
      </div>
    </article>
  );
}
