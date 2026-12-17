import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { FiLock, FiUser, FiArrowRight, FiAlertCircle, FiGlobe } from 'react-icons/fi';
import { useAuth } from '../../context/AuthContext';

export default function TenantLogin() {
  const navigate = useNavigate();
  const { login } = useAuth();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [subdomain, setSubdomain] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const res = await login(subdomain ? subdomain.trim().toLowerCase() : undefined, username.trim(), password);
      // Auto-redirect based on role
      const target = res.redirect || '/dashboard';
      navigate(target);
    } catch (err) {
      const msg = err.response?.data?.message || 'Login gagal. Periksa username dan password Anda.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleQuickDemoBudi = () => {
    setUsername('budi_events');
    setPassword('budi123');
    setSubdomain('budi');
  };

  const handleQuickDemoAdmin = () => {
    setUsername('superadmin');
    setPassword('admin123');
    setSubdomain('');
  };

  return (
    <div style={{
      minHeight: '100vh',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '24px',
      background: 'var(--gradient-hero)'
    }}>
      <div className="glass-card-strong animate-fadeInUp" style={{
        maxWidth: '440px',
        width: '100%',
        padding: '36px 32px',
        borderRadius: 'var(--radius-xl)',
        border: '1px solid var(--border-glass)',
        boxShadow: 'var(--shadow-xl)'
      }}>
        {/* Header */}
        <div style={{ textAlign: 'center', marginBottom: '28px' }}>
          <Link to="/" style={{ textDecoration: 'none' }}>
            <h1 style={{ fontSize: '24px', fontWeight: '800', margin: '0 0 6px', color: 'var(--text-primary)' }}>
              L'OrdalTre<span className="gradient-text">.in</span>
            </h1>
          </Link>
          <h2 style={{ fontSize: '18px', fontWeight: '600', color: 'var(--text-secondary)', margin: '0 0 6px' }}>
            Portal Masuk Platform
          </h2>
          <p style={{ fontSize: '12px', color: 'var(--text-muted)', margin: 0 }}>
            Masuk ke akun Event Organizer atau Super Admin
          </p>
        </div>

        {error && (
          <div style={{
            display: 'flex',
            alignItems: 'flex-start',
            gap: '8px',
            background: 'rgba(239, 68, 68, 0.12)',
            border: '1px solid rgba(239, 68, 68, 0.3)',
            borderRadius: 'var(--radius-md)',
            padding: '12px 14px',
            marginBottom: '20px',
            fontSize: '13px',
            color: '#f87171',
            lineHeight: 1.4
          }}>
            <FiAlertCircle size={18} style={{ flexShrink: 0, marginTop: '2px' }} />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit}>
          {/* Subdomain (Optional) */}
          <div style={{ marginBottom: '16px' }}>
            <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: 'var(--text-secondary)', marginBottom: '6px' }}>
              Subdomain Anda (Opsional)
            </label>
            <div style={{
              display: 'flex',
              alignItems: 'center',
              padding: '10px 14px',
              background: 'rgba(255, 255, 255, 0.04)',
              border: '1px solid var(--border-glass)',
              borderRadius: 'var(--radius-md)'
            }}>
              <FiGlobe size={16} color="var(--text-muted)" style={{ marginRight: '8px' }} />
              <input
                type="text"
                value={subdomain}
                onChange={(e) => setSubdomain(e.target.value)}
                placeholder="contoh: budi"
                style={{
                  background: 'none',
                  border: 'none',
                  outline: 'none',
                  color: 'var(--accent-primary)',
                  width: '100%',
                  fontSize: '13px',
                  fontWeight: '600'
                }}
              />
              <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>.lordaltren.in</span>
            </div>
          </div>

          {/* Username / Email */}
          <div style={{ marginBottom: '16px' }}>
            <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: 'var(--text-secondary)', marginBottom: '6px' }}>
              Username atau Email Resmi
            </label>
            <div style={{
              display: 'flex',
              alignItems: 'center',
              padding: '12px 14px',
              background: 'rgba(255, 255, 255, 0.04)',
              border: '1px solid var(--border-glass)',
              borderRadius: 'var(--radius-md)'
            }}>
              <FiUser size={16} color="var(--text-muted)" style={{ marginRight: '8px' }} />
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="budi_events atau budi@email.com"
                required
                style={{
                  background: 'none',
                  border: 'none',
                  outline: 'none',
                  color: 'var(--text-primary)',
                  width: '100%',
                  fontSize: '14px'
                }}
              />
            </div>
          </div>

          {/* Password */}
          <div style={{ marginBottom: '24px' }}>
            <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: 'var(--text-secondary)', marginBottom: '6px' }}>
              Password Akun
            </label>
            <div style={{
              display: 'flex',
              alignItems: 'center',
              padding: '12px 14px',
              background: 'rgba(255, 255, 255, 0.04)',
              border: '1px solid var(--border-glass)',
              borderRadius: 'var(--radius-md)'
            }}>
              <FiLock size={16} color="var(--text-muted)" style={{ marginRight: '8px' }} />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                required
                style={{
                  background: 'none',
                  border: 'none',
                  outline: 'none',
                  color: 'var(--text-primary)',
                  width: '100%',
                  fontSize: '14px'
                }}
              />
            </div>
          </div>

          <button
            type="submit"
            className="btn-primary"
            disabled={loading}
            style={{ width: '100%', padding: '12px', fontSize: '14px', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '8px' }}
          >
            {loading ? 'Memverifikasi Akun...' : <>Masuk ke Platform <FiArrowRight size={16} /></>}
          </button>
        </form>

        {/* Quick Demo Fill (Unified) */}
        <div style={{ marginTop: '20px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <div style={{ fontSize: '11px', color: 'var(--text-muted)', textAlign: 'center', fontWeight: '600', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
            Akses Cepat Mode Demo:
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
            <button
              type="button"
              onClick={handleQuickDemoBudi}
              style={{
                background: 'rgba(59, 130, 246, 0.08)',
                border: '1px dashed rgba(59, 130, 246, 0.5)',
                borderRadius: 'var(--radius-md)',
                padding: '8px 10px',
                color: '#60a5fa',
                fontSize: '11px',
                fontWeight: '600',
                cursor: 'pointer',
                textAlign: 'center'
              }}
            >
              ⚡ Demo EO (Budi)
            </button>
            <button
              type="button"
              onClick={handleQuickDemoAdmin}
              style={{
                background: 'rgba(94, 173, 182, 0.08)',
                border: '1px dashed rgba(94, 173, 182, 0.5)',
                borderRadius: 'var(--radius-md)',
                padding: '8px 10px',
                color: 'var(--accent-primary)',
                fontSize: '11px',
                fontWeight: '600',
                cursor: 'pointer',
                textAlign: 'center'
              }}
            >
              👑 Demo Admin
            </button>
          </div>
        </div>

        <div style={{ marginTop: '24px', textAlign: 'center', fontSize: '12px' }}>
          <Link to="/" style={{ color: 'var(--text-muted)', textDecoration: 'none' }}>
            ← Kembali ke Beranda
          </Link>
        </div>
      </div>
    </div>
  );
}
