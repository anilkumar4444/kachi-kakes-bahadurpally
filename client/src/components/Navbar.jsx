import { useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { ShoppingBag, Menu, X, Sparkles, ShieldCheck } from 'lucide-react';
import { useStore } from '../context/StoreContext';

export default function Navbar() {
  const { settings, cartCount } = useStore();
  const [open, setOpen] = useState(false);

  const closeDateText = settings.preorder_close_at
    ? new Date(settings.preorder_close_at).toLocaleString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      })
    : 'December 30, 2026';

  return (
    <>
      <div className="promo-bar">
        <Sparkles size={13} style={{ display: 'inline', verticalAlign: '-2px', marginRight: 6 }} />
        Exclusively for <strong>December 31, 2026</strong> Pre-Orders &bull; Orders close on <strong>{closeDateText}</strong> &bull; 100% Secure Online Payment
      </div>

      <header className="navbar">
        <div className="container navbar-inner">
          <Link to="/" className="brand" onClick={() => setOpen(false)}>
            <div className="brand-mark">
              {settings.logo_url ? (
                <img src={settings.logo_url} alt={settings.shop_name} />
              ) : (
                <Sparkles size={20} />
              )}
            </div>
            <div>
              <div className="brand-name">{settings.shop_name}</div>
              <div className="brand-sub">NYE 2026 Pre-Orders</div>
            </div>
          </Link>

          <nav className="nav-links">
            <NavLink to="/" end className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
              Home
            </NavLink>
            <NavLink to="/menu" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
              Menu
            </NavLink>
            <NavLink to="/track" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
              Track Order
            </NavLink>
            <NavLink to="/admin" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
              <ShieldCheck size={14} style={{ display: 'inline', verticalAlign: '-2px', marginRight: 4 }} />
              Admin
            </NavLink>
          </nav>

          <div className="nav-actions">
            <Link to="/cart" className="cart-btn" aria-label="Shopping cart">
              <ShoppingBag size={17} />
              <span>Cart</span>
              <span className="cart-badge">{cartCount}</span>
            </Link>
            <button
              className="mobile-toggle"
              onClick={() => setOpen((v) => !v)}
              aria-label="Toggle navigation menu"
            >
              {open ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>

        <div className={`mobile-menu ${open ? 'open' : ''}`}>
          <NavLink to="/" end className="nav-link" onClick={() => setOpen(false)}>Home</NavLink>
          <NavLink to="/menu" className="nav-link" onClick={() => setOpen(false)}>Menu / Products</NavLink>
          <NavLink to="/cart" className="nav-link" onClick={() => setOpen(false)}>Shopping Cart ({cartCount})</NavLink>
          <NavLink to="/track" className="nav-link" onClick={() => setOpen(false)}>Track Order</NavLink>
          <NavLink to="/admin" className="nav-link" onClick={() => setOpen(false)}>Admin Dashboard</NavLink>
        </div>
      </header>
    </>
  );
}
