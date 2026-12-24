import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight, Calendar, Clock, ShieldCheck, MailCheck,
  Sparkles, Truck, Store, ChevronRight
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { apiRequest } from '../lib/api';
import CountdownTimer from '../components/CountdownTimer';
import ProductCard from '../components/ProductCard';

export default function HomePage() {
  const { settings, categories } = useStore();
  const [featured, setFeatured] = useState([]);

  useEffect(() => {
    apiRequest('/products?featured=true')
      .then((rows) => setFeatured(rows.slice(0, 6)))
      .catch(() => {});
  }, []);

  const closeFormatted = settings.preorder_close_at
    ? new Date(settings.preorder_close_at).toLocaleString('en-IN', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      })
    : 'December 30, 2026, 11:59 PM';

  return (
    <div>
      {/* Hero Banner */}
      <section className="hero">
        <img
          src="/images/hero-nye-banner.jpg"
          alt="Luxury New Year's Eve chocolate and gold leaf celebration cake"
          className="hero-bg"
        />
        <div className="hero-overlay" />
        <div className="container">
          <div className="hero-content fade-up">
            <div className="eyebrow">
              <Sparkles size={13} />
              Limited Edition &bull; December 31, 2026
            </div>
            <h1>Celebrate New Year with Something Sweet!</h1>
            <p className="hero-subtitle">
              Pre-order your favourite cakes and treats for December 31st.
            </p>

            <CountdownTimer target="2026-12-31T23:59:59+05:30" />

            <div className="hero-cta-row">
              <Link to="/menu" className="btn btn-gold btn-lg">
                Order Now
                <ArrowRight size={18} />
              </Link>
              <Link
                to="/menu?category=new-year-special-cakes"
                className="btn btn-outline btn-lg"
                style={{ color: '#FFF9F2', borderColor: 'rgba(255,249,242,0.45)' }}
              >
                Explore NYE Specials
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Key Pre-Order Information Strip */}
      <section className="info-strip">
        <div className="container">
          <div className="info-strip-card">
            <div className="info-item">
              <div className="info-icon"><Calendar size={20} /></div>
              <div>
                <h4>Pre-Order Closing Date</h4>
                <p>{closeFormatted}</p>
              </div>
            </div>
            <div className="info-item">
              <div className="info-icon"><Clock size={20} /></div>
              <div>
                <h4>Pickup / Delivery Date</h4>
                <p>Exclusively December 31, 2026 (timed slots)</p>
              </div>
            </div>
            <div className="info-item">
              <div className="info-icon"><ShieldCheck size={20} /></div>
              <div>
                <h4>Direct UPI / QR Payment</h4>
                <p>Scan owner QR via GPay, PhonePe, Paytm or UPI</p>
              </div>
            </div>
            <div className="info-item">
              <div className="info-icon"><MailCheck size={20} /></div>
              <div>
                <h4>WhatsApp Confirmation</h4>
                <p>Instant order confirmation &amp; updates on WhatsApp</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Ordering Window Notice if Paused/Closed */}
      {settings.ordering_window && !settings.ordering_window.allowed && (
        <section style={{ paddingTop: 28 }}>
          <div className="container">
            <div className="alert alert-warning">
              <strong>Pre-Ordering Notice:</strong> {settings.ordering_window?.reason || 'Online pre-ordering is currently paused.'}
            </div>
          </div>
        </section>
      )}

      {/* Categories Showcase */}
      <section className="section">
        <div className="container">
          <div className="section-head">
            <div>
              <div className="section-kicker">Artisanal Collection</div>
              <h2 className="section-title">Browse by Category</h2>
              <p className="section-desc">
                From golden countdown showstoppers to fudgy brownie boxes — baked fresh on December 31st.
              </p>
            </div>
            <Link to="/menu" className="btn btn-outline btn-sm">
              View Full Menu <ChevronRight size={15} />
            </Link>
          </div>

          <div className="category-grid">
            {categories.map((cat) => (
              <Link
                key={cat.id}
                to={`/menu?category=${cat.slug}`}
                className="category-card"
              >
                <div className="category-thumb">
                  <img
                    src={cat.image_url || '/images/cat-nye-special.jpg'}
                    alt={cat.name}
                    loading="lazy"
                  />
                </div>
                <div className="category-body">
                  <div className="category-name">{cat.name}</div>
                  <div className="category-count">
                    {cat.product_count} {cat.product_count === 1 ? 'creation' : 'creations'}
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Featured New Year Picks */}
      <section className="section section-alt">
        <div className="container">
          <div className="section-head">
            <div>
              <div className="section-kicker">Chef's Recommendations</div>
              <h2 className="section-title">Most Loved for New Year's Eve</h2>
              <p className="section-desc">
                Customize weights, flavours, egg/eggless preferences, cream finishes, and your 2027 message.
              </p>
            </div>
            <Link to="/menu" className="btn btn-primary btn-sm">
              Shop All Cakes <ArrowRight size={15} />
            </Link>
          </div>

          <div className="product-grid">
            {featured.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section className="section">
        <div className="container">
          <div style={{ textAlign: 'center', maxWidth: 640, margin: '0 auto 42px' }}>
            <div className="section-kicker">Seamless Pre-Ordering</div>
            <h2 className="section-title">Reserve Your Cake in 3 Simple Steps</h2>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: 22 }}>
            <div className="card" style={{ textAlign: 'center', padding: '30px 24px' }}>
              <div className="info-icon" style={{ margin: '0 auto 14px', width: 52, height: 52, borderRadius: 16 }}>
                <Sparkles size={24} />
              </div>
              <h3 style={{ fontSize: '1.25rem', marginBottom: 8 }}>1. Pick &amp; Customize</h3>
              <p style={{ color: 'var(--choco-muted)', fontSize: 14, margin: 0 }}>
                Choose your cake weight, flavour, eggless or classic sponge, frosting, gold-leaf accents, and custom inscription.
              </p>
            </div>

            <div className="card" style={{ textAlign: 'center', padding: '30px 24px' }}>
              <div className="info-icon" style={{ margin: '0 auto 14px', width: 52, height: 52, borderRadius: 16, background: 'var(--blush-soft)', color: '#B05A6B' }}>
                {settings.home_delivery_enabled ? <Truck size={24} /> : <Store size={24} />}
              </div>
              <h3 style={{ fontSize: '1.25rem', marginBottom: 8 }}>2. Pin Location &amp; Slot</h3>
              <p style={{ color: 'var(--choco-muted)', fontSize: 14, margin: 0 }}>
                Choose Shop Pickup or Home Delivery for December 31, 2026, pin your address on the interactive map, and reserve your time slot.
              </p>
            </div>

            <div className="card" style={{ textAlign: 'center', padding: '30px 24px' }}>
              <div className="info-icon" style={{ margin: '0 auto 14px', width: 52, height: 52, borderRadius: 16, background: 'var(--success-bg)', color: 'var(--success-text)' }}>
                <ShieldCheck size={24} />
              </div>
              <h3 style={{ fontSize: '1.25rem', marginBottom: 8 }}>3. Pay Securely Online</h3>
              <p style={{ color: 'var(--choco-muted)', fontSize: 14, margin: 0 }}>
                Complete instant payment via UPI, GPay, PhonePe, or card. Automatic backend verification triggers your confirmation email.
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
