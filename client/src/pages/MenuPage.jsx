import { useEffect, useState } from 'react';
import { Search, SlidersHorizontal } from 'lucide-react';
import { apiRequest } from '../lib/api';
import ProductCard from '../components/ProductCard';

export default function MenuPage() {
  const [products, setProducts] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    const params = new URLSearchParams();
    if (search.trim()) params.set('search', search.trim());

    apiRequest(`/products?${params.toString()}`)
      .then(setProducts)
      .catch(() => setProducts([]))
      .finally(() => setLoading(false));
  }, [search]);

  return (
    <section className="section" style={{ paddingTop: 44 }}>
      <div className="container">
        <div className="section-head" style={{ marginBottom: 24 }}>
          <div>
            <div className="section-kicker">December 31, 2026 Collection</div>
            <h1 className="section-title">Patisserie Menu</h1>
            <p className="section-desc">
              Every cake and dessert box is baked fresh to order for New Year's Eve. Click any cake to customize weight, flavour, and inscription.
            </p>
          </div>

          <div style={{ position: 'relative', minWidth: 260, flex: '0 1 320px' }}>
            <Search
              size={16}
              style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', color: 'var(--choco-light)' }}
            />
            <input
              type="search"
              className="input"
              style={{ paddingLeft: 40, borderRadius: 999 }}
              placeholder="Search cakes & treats…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        {/* Only All Creations filter pill */}
        <div className="pill-bar" style={{ marginBottom: 28 }}>
          <button
            type="button"
            className="pill active"
            onClick={() => setSearch('')}
          >
            All Creations
          </button>
        </div>

        {loading ? (
          <div className="card" style={{ textAlign: 'center', padding: 48, color: 'var(--choco-muted)' }}>
            Loading delicious creations…
          </div>
        ) : products.length === 0 ? (
          <div className="card" style={{ textAlign: 'center', padding: 48 }}>
            <SlidersHorizontal size={28} style={{ margin: '0 auto 10px', color: 'var(--gold-dark)' }} />
            <h3>No products match your search</h3>
            <p style={{ color: 'var(--choco-muted)' }}>Try clearing your search text.</p>
            <button className="btn btn-outline btn-sm" onClick={() => setSearch('')}>
              Show All Creations
            </button>
          </div>
        ) : (
          <div className="product-grid">
            {products.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
