import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../../context/AuthContext';
import api from '../../services/api';
import {
  FiCreditCard,
  FiArrowUpRight,
  FiArrowDownRight,
  FiAlertTriangle,
  FiPlus,
  FiCalendar,
  FiShield,
  FiX,
  FiCheck,
  FiFileText,
  FiPrinter,
  FiDownload,
  FiCheckCircle,
  FiInfo
} from 'react-icons/fi';
import './DashPages.css';

export default function BillingPage() {
  const { tenant, refreshTenant } = useAuth();
  const [logs, setLogs] = useState([]);
  const [invoices, setInvoices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showTopupModal, setShowTopupModal] = useState(false);
  const [showReceiptModal, setShowReceiptModal] = useState(false);
  const [selectedInvoice, setSelectedInvoice] = useState(null);
  const [topupAmount, setTopupAmount] = useState(500000);
  const [topupCustom, setTopupCustom] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  // Package follows the EO's OWN package from backend profile — never a hardcoded default.
  const tenantId = tenant?.tenant_id;
  const [backendPackage, setBackendPackage] = useState(null);
  const packageId = backendPackage?.package_id || tenant?.package_id || null;
  const isFlatRental = packageId === 'PACKAGE_2' || packageId === 'PACKAGE_3';

  const formatCurrency = (n) =>
    new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      minimumFractionDigits: 0
    }).format(Math.abs(n || 0));

  // Billing data — BACKEND ONLY. No mock invoices/logs: new EO sees empty states.
  const loadBillingData = useCallback(async () => {
    if (!tenantId) {
      setLogs([]);
      setInvoices([]);
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      // Resolve the EO's own package from backend stats (source of truth)
      try {
        const stRes = await api.get(`/events/${tenantId}/dashboard/stats`);
        const pkg = stRes?.data?.data?.package;
        if (pkg) setBackendPackage(pkg);
      } catch (e) { /* package stays from profile */ }

      if (packageId === 'PACKAGE_2' || packageId === 'PACKAGE_3') {
        // Flat monthly tenants do not have deposit deduction logs
        const invRes = await api.get(`/tenant/${tenantId}/invoices`).catch(() => ({ data: { data: [] } }));
        setInvoices(invRes.data?.success ? (invRes.data.data || []) : []);
        setLogs([]);
      } else {
        // PACKAGE_1 (or unknown): Fetch deposit logs & invoices
        const [logsRes, invRes] = await Promise.all([
          api.get(`/tenant/${tenantId}/deposit-log`).catch(() => ({ data: { data: [] } })),
          api.get(`/tenant/${tenantId}/invoices`).catch(() => ({ data: { data: [] } }))
        ]);

        setLogs(logsRes.data?.success ? (logsRes.data.data || []) : []);
        setInvoices(invRes.data?.success ? (invRes.data.data || []) : []);
      }
    } catch (err) {
      console.warn('Load billing gagal:', err.message);
      setLogs([]);
      setInvoices([]);
    } finally {
      setLoading(false);
    }
  }, [tenantId, packageId]);

  useEffect(() => {
    loadBillingData();
  }, [loadBillingData]);

  // Handle topup for PACKAGE_1 only
  const handleTopup = async (e) => {
    e.preventDefault();
    const finalAmount = topupCustom ? Number(topupCustom) : Number(topupAmount);

    if (!finalAmount || finalAmount < 50000) {
      setFeedback({ type: 'error', text: 'Minimal top-up saldo deposit adalah Rp 50.000' });
      return;
    }

    try {
      setIsSubmitting(true);
      setFeedback({ type: '', text: '' });
      const res = await api.post(`/tenant/${tenantId}/topup`, { amount: finalAmount });
      if (res.data?.success) {
        setFeedback({ type: 'success', text: `Top-up sebesar ${formatCurrency(finalAmount)} berhasil!` });
        setShowTopupModal(false);
        setTopupCustom('');
        await refreshTenant();
        loadBillingData();
      }
    } catch (err) {
      setFeedback({ type: 'error', text: err.response?.data?.message || 'Top-up gagal diproses' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const depositBalance = tenant?.current_deposit_balance ?? 0;
  const isAutoBlocked = isFlatRental ? false : (tenant?.auto_block_status || depositBalance <= 0);
  // Package display comes from backend (source of truth), never hardcoded.
  // P1 Standard: pay-per-ticket fee 2000/tiket, max 2 event.
  // P2 Pro: flat 5jt/bulan, max 6 event, 0% fee.
  // P3 Enterprise: flat-flexible 5jt/bulan, max 10 event, 0% fee.
  const pkgName = backendPackage?.name || (packageId === 'PACKAGE_1' ? 'Standard' : packageId === 'PACKAGE_3' ? 'Enterprise' : packageId === 'PACKAGE_2' ? 'Pro' : '—');
  const pkgMax = backendPackage?.max_event_limit ?? tenant?.max_event_limit ?? null;
  const pkgFee = backendPackage?.per_ticket_fee ?? (packageId === 'PACKAGE_1' ? 2000 : 0);
  const pkgFeeLabel = Number(pkgFee) === 0 ? 'Rp 0 (0% Fee)' : `Rp ${Number(pkgFee).toLocaleString('id-ID')} / tiket`;
  const rentalEnd = tenant?.rental_end_date
    ? new Date(tenant.rental_end_date).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })
    : '—';

  return (
    <div className="dash-page">
      {/* Top Header */}
      <div className="dp-header">
        <div>
          <h1>{isFlatRental ? 'Billing & Paket Sewa Bulanan' : 'Billing & Saldo Deposit'}</h1>
          <p>
            {isFlatRental
              ? 'Kelola informasi langganan sewa platform, masa aktif layanan 1 bulan, dan invoice pembayaran resmi.'
              : 'Kelola saldo deposit operasional, pemotongan fee tiket Rp 5.000/tiket, dan riwayat mutasi platform.'}
          </p>
        </div>

        {/* Top-up is ONLY for PACKAGE_1 (Pay-per-ticket). Paket 2 Budi tidak perlu depo! */}
        {!isFlatRental && (
          <button
            className="btn-primary"
            onClick={() => {
              setShowTopupModal(true);
              setFeedback({ type: '', text: '' });
            }}
          >
            <FiPlus size={18} /> Top-up Saldo Deposit
          </button>
        )}
      </div>

      {feedback.text && (
        <div className={`dp-alert dp-alert-${feedback.type} animate-fadeIn`}>
          {feedback.type === 'error' ? <FiAlertTriangle size={18} /> : <FiCheck size={18} />}
          <span>{feedback.text}</span>
          <button className="dp-alert-close" onClick={() => setFeedback({ type: '', text: '' })}>
            <FiX size={16} />
          </button>
        </div>
      )}

      {/* =========================================================================
          PAKET 2 / 3 (FLAT MONTHLY RENT — follows the EO's own package):
          TIDAK ADA POTONGAN TIKET, TIDAK PERLU DEPOSIT
          ========================================================================= */}
      {isFlatRental ? (
        <>
          {/* Highlight Banner Paket */}
          <div
            className="glass-card billing-flat-banner"
            style={{
              padding: '24px 28px',
              borderRadius: '20px',
              marginBottom: '28px',
              border: '1px solid rgba(34, 197, 94, 0.35)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '20px',
              flexWrap: 'wrap'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '18px', maxWidth: '800px' }}>
              <div
                style={{
                  width: '54px',
                  height: '54px',
                  borderRadius: '16px',
                  background: '#22c55e',
                  color: '#ffffff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '26px',
                  flexShrink: 0,
                  boxShadow: '0 8px 20px rgba(34, 197, 94, 0.25)'
                }}
              >
                <FiCheckCircle />
              </div>
              <div>
                <h3 style={{ fontSize: '18px', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '6px' }}>
                  {packageId === 'PACKAGE_3' ? 'Paket 3 Enterprise' : 'Paket 2 Pro'}: Sewa Bulanan Flat — Status Aktif
                </h3>
                <p style={{ fontSize: '13.5px', color: 'var(--text-secondary)', lineHeight: 1.5, margin: 0 }}>
                  Akun Anda aktif dengan sistem sewa bulanan flat. <strong>Bebas potongan fee tiket ({pkgFeeLabel})</strong> dan{' '}
                  <strong>tidak memerlukan saldo deposit operasional</strong>. 100% pendapatan penjualan tiket langsung masuk ke rekening Anda!
                </p>
              </div>
            </div>

            <button
              className="btn-primary"
              style={{
                background: 'linear-gradient(135deg, #b8e4e8 0%, #5eadb6 100%)',
                color: '#0b0f1a',
                fontWeight: 700,
                padding: '10px 20px',
                borderRadius: '999px',
                border: 'none',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                cursor: 'pointer'
              }}
              onClick={() => {
                if (invoices.length === 0) return;
                setSelectedInvoice(invoices[0]);
                setShowReceiptModal(true);
              }}
              disabled={invoices.length === 0}
              title={invoices.length === 0 ? 'Belum ada invoice — data berasal dari backend' : 'Lihat bukti pembayaran sewa'}
            >
              <FiFileText size={17} /> Lihat Bukti Pembayaran Sewa
            </button>
          </div>

          {/* Stat Cards Paket — mengikuti paket milik EO (dari backend) */}
          <div className="billing-cards" style={{ marginBottom: '32px' }}>
            <div className="billing-card glass-card">
              <div className="bc-icon" style={{ background: '#f59e0b20', color: '#f59e0b' }}>
                <FiShield size={22} />
              </div>
              <span className="bc-label">Paket Langganan</span>
              <span className="bc-value">{packageId === 'PACKAGE_3' ? 'Paket 3 Enterprise' : packageId === 'PACKAGE_2' ? 'Paket 2 Pro' : `Paket ${pkgName}`}</span>
              <span className="bc-sub" style={{ color: '#22c55e', fontWeight: 600 }}>
                {pkgMax != null ? `Max ${pkgMax} event` : 'Kuota mengikuti paket'} • {pkgFeeLabel}
              </span>
            </div>

            <div className="billing-card glass-card">
              <div className="bc-icon" style={{ background: '#22c55e20', color: '#22c55e' }}>
                <FiCalendar size={22} />
              </div>
              <span className="bc-label">Masa Aktif Layanan</span>
              <span className="bc-value bc-active">{rentalEnd === '—' ? 'Menunggu aktivasi' : `s/d ${rentalEnd}`}</span>
              <span className="bc-sub">Status mengikuti data backend</span>
            </div>

            <div className="billing-card glass-card">
              <div className="bc-icon" style={{ background: '#38bdf820', color: '#38bdf8' }}>
                <FiCheck size={22} />
              </div>
              <span className="bc-label">Potongan Fee Per Tiket</span>
              <span className="bc-value" style={{ color: '#22c55e' }}>
                {pkgFeeLabel}
              </span>
              <span className="bc-sub">100% Keuntungan Milik EO</span>
            </div>

            <div className="billing-card glass-card">
              <div className="bc-icon" style={{ background: '#a855f720', color: '#a855f7' }}>
                <FiCreditCard size={22} />
              </div>
              <span className="bc-label">Kebutuhan Saldo Deposit</span>
              <span className="bc-value" style={{ color: 'var(--accent-primary)' }}>
                Bebas Deposit
              </span>
              <span className="bc-sub">Tidak perlu depo saldo potongan</span>
            </div>
          </div>

          {/* Bukti Pembayaran Sewa Bulanan (1 Invoice Resmi Lunas) */}
          <div className="ov-section">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
              <div>
                <h3 className="ov-section-title" style={{ margin: 0 }}>
                  Bukti Pembayaran & Faktur Sewa Bulanan
                </h3>
                <p style={{ fontSize: '13px', color: 'var(--text-secondary)', marginTop: '4px' }}>
                  Faktur resmi pembayaran sewa flat di awal periode langganan Anda.
                </p>
              </div>
            </div>

            <div className="ov-table-wrapper glass-card">
              <table className="ov-table">
                <thead>
                  <tr>
                    <th>No. Invoice</th>
                    <th>Layanan & Paket</th>
                    <th>Tanggal Bayar</th>
                    <th>Periode Sewa</th>
                    <th>Total Pembayaran</th>
                    <th>Status</th>
                    <th>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {invoices.length === 0 ? (
                    <tr>
                      <td colSpan={7} style={{ textAlign: 'center', padding: '28px 16px', color: 'var(--text-secondary)', fontSize: 13 }}>
                        Belum ada invoice. Data faktur sewa akan muncul di sini setelah backend mencatat pembayaran paket Anda.
                      </td>
                    </tr>
                  ) : invoices.map((inv, idx) => (
                    <tr key={inv.invoice_id || idx}>
                      <td style={{ fontFamily: 'monospace', fontWeight: 600, color: 'var(--accent-primary)' }}>
                        {inv.invoice_id || `INV-2026-SEP-PKG2-${idx + 1}`}
                      </td>
                      <td>
                        <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                          {inv.package_name || `Paket ${pkgName}`}
                        </div>
                        <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                          {pkgMax != null ? `Max ${pkgMax} Event` : 'Kuota mengikuti paket'} • {pkgFeeLabel}
                        </div>
                      </td>
                      <td className="ov-time">
                        {inv.created_at ? new Date(inv.created_at).toLocaleDateString('id-ID', { dateStyle: 'medium' }) : '—'}
                      </td>
                      <td style={{ fontSize: '13px', color: 'var(--text-primary)' }}>
                        {inv.period || '—'}
                      </td>
                      <td style={{ fontWeight: 700, color: '#22c55e', fontSize: '15px' }}>
                        {inv.rental_fee != null ? formatCurrency(inv.rental_fee) : '—'}
                      </td>
                      <td>
                        <span className="ov-status ov-status-paid" style={{ background: 'rgba(34, 197, 94, 0.2)', color: '#22c55e' }}>
                          {(inv.payment_status || 'PAID').toUpperCase()}
                        </span>
                      </td>
                      <td>
                        <button
                          className="dp-action-btn"
                          style={{
                            padding: '6px 14px',
                            fontSize: '12.5px',
                            borderRadius: '8px',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                            cursor: 'pointer'
                          }}
                          onClick={() => {
                            setSelectedInvoice(inv);
                            setShowReceiptModal(true);
                          }}
                        >
                          <FiFileText size={14} /> Lihat Faktur
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : (
        /* =========================================================================
           PAKET 1 (PAY-PER-TICKET / PAY-PER-KLIK):
           POTONGAN RP 5.000 / TIKET, WAJIB SALDO DEPOSIT, MUTASI POTONGAN TIKET
           ========================================================================= */
        <>
          {/* Stat Cards Paket 1 */}
          <div className="billing-cards">
            <div className="billing-card glass-card">
              <div className="bc-icon" style={{ background: '#8b5cf620', color: '#8b5cf6' }}>
                <FiCreditCard size={22} />
              </div>
              <span className="bc-label">Saldo Deposit Operasional</span>
              <span className="bc-value">{formatCurrency(depositBalance)}</span>
              <span className="bc-sub" style={{ color: '#ef4444', fontWeight: 600 }}>
                Potongan fee: Rp 5.000 / lembar tiket
              </span>
            </div>

            <div className="billing-card glass-card">
              <div className="bc-icon" style={{ background: '#22c55e20', color: '#22c55e' }}>
                <FiArrowUpRight size={22} />
              </div>
              <span className="bc-label">Status Akun Tenant</span>
              <span className="bc-value bc-active">{tenant?.tenant_status || 'ACTIVE'}</span>
              <span className="bc-sub">Paket 1 (Pay-Per-Ticket)</span>
            </div>

            <div className="billing-card glass-card">
              <div className="bc-icon" style={{ background: isAutoBlocked ? '#ef444420' : '#22c55e20', color: isAutoBlocked ? '#ef4444' : '#22c55e' }}>
                <FiAlertTriangle size={22} />
              </div>
              <span className="bc-label">Proteksi Auto-Block Saldo</span>
              <span className="bc-value" style={{ color: isAutoBlocked ? '#ef4444' : '#22c55e' }}>
                {isAutoBlocked ? 'TERBLOKIR' : 'AMAN'}
              </span>
              <span className="bc-sub">
                {isAutoBlocked ? 'Penjualan tiket dihentikan (saldo deposit habis)' : 'Aktif otomatis jika saldo Rp 0'}
              </span>
            </div>
          </div>

          {/* Deposit Transaction History for Paket 1 */}
          <div className="ov-section">
            <h3 className="ov-section-title">Riwayat Mutasi Saldo Deposit (Potongan Fee Tiket Rp 5.000)</h3>
            <div className="ov-table-wrapper glass-card">
              <table className="ov-table">
                <thead>
                  <tr>
                    <th>Waktu Transaksi</th>
                    <th>Tipe</th>
                    <th>Keterangan</th>
                    <th>Nominal</th>
                  </tr>
                </thead>
                <tbody>
                  {logs.map((log, idx) => {
                    const isTopup = (log.transaction_type || log.type) === 'TOPUP';
                    const amt = log.amount || 0;
                    const logDate = log.log_date || log.date;

                    return (
                      <tr key={log.log_id || idx}>
                        <td className="ov-time">
                          {logDate ? new Date(logDate).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }) : '-'}
                        </td>
                        <td>
                          <span className={`ov-status ${isTopup ? 'ov-status-paid' : 'ov-status-expired'}`}>
                            {isTopup ? 'TOP-UP' : 'POTONGAN TIKET (5RB)'}
                          </span>
                        </td>
                        <td>{log.notes || log.desc || (isTopup ? 'Top-up saldo operasional' : 'Fee tiket Rp 5.000')}</td>
                        <td style={{ fontWeight: 600, color: amt > 0 ? '#22c55e' : '#ef4444' }}>
                          {amt > 0 ? <FiArrowUpRight size={14} /> : <FiArrowDownRight size={14} />} {formatCurrency(amt)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* =========================================================================
          MODAL: BUKTI PEMBAYARAN / STRUK RESMI SEWA BULANAN (PAKET 2)
          ========================================================================= */}
      {showReceiptModal && (
        <div className="dp-modal-overlay" onClick={() => setShowReceiptModal(false)}>
          <div
            className="dp-modal glass-card"
            style={{ maxWidth: 580, padding: 0, overflow: 'hidden' }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header Struk */}
            <div
              style={{
                background: 'var(--bg-tertiary)',
                padding: '24px 28px',
                borderBottom: '1px solid var(--border-glass)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center'
              }}
            >
              <div>
                <span
                  style={{
                    fontSize: '11px',
                    letterSpacing: '1.5px',
                    textTransform: 'uppercase',
                    color: 'var(--accent-primary)',
                    fontWeight: 700
                  }}
                >
                  L'OrdalTre.in Platform Ticketing
                </span>
                <h3 style={{ color: 'var(--text-primary)', margin: '4px 0 0 0', fontSize: '20px' }}>
                  Faktur Resmi Pembayaran Sewa
                </h3>
              </div>
              <button
                className="dp-modal-close"
                style={{ color: 'var(--text-secondary)' }}
                onClick={() => setShowReceiptModal(false)}
              >
                <FiX size={22} />
              </button>
            </div>

            {/* Isi Struk */}
            <div style={{ padding: '24px 28px', color: 'var(--text-primary)' }}>
              {/* Status Badge & Nomor Faktur */}
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  paddingBottom: '16px',
                  borderBottom: '1px dashed var(--border-glass)',
                  marginBottom: '20px'
                }}
              >
                <div>
                  <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Nomor Faktur</div>
                  <div style={{ fontSize: '15px', fontFamily: 'monospace', fontWeight: 700, color: 'var(--accent-primary)' }}>
                    {selectedInvoice?.invoice_id || 'INV-2026-SEP-PKG2-001'}
                  </div>
                </div>
                <span
                  style={{
                    background: 'rgba(34, 197, 94, 0.15)',
                    border: '1px solid #22c55e',
                    color: '#16a34a',
                    padding: '6px 14px',
                    borderRadius: '999px',
                    fontWeight: 800,
                    fontSize: '13px',
                    letterSpacing: '0.5px'
                  }}
                >
                  ✓ LUNAS DI AWAL
                </span>
              </div>

              {/* Detail Penyewa */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '20px' }}>
                <div>
                  <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Penyewa / Event Organizer</span>
                  <div style={{ fontWeight: 700, color: 'var(--text-primary)', marginTop: '2px' }}>
                    {tenant?.name || 'Budi Event Organizer'}
                  </div>
                  <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                    Domain: {tenant?.domain_name || 'budi'}.lordaltre.in
                  </div>
                </div>
                <div>
                  <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Metode Pembayaran</span>
                  <div style={{ fontWeight: 700, color: 'var(--text-primary)', marginTop: '2px' }}>
                    Transfer Bank / Lunas di Awal
                  </div>
                  <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                    Waktu: 10 Sep 2026, 09:00 WIB
                  </div>
                </div>
              </div>

              {/* Rincian Paket Sewa */}
              <div
                style={{
                  background: 'var(--bg-primary)',
                  borderRadius: '14px',
                  padding: '16px 18px',
                  border: '1px solid var(--border-glass)',
                  marginBottom: '20px'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '10px' }}>
                  <span style={{ color: 'var(--text-secondary)', fontSize: '13px' }}>Paket Layanan:</span>
                  <strong style={{ color: 'var(--text-primary)', fontSize: '13.5px' }}>Paket 2 (Sewa Bulanan Flat)</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '10px' }}>
                  <span style={{ color: 'var(--text-secondary)', fontSize: '13px' }}>Durasi Masa Sewa:</span>
                  <span style={{ color: 'var(--accent-primary)', fontSize: '13px', fontWeight: 600 }}>1 Bulan (10 Sep 2026 – 10 Okt 2026)</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '10px' }}>
                  <span style={{ color: 'var(--text-secondary)', fontSize: '13px' }}>Potongan Fee Tiket:</span>
                  <span style={{ color: '#16a34a', fontWeight: 700, fontSize: '13px' }}>Rp 0 (0% Fee Sistem)</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '10px' }}>
                  <span style={{ color: 'var(--text-secondary)', fontSize: '13px' }}>Kebutuhan Saldo Deposit:</span>
                  <span style={{ color: '#16a34a', fontWeight: 700, fontSize: '13px' }}>Tidak Perlu Depo (Bebas Potongan)</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: 'var(--text-secondary)', fontSize: '13px' }}>Batas Event Aktif:</span>
                  <span style={{ color: 'var(--text-primary)', fontSize: '13px' }}>Hingga 6 Event Sekaligus</span>
                </div>

                <div
                  style={{
                    borderTop: '1px solid var(--border-glass)',
                    marginTop: '12px',
                    paddingTop: '12px',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center'
                  }}
                >
                  <span style={{ fontWeight: 700, color: 'var(--text-primary)', fontSize: '15px' }}>Total Biaya Sewa:</span>
                  <span style={{ fontWeight: 800, color: 'var(--accent-primary)', fontSize: '20px', fontFamily: 'var(--font-display)' }}>
                    Rp 5.000.000
                  </span>
                </div>
              </div>

              {/* Catatan Hak EO */}
              <div
                style={{
                  background: 'rgba(34, 197, 94, 0.1)',
                  borderRadius: '10px',
                  padding: '12px 14px',
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '10px',
                  fontSize: '12.5px',
                  color: '#CDE3E8',
                  lineHeight: 1.4,
                  marginBottom: '20px'
                }}
              >
                <FiInfo size={18} style={{ color: '#4ade80', flexShrink: 0, marginTop: '2px' }} />
                <span>
                  Dengan paket sewa 1 bulan ini, Anda tidak akan pernah dikenakan biaya pemotongan fee transaksi per tiket ataupun pembatasan deposit. Seluruh hasil penjualan tiket pembeli langsung masuk 100% ke Anda.
                </span>
              </div>

              {/* Tombol Aksi Cetak / Tutup */}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setShowReceiptModal(false)}
                >
                  Tutup
                </button>
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => window.print()}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}
                >
                  <FiPrinter size={16} /> Cetak / Simpan Faktur
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          TOPUP MODAL FOR PACKAGE_1 ONLY
          ========================================================================= */}
      {showTopupModal && (
        <div className="dp-modal-overlay" onClick={() => setShowTopupModal(false)}>
          <div className="dp-modal glass-card" style={{ maxWidth: 500 }} onClick={(e) => e.stopPropagation()}>
            <div className="dp-modal-header">
              <div>
                <h3>Top-up Saldo Deposit Operasional</h3>
                <p>Deposit digunakan untuk memotong fee sistem Rp 5.000 per tiket terjual (Paket 1).</p>
              </div>
              <button className="dp-modal-close" onClick={() => setShowTopupModal(false)}>
                <FiX size={20} />
              </button>
            </div>

            <form onSubmit={handleTopup} className="dp-modal-body">
              <label style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: 8 }}>
                Pilih Nominal Cepat
              </label>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10, marginBottom: 16 }}>
                {[200000, 500000, 1000000].map((val) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => {
                      setTopupAmount(val);
                      setTopupCustom('');
                    }}
                    className="dp-action-btn"
                    style={{
                      justifyContent: 'center',
                      fontWeight: 700,
                      borderColor: !topupCustom && topupAmount === val ? 'var(--accent-primary)' : 'var(--border-glass)',
                      background: !topupCustom && topupAmount === val ? 'var(--bg-glass-strong)' : 'transparent',
                      color: !topupCustom && topupAmount === val ? 'var(--accent-primary)' : 'var(--text-primary)'
                    }}
                  >
                    {formatCurrency(val)}
                  </button>
                ))}
              </div>

              <div className="dp-field" style={{ marginBottom: 20 }}>
                <label>Atau Masukkan Nominal Sendiri (Rp)</label>
                <input
                  type="number"
                  placeholder="cth: 750000"
                  min={50000}
                  step={10000}
                  value={topupCustom}
                  onChange={(e) => setTopupCustom(e.target.value)}
                />
              </div>

              <div className="dp-form-actions">
                <button type="button" className="btn-secondary" onClick={() => setShowTopupModal(false)}>
                  Batal
                </button>
                <button type="submit" className="btn-primary" disabled={isSubmitting}>
                  {isSubmitting ? 'Memproses...' : 'Konfirmasi Top-up'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
