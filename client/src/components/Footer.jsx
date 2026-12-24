import { Link } from 'react-router-dom';
import { MapPin, Phone, Mail, MessageCircle, Clock } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { buildWhatsAppLink } from '../lib/format';

export default function Footer() {
  const { settings } = useStore();
  const fullAddress = [
    settings.shop_address,
    settings.shop_city,
    settings.shop_state,
    settings.shop_pincode
  ].filter(Boolean).join(', ');

  return (
    <footer className="footer">
      <div className="container">
        <div className="footer-grid">
          <div>
            <h3 style={{ color: '#FFF9F2', fontSize: '1.5rem', marginBottom: 8 }}>{settings.shop_name}</h3>
            <p style={{ maxWidth: 320 }}>{settings.tagline}</p>
            <p style={{ marginTop: 12, color: '#F0D797' }}>
              <Clock size={14} style={{ display: 'inline', verticalAlign: '-2px', marginRight: 6 }} />
              Exclusive NYE Pickup &amp; Delivery: Dec 31, 2026
            </p>
          </div>

          <div>
            <h4>Explore</h4>
            <Link to="/">Home</Link>
            <Link to="/menu">Full Cake Menu</Link>
            <Link to="/menu?category=new-year-special-cakes">New Year Specials</Link>
            <Link to="/menu?category=custom-cakes">Custom Cakes</Link>
          </div>

          <div>
            <h4>Customer Care</h4>
            <Link to="/cart">Shopping Cart</Link>
            <Link to="/checkout">Checkout</Link>
            <Link to="/track">Track Your Order</Link>
            <Link to="/admin/login">Admin Login</Link>
          </div>

          <div>
            <h4>Visit &amp; Contact</h4>
            <p><MapPin size={14} style={{ display: 'inline', verticalAlign: '-2px', marginRight: 6 }} />{fullAddress}</p>
            <p><Phone size={14} style={{ display: 'inline', verticalAlign: '-2px', marginRight: 6 }} />{settings.contact_phone}</p>
            <p><Mail size={14} style={{ display: 'inline', verticalAlign: '-2px', marginRight: 6 }} />{settings.contact_email}</p>
            <a
              href={buildWhatsAppLink(settings.whatsapp_number, `Hi ${settings.shop_name}! I have a question about my New Year's Eve 2026 cake pre-order.`)}
              target="_blank"
              rel="noreferrer"
              className="btn btn-gold btn-sm"
              style={{ display: 'inline-flex', marginTop: 10, color: '#24140D' }}
            >
              <MessageCircle size={15} />
              Chat on WhatsApp
            </a>
          </div>
        </div>

        <div className="footer-bottom">
          <span>© 2026 {settings.shop_name}. Crafted for December 31, 2026 celebrations.</span>
          <span>UPI / QR Code Payments &bull; Manual Confirmation &amp; WhatsApp Updates</span>
        </div>
      </div>
    </footer>
  );
}
