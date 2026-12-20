import { useState, useEffect } from 'react';
import { useTheme } from '../../context/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import { FiSun, FiMoon, FiMenu, FiX, FiArrowUpRight } from 'react-icons/fi';
import './Navbar.css';

export default function Navbar({ scrolled }) {
  const { theme, toggleTheme } = useTheme();
  const { isAuthenticated, isAdmin } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [activeSection, setActiveSection] = useState('home');

  useEffect(() => {
    const ids = ['home', 'events', 'features', 'how-it-works', 'pricing', 'contact'];
    const handle = () => {
      for (const id of ids) {
        const el = document.getElementById(id);
        if (el) {
          const r = el.getBoundingClientRect();
          if (r.top <= 140 && r.bottom > 140) {
            setActiveSection(id);
            break;
          }
        }
      }
    };
    window.addEventListener('scroll', handle, { passive: true });
    return () => window.removeEventListener('scroll', handle);
  }, []);

  const go = (id) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
    setMobileOpen(false);
  };

  const links = [
    { id: 'home', label: 'Home' },
    { id: 'events', label: 'Events' },
    { id: 'features', label: 'Features' },
    { id: 'pricing', label: 'Pricing' },
    { id: 'contact', label: 'Contact' },
  ];

  return (
    <>
      {/* Floating Glass Navbar: hidden at top on desktop (Hero renders the sculpted organic notch), appears smoothly on scroll */}
      <nav className={`nav ${scrolled ? 'nav-scrolled' : 'nav-at-top'}`}>
        <div className="nav-inner container">
          <button onClick={() => go('home')} className="nav-logo">
            <div className="nav-logo-mark">L</div>
            <span className="nav-logo-text">L'OrdalTre<span className="nav-logo-dot">.in</span></span>
          </button>

          <div className="nav-center">
            {links.map((l) => (
              <button
                key={l.id}
                className={`nav-link ${activeSection === l.id ? 'nav-link-active' : ''}`}
                onClick={() => go(l.id)}
              >
                {l.label}
              </button>
            ))}
            <a href="/tutorial" className="nav-link" style={{ textDecoration: 'none' }}>
              Panduan EO
            </a>
          </div>

          <div className="nav-right">
            <button className="nav-icon-btn" onClick={toggleTheme} aria-label="Toggle theme">
              {theme === 'dark' ? <FiSun size={16} /> : <FiMoon size={16} />}
            </button>
            {isAuthenticated ? (
              <a href={isAdmin ? '/admin' : '/dashboard'} className="nav-dashboard-btn">
                Dashboard <FiArrowUpRight size={14} />
              </a>
            ) : (
              <a href="/login" className="nav-dashboard-btn">
                Login <FiArrowUpRight size={14} />
              </a>
            )}
            <button className="nav-mobile-btn" onClick={() => setMobileOpen(true)} aria-label="Menu">
              <FiMenu size={20} />
            </button>
          </div>
        </div>
      </nav>

      {/* Mobile Drawer */}
      <div className={`nav-drawer ${mobileOpen ? 'nav-drawer-open' : ''}`}>
        <div className="nav-drawer-header">
          <div className="nav-logo">
            <div className="nav-logo-mark">L</div>
            <span className="nav-logo-text">L'OrdalTre<span className="nav-logo-dot">.in</span></span>
          </div>
          <button className="nav-icon-btn" onClick={() => setMobileOpen(false)} aria-label="Tutup menu">
            <FiX size={19} />
          </button>
        </div>
        <div className="nav-drawer-body">
          {links.map((l) => (
            <button
              key={l.id}
              className={`nav-drawer-link ${activeSection === l.id ? 'nav-drawer-link-active' : ''}`}
              onClick={() => go(l.id)}
            >
              {l.label}
            </button>
          ))}
          <a href="/tutorial" className="nav-drawer-link" style={{ textDecoration: 'none', color: 'var(--accent-primary)', fontWeight: 700 }}>
            Panduan EO
          </a>
        </div>
        <div className="nav-drawer-footer">
          {isAuthenticated ? (
            <a href={isAdmin ? '/admin' : '/dashboard'} className="btn-primary" style={{ width: '100%', textAlign: 'center', display: 'inline-flex', justifyContent: 'center' }}>
              Dashboard
            </a>
          ) : (
            <a href="/login" className="btn-primary" style={{ width: '100%', textAlign: 'center', display: 'inline-flex', justifyContent: 'center' }}>
              Login EO
            </a>
          )}
        </div>
      </div>
      {mobileOpen && <div className="nav-backdrop" onClick={() => setMobileOpen(false)} />}
    </>
  );
}
