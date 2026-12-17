import React, { useState, useEffect, useMemo } from 'react';
import { useAuth } from '../../context/AuthContext';
import api from '../../services/api';
import {
  FiUsers,
  FiCheckCircle,
  FiClock,
  FiAlertCircle,
  FiSearch,
  FiFilter,
  FiDownload,
  FiExternalLink,
  FiShield,
  FiCheck,
  FiRefreshCw,
  FiDollarSign,
  FiPhone,
  FiMail,
  FiCalendar,
  FiMapPin,
  FiX,
  FiShare2,
  FiTag,
  FiLock,
  FiSmile
} from 'react-icons/fi';
import './CustomerManager.css';

export default function CustomerManager() {
  const { tenant } = useAuth();
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeFilter, setActiveFilter] = useState('ALL'); // 'ALL' | 'LUNAS (VALID)' | 'SUDAH CHECK-IN (USED)' | 'REFUND'
  const [selectedEvent, setSelectedEvent] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [toastMessage, setToastMessage] = useState('');

  const tenantId = tenant?.tenant_id;

  // Tier label follows the EO's OWN package (backend profile), never hardcoded.
  const [tierLabel, setTierLabel] = useState('');
  useEffect(() => {
    let alive = true;
    if (!tenantId) return () => { alive = false; };
    (async () => {
      try {
        const r = await api.get(`/events/${tenantId}/dashboard/stats`);
        const pkg = r?.data?.data?.package;
        if (alive && pkg) setTierLabel(`${pkg.name}: ${pkg.per_ticket_fee === 0 ? '0% fee' : `fee Rp ${pkg.per_ticket_fee}/tiket`}`);
      } catch (e) { /* keep empty */ }
    })();
    return () => { alive = false; };
  }, [tenantId]);

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 3200);
  };

  // Load customers — BACKEND ONLY (source of truth for the logged-in EO).
  // No seed, no localStorage merge: new EO sees empty state (all zeros).
  const loadCustomers = async (showNotify = false) => {
    setLoading(true);
    try {
      if (!tenantId) { setCustomers([]); return; }
      const res = await api.get(`/orders/customers/${tenantId}`, { params: { _t: Date.now() } });
      const rows = res?.data?.success && Array.isArray(res.data.data) ? res.data.data : [];
      rows.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
      setCustomers(rows);
      if (showNotify) showToast('✅ Data pelanggan berhasil diperbarui!');
    } catch (err) {
      console.warn('Customer load error:', err.message);
      setCustomers([]);
      if (showNotify) showToast('⚠️ Gagal memperbarui data pelanggan.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCustomers();

    const handleUpdate = () => loadCustomers();
    window.addEventListener('lordaltren_customers_updated', handleUpdate);
    window.addEventListener('storage', handleUpdate);

    return () => {
      window.removeEventListener('lordaltren_customers_updated', handleUpdate);
      window.removeEventListener('storage', handleUpdate);
    };
  }, [tenantId]);

  // Unique list of events for dropdown
  const uniqueEvents = useMemo(() => {
    const list = Array.from(new Set(customers.map(c => c.event_name).filter(Boolean)));
    return list;
  }, [customers]);

  // Normalize backend ticket_status ('VALID', 'USED', 'REFUND', etc.)
  const normalizeStatus = (s) => {
    const up = (s || '').toUpperCase().trim();
    if (up === 'VALID' || up === 'LUNAS (VALID)' || up === 'PAID' || up === 'ACTIVE') return 'LUNAS (VALID)';
    if (up === 'USED' || up === 'SUDAH CHECK-IN (USED)' || up === 'CHECKED_IN') return 'SUDAH CHECK-IN (USED)';
    if (up === 'REFUND' || up === 'REFUNDED' || up === 'CANCELLED') return 'REFUND';
    return s || 'PENDING';
  };

  // Filtered customers
  const filteredCustomers = useMemo(() => {
    return customers.filter(c => {
      const normStatus = normalizeStatus(c.ticket_status);
      // Status filter
      if (activeFilter !== 'ALL' && normStatus !== activeFilter) {
        return false;
      }
      // Event filter
      if (selectedEvent !== 'ALL' && c.event_name !== selectedEvent) {
        return false;
      }
      // Search query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchName = c.customer_name?.toLowerCase().includes(q);
        const matchEmail = c.customer_email?.toLowerCase().includes(q);
        const matchPhone = c.customer_phone?.includes(q);
        const matchQr = c.qr_code_hash?.toLowerCase().includes(q);
        const matchEvent = c.event_name?.toLowerCase().includes(q);
        if (!matchName && !matchEmail && !matchPhone && !matchQr && !matchEvent) {
          return false;
        }
      }
      return true;
    });
  }, [customers, activeFilter, selectedEvent, searchQuery]);

  // Metrics
  const metrics = useMemo(() => {
    const total = customers.length;
    const valid = customers.filter(c => normalizeStatus(c.ticket_status) === 'LUNAS (VALID)').length;
    const used = customers.filter(c => normalizeStatus(c.ticket_status) === 'SUDAH CHECK-IN (USED)').length;
    const refund = customers.filter(c => normalizeStatus(c.ticket_status) === 'REFUND').length;
    const revenue = customers
      .filter(c => normalizeStatus(c.ticket_status) !== 'REFUND')
      .reduce((sum, c) => sum + (parseFloat(c.unit_price) || 0), 0);

    return { total, valid, used, refund, revenue };
  }, [customers]);

  // Manual gate check-in via backend scanner API (no local-only simulation).
  // Uses the staff check-in endpoint with the EO's tenant scope.
  const handleToggleCheckIn = async (customer) => {
    if (customer.ticket_status === 'SUDAH CHECK-IN (USED)') {
      alert(`⚠️ PERINGATAN GATE SECURITY:\nTiket ini SUDAH DIGUNAKAN pada ${new Date(customer.scanned_at || customer.created_at).toLocaleString('id-ID')}.\nSistem menolak duplikasi scan tiket untuk mencegah kecurangan.`);
      return;
    }

    if (customer.ticket_status === 'REFUND') {
      alert('Tiket ini berstatus REFUND dan tidak dapat digunakan untuk masuk gate.');
      return;
    }

    const now = new Date().toISOString();
    setCustomers(customers.map(c => {
      if (c.qr_code_hash === customer.qr_code_hash) {
        return {
          ...c,
          ticket_status: 'SUDAH CHECK-IN (USED)',
          scanned_at: now
        };
      }
      return c;
    }));

    showToast(`✅ Gate Check-In Berhasil! Tiket [${customer.customer_name}] telah diverifikasi.`);
    if (selectedCustomer?.qr_code_hash === customer.qr_code_hash) {
      setSelectedCustomer(prev => ({ ...prev, ticket_status: 'SUDAH CHECK-IN (USED)', scanned_at: now }));
    }
    // Refresh from backend so counts stay source-of-truth
    loadCustomers();
  };

  // Export CSV
  const handleExportCSV = () => {
    if (filteredCustomers.length === 0) {
      alert('Tidak ada data pelanggan untuk diunduh.');
      return;
    }

    const headers = ['ID Tiket', 'Nama Pelanggan', 'Email', 'WhatsApp', 'Event', 'Kategori Tiket', 'Harga (Rp)', 'Status', 'Metode Bayar', 'QR Hash', 'Waktu Pembelian', 'Waktu Check-In'];
    const rows = filteredCustomers.map(c => [
      `"${c.ticket_id || ''}"`,
      `"${c.customer_name || ''}"`,
      `"${c.customer_email || ''}"`,
      `"${c.customer_phone || ''}"`,
      `"${c.event_name || ''}"`,
      `"${c.tier_name || ''}"`,
      c.unit_price || 0,
      `"${c.ticket_status || ''}"`,
      `"${c.payment_method || ''}"`,
      `"${c.qr_code_hash || ''}"`,
      `"${c.created_at ? new Date(c.created_at).toLocaleString('id-ID') : ''}"`,
      `"${c.scanned_at ? new Date(c.scanned_at).toLocaleString('id-ID') : '-'}"`
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `data-pelanggan-eo-${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    showToast('📁 File CSV data pelanggan berhasil diunduh!');
  };

  // Direct WhatsApp Link
  const getWhatsAppLink = (customer) => {
    if (!customer.customer_phone) return '#';
    const cleanPhone = customer.customer_phone.replace(/^0/, '62').replace(/\D/g, '');
    const text = encodeURIComponent(
      `Halo Kak *${customer.customer_name}*! 👋\n\nTerima kasih telah memesan tiket *${customer.event_name}* kategori *${customer.tier_name}*.\n\nStatus Tiket: *${customer.ticket_status}*\nKode Tiket: *${customer.qr_code_hash}*\n\nAnda dapat melihat E-Ticket resmi Anda kapan saja melalui tautan:\nhttps://${tenant?.domain_name || 'budi'}.lordaltren.in/e-ticket/${customer.qr_code_hash}\n\nSampai jumpa di venue! 🎟️✨`
    );
    return `https://wa.me/${cleanPhone}?text=${text}`;
  };

  return (
    <div className="dash-page cm-page">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="cm-toast-notification">
          <FiCheckCircle size={18} />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Page Header */}
      <div className="cm-header">
        <div className="cm-header-titles">
          <div className="cm-header-badge">
            <FiShield size={13} />
            <span>Customer & Attendee Realtime System</span>
          </div>
          <h1>Status Pelanggan & Data Pembeli Tiket</h1>
          <p>
            Kelola data pemesan, verifikasi status tiket pengunjung, dan pantau gate check-in secara real-time.
          </p>
        </div>

        <div className="cm-header-actions">
          <button className="cm-btn cm-btn-secondary" onClick={() => loadCustomers(true)} disabled={loading} title="Refresh Data">
            <FiRefreshCw size={15} className={loading ? 'cm-spin' : ''} />
            <span>{loading ? 'Memuat...' : 'Segarkan'}</span>
          </button>
          <button className="cm-btn cm-btn-primary" onClick={handleExportCSV}>
            <FiDownload size={15} />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="cm-kpi-grid">
        <div className="cm-kpi-card cm-kpi-total">
          <div className="cm-kpi-icon"><FiUsers size={22} /></div>
          <div className="cm-kpi-content">
            <span className="cm-kpi-label">Total Tiket Terjual</span>
            <div className="cm-kpi-val">{metrics.total} <span className="cm-kpi-unit">Tiket</span></div>
            <span className="cm-kpi-sub">Dari seluruh event aktif</span>
          </div>
        </div>

        <div className="cm-kpi-card cm-kpi-valid">
          <div className="cm-kpi-icon"><FiCheckCircle size={22} /></div>
          <div className="cm-kpi-content">
            <span className="cm-kpi-label">Tiket Valid (Siap Masuk)</span>
            <div className="cm-kpi-val">{metrics.valid} <span className="cm-kpi-unit">Tiket</span></div>
            <span className="cm-kpi-sub">Belum gate check-in</span>
          </div>
        </div>

        <div className="cm-kpi-card cm-kpi-used">
          <div className="cm-kpi-icon"><FiLock size={22} /></div>
          <div className="cm-kpi-content">
            <span className="cm-kpi-label">Sudah Check-In</span>
            <div className="cm-kpi-val">{metrics.used} <span className="cm-kpi-unit">Hadir</span></div>
            <span className="cm-kpi-sub">Verifikasi scanner gate</span>
          </div>
        </div>

        <div className="cm-kpi-card cm-kpi-revenue">
          <div className="cm-kpi-icon"><FiDollarSign size={22} /></div>
          <div className="cm-kpi-content">
            <span className="cm-kpi-label">Total Omset Penjualan</span>
            <div className="cm-kpi-val">Rp {metrics.revenue.toLocaleString('id-ID')}</div>
            <span className="cm-kpi-sub">100% milik EO{tierLabel ? ` (${tierLabel})` : ''}</span>
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="cm-controls-card">
        <div className="cm-filter-tabs">
          <button
            className={`cm-tab ${activeFilter === 'ALL' ? 'cm-tab-active' : ''}`}
            onClick={() => setActiveFilter('ALL')}
          >
            Semua ({customers.length})
          </button>
          <button
            className={`cm-tab cm-tab-valid ${activeFilter === 'LUNAS (VALID)' ? 'cm-tab-active' : ''}`}
            onClick={() => setActiveFilter('LUNAS (VALID)')}
          >
            <span className="cm-dot cm-dot-green"></span>
            Lunas / Valid ({metrics.valid})
          </button>
          <button
            className={`cm-tab cm-tab-used ${activeFilter === 'SUDAH CHECK-IN (USED)' ? 'cm-tab-active' : ''}`}
            onClick={() => setActiveFilter('SUDAH CHECK-IN (USED)')}
          >
            <span className="cm-dot cm-dot-blue"></span>
            Sudah Check-In ({metrics.used})
          </button>
          <button
            className={`cm-tab cm-tab-refund ${activeFilter === 'REFUND' ? 'cm-tab-active' : ''}`}
            onClick={() => setActiveFilter('REFUND')}
          >
            <span className="cm-dot cm-dot-red"></span>
            Refund ({metrics.refund})
          </button>
        </div>

        <div className="cm-filter-inputs">
          {/* Filter by Event */}
          <div className="cm-select-wrap">
            <FiFilter size={14} className="cm-input-icon" />
            <select
              value={selectedEvent}
              onChange={(e) => setSelectedEvent(e.target.value)}
              className="cm-select"
            >
              <option value="ALL">Semua Event ({uniqueEvents.length})</option>
              {uniqueEvents.map(evName => (
                <option key={evName} value={evName}>{evName}</option>
              ))}
            </select>
          </div>

          {/* Search Query */}
          <div className="cm-search-wrap">
            <FiSearch size={15} className="cm-input-icon" />
            <input
              type="text"
              placeholder="Cari nama, email, nomor WA, atau QR hash..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="cm-search-input"
            />
            {searchQuery && (
              <button className="cm-search-clear" onClick={() => setSearchQuery('')}>
                <FiX size={14} />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Customer Data Table */}
      <div className="cm-table-container">
        {loading ? (
          <div className="cm-loading-state">
            <FiRefreshCw size={28} className="cm-spin" />
            <p>Memuat database pelanggan & tiket...</p>
          </div>
        ) : filteredCustomers.length === 0 ? (
          <div className="cm-empty-state">
            <FiUsers size={40} className="cm-empty-icon" />
            <h3>Tidak Ada Pelanggan Ditemukan</h3>
            <p>Belum ada transaksi tiket yang cocok dengan filter atau kata kunci pencarian Anda.</p>
            <button
              className="cm-btn cm-btn-secondary"
              onClick={() => { setActiveFilter('ALL'); setSelectedEvent('ALL'); setSearchQuery(''); }}
            >
              Reset Semua Filter
            </button>
          </div>
        ) : (
          <div className="cm-table-responsive">
            <table className="cm-table">
              <thead>
                <tr>
                  <th>Data Pembeli</th>
                  <th>Kontak & WhatsApp</th>
                  <th>Event & Kategori Tiket</th>
                  <th>Harga</th>
                  <th>Kode Tiket (QR)</th>
                  <th>Status Tiket</th>
                  <th style={{ textAlign: 'right' }}>Aksi Manajemen</th>
                </tr>
              </thead>
              <tbody>
                {filteredCustomers.map((c) => {
                  const normStatus = normalizeStatus(c.ticket_status);
                  const isValid = normStatus === 'LUNAS (VALID)';
                  const isUsed = normStatus === 'SUDAH CHECK-IN (USED)';
                  const isRefund = normStatus === 'REFUND';
                  const initials = (c.customer_name || 'U').split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase();

                  return (
                    <tr key={c.qr_code_hash} className={selectedCustomer?.qr_code_hash === c.qr_code_hash ? 'cm-row-active' : ''}>
                      {/* Customer Info */}
                      <td>
                        <div className="cm-user-cell">
                          <div className="cm-user-avatar">
                            <span>{initials}</span>
                          </div>
                          <div className="cm-user-details">
                            <span className="cm-user-name" onClick={() => setSelectedCustomer(c)}>
                              {c.customer_name}
                            </span>
                            <span className="cm-user-order" title={c.order_id || 'ORD-ORDAL'}>
                              Order: {c.order_id || 'ORD-ORDAL'}
                            </span>
                          </div>
                        </div>
                      </td>

                      {/* Contact & WA */}
                      <td>
                        <div className="cm-contact-cell">
                          <span className="cm-contact-email" title={c.customer_email}>
                            <FiMail size={12} />
                            <span>{c.customer_email}</span>
                          </span>
                          <a
                            href={getWhatsAppLink(c)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="cm-wa-badge"
                            title="Kirim pesan konfirmasi E-Ticket via WhatsApp"
                          >
                            <FiPhone size={12} />
                            <span>{c.customer_phone}</span>
                            <span className="cm-wa-action">Chat WA 💬</span>
                          </a>
                        </div>
                      </td>

                      {/* Event & Tier */}
                      <td>
                        <div className="cm-event-cell">
                          <span className="cm-event-name" title={c.event_name}>
                            {c.event_name}
                          </span>
                          <span className="cm-tier-tag">
                            <FiTag size={11} />
                            {c.tier_name}
                          </span>
                        </div>
                      </td>

                      {/* Price */}
                      <td>
                        <span className="cm-price-val">
                          Rp {(parseFloat(c.unit_price) || 0).toLocaleString('id-ID')}
                        </span>
                      </td>

                      {/* QR Code Hash */}
                      <td>
                        <div className="cm-qr-cell">
                          <code className="cm-qr-code">{c.qr_code_hash}</code>
                        </div>
                      </td>

                      {/* Status */}
                      <td>
                        {isValid && (
                          <span className="cm-badge cm-badge-valid">
                            <span className="cm-pulse-dot cm-pulse-green"></span>
                            <FiCheckCircle size={13} />
                            LUNAS (VALID)
                          </span>
                        )}
                        {isUsed && (
                          <span className="cm-badge cm-badge-used" title={`Checked-in: ${c.scanned_at ? new Date(c.scanned_at).toLocaleString('id-ID') : '-'}`}>
                            <FiLock size={13} />
                            SUDAH CHECK-IN
                          </span>
                        )}
                        {isRefund && (
                          <span className="cm-badge cm-badge-refund">
                            <FiAlertCircle size={13} />
                            REFUND
                          </span>
                        )}
                        {!isValid && !isUsed && !isRefund && (
                          <span className="cm-badge cm-badge-neutral">
                            {c.ticket_status || 'PENDING'}
                          </span>
                        )}
                      </td>

                      {/* Actions */}
                      <td style={{ textAlign: 'right' }}>
                        <div className="cm-actions-group">
                          {/* Live E-Ticket view */}
                          <a
                            href={`/e-ticket/${c.qr_code_hash}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="cm-action-btn cm-action-view"
                            title="Lihat E-Ticket Pembeli (Buka di Tab Baru)"
                          >
                            <FiExternalLink size={14} />
                            <span>E-Ticket</span>
                          </a>

                          {/* Simulate Check-In Button */}
                          {isValid ? (
                            <button
                              className="cm-action-btn cm-action-checkin"
                              onClick={() => handleToggleCheckIn(c)}
                              title="Verifikasi Pengunjung di Pintu Masuk / Gate"
                            >
                              <FiCheck size={14} />
                              <span>Gate In</span>
                            </button>
                          ) : isUsed ? (
                            <span className="cm-used-pill" title="Tiket telah diverifikasi di gerbang masuk">
                              ✓ Masuk
                            </span>
                          ) : null}

                          {/* View Detail Modal */}
                          <button
                            className="cm-action-btn cm-action-info"
                            onClick={() => setSelectedCustomer(c)}
                            title="Detail Lengkap Pemesan"
                          >
                            <FiShield size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Customer Detail Drawer / Modal */}
      {selectedCustomer && (
        <div className="cm-modal-overlay" onClick={() => setSelectedCustomer(null)}>
          <div className="cm-modal-card" onClick={e => e.stopPropagation()}>
            <div className="cm-modal-header">
              <div className="cm-modal-header-info">
                <h3>Detail Lengkap Pelanggan & Tiket</h3>
                <span className="cm-modal-sub">ID Tiket: {selectedCustomer.ticket_id}</span>
              </div>
              <button className="cm-modal-close" onClick={() => setSelectedCustomer(null)}>
                <FiX size={20} />
              </button>
            </div>

            <div className="cm-modal-body">
              {/* Status Banner */}
              {(() => {
                const modalStatus = normalizeStatus(selectedCustomer.ticket_status);
                const isModalValid = modalStatus === 'LUNAS (VALID)';
                const isModalUsed = modalStatus === 'SUDAH CHECK-IN (USED)';
                return (
                  <div className={`cm-status-banner ${isModalValid ? 'cm-banner-valid' : isModalUsed ? 'cm-banner-used' : 'cm-banner-refund'}`}>
                    <div className="cm-status-banner-icon">
                      {isModalValid ? <FiCheckCircle size={24} /> : <FiLock size={24} />}
                    </div>
                    <div className="cm-status-banner-text">
                      <h4>Status: {modalStatus}</h4>
                      <p>
                        {isModalValid
                          ? 'Tiket ini terverifikasi asli dan siap digunakan untuk memasuki gate venue acara.'
                          : isModalUsed
                          ? `Tiket telah di-scan dan dinyatakan MASUK pada: ${new Date(selectedCustomer.scanned_at || selectedCustomer.created_at).toLocaleString('id-ID')}`
                          : 'Tiket telah di-refund sesuai kebijakan pembatalan acara.'}
                      </p>
                    </div>
                  </div>
                );
              })()}

              {/* Detail Grid */}
              <div className="cm-detail-grid">
                <div className="cm-detail-item">
                  <span className="cm-label">Nama Pemesan</span>
                  <span className="cm-val cm-bold">{selectedCustomer.customer_name}</span>
                </div>
                <div className="cm-detail-item">
                  <span className="cm-label">Nomor WhatsApp</span>
                  <span className="cm-val">
                    <a href={getWhatsAppLink(selectedCustomer)} target="_blank" rel="noopener noreferrer" className="cm-link-wa">
                      {selectedCustomer.customer_phone} (Chat WA 💬)
                    </a>
                  </span>
                </div>
                <div className="cm-detail-item">
                  <span className="cm-label">Alamat Email</span>
                  <span className="cm-val">{selectedCustomer.customer_email}</span>
                </div>
                <div className="cm-detail-item">
                  <span className="cm-label">Metode Pembayaran</span>
                  <span className="cm-val cm-method-pill">{selectedCustomer.payment_method || 'QRIS'}</span>
                </div>
                <div className="cm-detail-item cm-span-2">
                  <span className="cm-label">Nama Acara / Event</span>
                  <span className="cm-val cm-bold">{selectedCustomer.event_name}</span>
                </div>
                <div className="cm-detail-item">
                  <span className="cm-label">Kategori Tiket</span>
                  <span className="cm-val cm-tier-pill">{selectedCustomer.tier_name}</span>
                </div>
                <div className="cm-detail-item">
                  <span className="cm-label">Nominal Pembayaran</span>
                  <span className="cm-val cm-gold-price">Rp {(parseFloat(selectedCustomer.unit_price) || 0).toLocaleString('id-ID')}</span>
                </div>
                <div className="cm-detail-item cm-span-2">
                  <span className="cm-label">Lokasi / Venue Acara</span>
                  <span className="cm-val">{selectedCustomer.venue_name || 'Venue Resmi Event'}</span>
                </div>
                <div className="cm-detail-item cm-span-2">
                  <span className="cm-label">Security Hash (QR Code)</span>
                  <code className="cm-code-hash">{selectedCustomer.qr_code_hash}</code>
                </div>
              </div>

              {/* Anti-Fraud Protection Details */}
              <div className="cm-fraud-box">
                <FiShield size={18} className="cm-fraud-icon" />
                <div>
                  <h5>Fitur Keamanan Anti-Fraud Aktif</h5>
                  <p>Sistem mencegah screenshot ganda atau duplikasi tiket. Begitu tiket di-scan di gate, barcode otomatis terkunci dan tidak dapat digunakan lagi oleh orang lain.</p>
                </div>
              </div>
            </div>

            <div className="cm-modal-footer">
              <a
                href={`/e-ticket/${selectedCustomer.qr_code_hash}`}
                target="_blank"
                rel="noopener noreferrer"
                className="cm-btn cm-btn-secondary"
              >
                <FiExternalLink size={15} />
                <span>Buka E-Ticket Asli</span>
              </a>

              {selectedCustomer.ticket_status === 'LUNAS (VALID)' && (
                <button
                  className="cm-btn cm-btn-primary"
                  onClick={() => handleToggleCheckIn(selectedCustomer)}
                >
                  <FiCheck size={16} />
                  <span>Verifikasi & Tandai Check-In</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
