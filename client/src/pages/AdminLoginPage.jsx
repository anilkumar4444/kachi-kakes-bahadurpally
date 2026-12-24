import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { ShieldCheck, Lock, AlertCircle } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { apiRequest, setAdminToken } from '../lib/api';

export default function AdminLoginPage() {
  const navigate = useNavigate();
  const { settings, admin, setAdmin, adminChecked } = useStore();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  if (adminChecked && admin) {
    return <Navigate to="/admin" replace />;
  }

  const handleLogin = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiRequest('/admin/login', {
        method: 'POST',
        body: { email, password }
      });
      setAdminToken(res.token);
      setAdmin(res.admin);
      navigate('/admin');
    } catch (err) {
      setError(err.message || 'Login failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="section" style={{ minHeight: '72vh', display: 'flex', alignItems: 'center' }}>
      <div className="container" style={{ maxWidth: 440 }}>
        <div className="card" style={{ padding: '36px 30px', borderTop: '5px solid var(--gold)' }}>
          <div style={{ textAlign: 'center', marginBottom: 24 }}>
            <div style={{ width: 52, height: 52, borderRadius: 16, background: 'var(--choco-deep)', color: 'var(--gold-light)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 12px' }}>
              <ShieldCheck size={26} />
            </div>
            <div className="section-kicker">{settings.shop_name}</div>
            <h1 style={{ fontSize: '1.85rem' }}>Admin Sign In</h1>
            <p style={{ color: 'var(--choco-muted)', fontSize: 13.5, marginTop: 6 }}>
              Secure management portal for orders, products, slots, and store settings.
            </p>
          </div>

          {error && (
            <div className="alert alert-danger" style={{ marginBottom: 16 }}>
              <AlertCircle size={17} />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleLogin} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="form-group">
              <label className="form-label">Admin Email</label>
              <input
                type="email"
                className="input"
                required
                placeholder="admin@velvetcrumb.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <div className="form-group">
              <label className="form-label">Password</label>
              <input
                type="password"
                className="input"
                required
                placeholder="Enter password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>

            <button type="submit" className="btn btn-primary btn-lg" disabled={loading} style={{ width: '100%', marginTop: 6 }}>
              <Lock size={16} />
              {loading ? 'Signing In…' : 'Sign In to Dashboard'}
            </button>
          </form>
        </div>
      </div>
    </section>
  );
}
