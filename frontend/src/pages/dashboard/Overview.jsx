import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import api from '../../services/api';
import {
  FiTrendingUp, FiCalendar, FiUsers, FiDollarSign, FiArrowUpRight,
  FiArrowDownRight, FiAlertCircle, FiShield, FiArrowRight,
  FiExternalLink, FiCopy, FiCheck
} from 'react-icons/fi';
import './Overview.css';

export default function Overview() {
  const { tenant } = useAuth();
  const navigate = useNavigate();
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    let isMounted = true;
    const fetchStats = async () => {
      if (!tenant?.tenant_id) {
        setLoading(false);
        return;
      }
      try {
        const res = await api.get(`/events/${tenant.tenant_id}/dashboard/stats`);
        if (isMounted && res.data?.success) {
          setStats(res.data.data);
        }
      } catch (err) {
        console.warn('Dashboard stats fetch fallback to local tenant data:', err.message);
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    fetchStats();
    return () => { isMounted = false; };
  }, [tenant]);

  // Derived from backend stats (source of truth) — NO demo/mock data.
  // New EO: activeEvents=0, tickets=0, revenue=0, staff=0, empty transactions.
  const packageId = stats?.package_id || stats?.package?.package_id || tenant?.package_id || 'PACKAGE_1';
  const activeEvents = stats?.active_events ?? 0;
  const maxLimit = stats?.max_event_limit ?? tenant?.max_event_limit ?? stats?.package?.max_event_limit ?? 2;
  const isUnlimited = maxLimit === null || maxLimit === undefined;
  const usagePercent = isUnlimited ? 0 : (maxLimit > 0 ? Math.min(100, Math.round((activeEvents / maxLimit) * 100)) : 0);
  const isAtLimit = !isUnlimited && activeEvents >= maxLimit;

  const totalTickets = stats?.total_tickets_sold ?? 0;
  const totalRevenue = stats?.total_revenue ?? 0;
  const depositBalance = stats?.tenant_deposit ?? tenant?.current_deposit_balance ?? 0;

  const formatIDR = (val) => new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(val || 0);

  const statCards = [
    {
      label: 'Event Aktif',
      value: isUnlimited ? `${activeEvents} (Unlimited)` : `${activeEvents} / ${maxLimit}`,
      change: isAtLimit ? 'Limit tercapai' : `${isUnlimited ? '∞' : maxLimit - activeEvents} tersisa`,
      up: !isAtLimit,
      icon: FiCalendar,
      color: '#8b5cf6'
    },
    {
      label: 'Tiket Terjual',
      value: totalTickets.toLocaleString('id-ID'),
      change: '+100%',
      up: true,
      icon: FiUsers,
      color: '#22c55e'
    },
    {
      label: 'Total Revenue',
      value: formatIDR(totalRevenue),
      change: 'Gross Penjualan',
      up: true,
      icon: FiDollarSign,
      color: '#f59e0b'
    },
    {
      label: packageId === 'PACKAGE_1' ? 'Saldo Deposit' : 'Status Paket',
      value: packageId === 'PACKAGE_1' ? formatIDR(depositBalance) : (tenant?.tenant_status || 'ACTIVE'),
      change: packageId === 'PACKAGE_1' ? 'Fee Rp 2.000 / tiket' : 'Langganan Flat',
      up: packageId === 'PACKAGE_1' ? depositBalance > 10000 : true,
      icon: FiTrendingUp,
      color: '#3b82f6'
    },
  ];

  // Empty state when no transactions — NEVER demo/mock orders.
  const recentOrders = stats?.recent_transactions?.length > 0 ? stats.recent_transactions : [];

  const ticketingPath = tenant?.domain_name ? `/t/${tenant.domain_name}` : null;
  const fullTicketingUrl = ticketingPath ? `${window.location.origin}${ticketingPath}` : 'Menunggu subdomain dari Admin…';

  const handleCopyLink = () => {
    navigator.clipboard.writeText(fullTicketingUrl);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2500);
  };

  return (
    <div className="overview">
      <div className="overview-header">
        <h1>Halo, {tenant?.name || tenant?.domain_name || 'Partner'}! 👋</h1>
        <p>Kelola event, tiket, dan monitor performa penjualan kamu secara realtime.</p>
      </div>

      {/* Direct Ticketing Portal Link Card */}
      <div className="ov-ticket-portal-banner glass-card">
        <div className="ov-tp-left">
          <div className="ov-tp-badge">
            <span className="ov-tp-pulse" />
            <span>WEBSITE TICKETING LIVE</span>
          </div>
          <h2>Website Penjualan Tiket Siap Dibagikan! 🎟️</h2>
          <p>
            Calon penonton dapat langsung memesan tiket dengan desain <em>Ticket Stub</em> sinematik, memilih kuota, dan mendapatkan E-Ticket ber-QR Code di link ini:
          </p>
          <div className="ov-tp-url-box">
            <span className="ov-tp-url-text">{fullTicketingUrl}</span>
          </div>
        </div>
        <div className="ov-tp-actions">
          {ticketingPath && (
          <a
            href={ticketingPath}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-primary ov-tp-btn-visit"
          >
            Buka Web Tiket <FiExternalLink size={16} />
          </a>
          )}
          <button
            className="btn-secondary ov-tp-btn-copy"
            onClick={handleCopyLink}
          >
            {copiedLink ? <><FiCheck size={16} /> Link Tersalin!</> : <><FiCopy size={16} /> Salin Link</>}
          </button>
        </div>
      </div>

      {/* Event Limit Usage Widget */}
      <div className="event-limit-widget glass-card">
        <div className="elw-top">
          <div className="elw-info">
            <div className="elw-badge">
              <FiShield size={14} />
              <span>{packageId === 'PACKAGE_1' ? 'Paket Standard' : packageId === 'PACKAGE_2' ? 'Paket Pro' : 'Paket Enterprise'}</span>
            </div>
            <h3>Kapasitas Event Kamu</h3>
            <p>
              {isUnlimited
                ? 'Paket kamu memiliki kuota event tak terbatas (Unlimited Events).'
                : `Kamu telah menggunakan ${activeEvents} dari batas ${maxLimit} event aktif.`}
            </p>
          </div>
          {isAtLimit && (
            <button className="btn-primary elw-upgrade-btn" onClick={() => navigate('/dashboard/billing')}>
              Upgrade Paket <FiArrowRight size={16} />
            </button>
          )}
        </div>

        {!isUnlimited && (
          <div className="elw-progress-box">
            <div className="elw-progress-bar">
              <div
                className={`elw-progress-fill ${isAtLimit ? 'elw-danger' : usagePercent > 70 ? 'elw-warning' : ''}`}
                style={{ width: `${usagePercent}%` }}
              />
            </div>
            <div className="elw-progress-labels">
              <span>{activeEvents} Event Aktif</span>
              <span>Batas: {maxLimit} Event ({usagePercent}%)</span>
            </div>
          </div>
        )}

        {isAtLimit && (
          <div className="elw-alert">
            <FiAlertCircle size={16} />
            <span>Batas event tercapai. Hapus atau arsipkan event yang sudah selesai, atau upgrade paket untuk menambah kuota.</span>
          </div>
        )}
      </div>

      {/* Stat Cards */}
      <div className="ov-stats stagger-children">
        {statCards.map(stat => (
          <div key={stat.label} className="ov-stat-card glass-card">
            <div className="ov-stat-icon" style={{ background: `${stat.color}20`, color: stat.color }}>
              <stat.icon size={20} />
            </div>
            <div className="ov-stat-info">
              <span className="ov-stat-label">{stat.label}</span>
              <span className="ov-stat-value">{stat.value}</span>
              <span className={`ov-stat-change ${stat.up ? 'ov-up' : 'ov-down'}`}>
                {stat.up ? <FiArrowUpRight size={14} /> : <FiArrowDownRight size={14} />}
                {stat.change}
              </span>
            </div>
          </div>
        ))}
      </div>

      {/* Recent Orders */}
      <div className="ov-section">
        <h3 className="ov-section-title">Transaksi Penjualan Terbaru</h3>
        {recentOrders.length === 0 ? (
          <div className="ov-table-wrapper glass-card" style={{ padding: '28px', textAlign: 'center', color: 'var(--text-muted)' }}>
            Belum ada transaksi
          </div>
        ) : (
        <div className="ov-table-wrapper glass-card">
          <table className="ov-table">
            <thead>
              <tr>
                <th>Order ID</th>
                <th>Pembeli</th>
                <th>Event</th>
                <th>Jumlah</th>
                <th>Status</th>
                <th>Waktu</th>
              </tr>
            </thead>
            <tbody>
              {recentOrders.map(order => (
                <tr key={order.order_id}>
                  <td className="ov-order-id">{order.order_id}</td>
                  <td>{order.buyer_name || '-'}</td>
                  <td>{order.event_name || 'Event'}</td>
                  <td className="ov-amount">{formatIDR(order.total_amount)}</td>
                  <td>
                    <span className={`ov-status ov-status-${(order.order_status || 'PENDING').toLowerCase()}`}>
                      {order.order_status || 'PENDING'}
                    </span>
                  </td>
                  <td className="ov-time">
                    {order.created_at ? new Date(order.created_at).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' }) : '-'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        )}
      </div>
    </div>
  );
}
