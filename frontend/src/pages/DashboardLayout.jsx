import { useState } from 'react';
import { Outlet, NavLink, useNavigate } from 'react-router-dom';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { FiGrid, FiCalendar, FiUsers, FiUserCheck, FiCreditCard, FiSettings, FiLogOut, FiSun, FiMoon, FiMenu, FiX, FiShield, FiExternalLink } from 'react-icons/fi';
import './DashboardLayout.css';

const NAV_ITEMS = [
  { path: '/dashboard', icon: FiGrid, label: 'Overview', end: true },
  { path: '/dashboard/events', icon: FiCalendar, label: 'Event Manager' },
  { path: '/dashboard/customers', icon: FiUserCheck, label: 'Status Pelanggan' },
  { path: '/dashboard/staff', icon: FiUsers, label: 'Staff' },
  { path: '/dashboard/billing', icon: FiCreditCard, label: 'Billing' },
  { path: '/dashboard/settings', icon: FiSettings, label: 'Settings' },
];

const PACKAGE_LABELS = {
  PACKAGE_1: { name: 'Standard (Pay-Per-Ticket)', color: '#8b5cf6' },
  PACKAGE_2: { name: 'Pro (Unlimited)', color: '#22c55e' },
  PACKAGE_3: { name: 'Enterprise (Hybrid)', color: '#f59e0b' },
};

export default function DashboardLayout() {
  const { theme, toggleTheme } = useTheme();
  const { tenant, logout } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  const domain = tenant?.domain_name ? `${tenant.domain_name}.lordaltren.in` : 'demo.lordaltren.in';
  const pkgInfo = PACKAGE_LABELS[tenant?.package_id] || PACKAGE_LABELS.PACKAGE_1;
  const initial = (tenant?.name || tenant?.domain_name || 'T').charAt(0).toUpperCase();

  return (
    <div className="dashboard-layout">
      {/* Floating Glassmorphism Pill Sidebar */}
      <aside className={`dash-sidebar ${sidebarOpen ? 'dash-sidebar-open' : ''}`}>
        <div className="dash-sidebar-header">
          <a href="/" className="dash-logo" title="L'OrdalTre.in">
            <div className="dash-brand-orb"><span>L</span></div>
            <span className="dash-brand-wordmark">L'OrdalTre<span className="logo-dot">.in</span></span>
          </a>
          <button className="dash-sidebar-close" onClick={() => setSidebarOpen(false)}>
            <FiX size={20} />
          </button>
        </div>

        <nav className="dash-nav">
          {NAV_ITEMS.map(item => (
            <NavLink
              key={item.path}
              to={item.path}
              end={item.end}
              className={({ isActive }) => `dash-nav-item ${isActive ? 'dash-nav-active' : ''}`}
              data-tooltip={item.label}
              title={item.label}
              onClick={() => setSidebarOpen(false)}
            >
              <span className="dash-nav-icon-wrap"><item.icon size={19} /></span>
              <span className="dash-nav-label">{item.label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="dash-sidebar-footer">
          <button
            className="dash-nav-item"
            onClick={toggleTheme}
            data-tooltip={theme === 'dark' ? 'Mode Terang' : 'Mode Gelap'}
            title={theme === 'dark' ? 'Mode Terang' : 'Mode Gelap'}
          >
            <span className="dash-nav-icon-wrap">
              {theme === 'dark' ? <FiSun size={18} /> : <FiMoon size={18} />}
            </span>
            <span className="dash-nav-label">{theme === 'dark' ? 'Light Mode' : 'Dark Mode'}</span>
          </button>
          <button
            className="dash-nav-item dash-logout"
            onClick={handleLogout}
            data-tooltip="Keluar"
            title="Keluar"
          >
            <span className="dash-nav-icon-wrap"><FiLogOut size={18} /></span>
            <span className="dash-nav-label">Keluar</span>
          </button>
        </div>
      </aside>

      {/* Overlay */}
      {sidebarOpen && <div className="dash-overlay" onClick={() => setSidebarOpen(false)} />}

      {/* Main Content */}
      <main className="dash-main">
        <header className="dash-topbar">
          <button className="dash-menu-btn" onClick={() => setSidebarOpen(true)}>
            <FiMenu size={20} />
          </button>
          <div className="dash-topbar-info">
            <div className="dash-topbar-title-row">
              <h2 className="dash-topbar-title">Dashboard</h2>
              <span className="dash-tenant-pkg" style={{ borderColor: `${pkgInfo.color}38`, background: `${pkgInfo.color}14`, color: pkgInfo.color }}>
                <FiShield size={11} />
                <span>{pkgInfo.name}</span>
              </span>
            </div>
            <span className="dash-topbar-domain">{domain}</span>
          </div>
          <div className="dash-topbar-right">
            <a
              href={`/t/${tenant?.domain_name || ''}`}
              target="_blank"
              rel="noopener noreferrer"
              className="dash-quick-ticket-btn"
              title="Buka Website Penjualan Tiket Publik"
            >
              <FiExternalLink size={14} />
              <span>Web Tiket Saya</span>
            </a>
            <div className="dash-avatar" title={tenant?.name || domain}>
              <span>{initial}</span>
            </div>
          </div>
        </header>

        <div className="dash-content">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
