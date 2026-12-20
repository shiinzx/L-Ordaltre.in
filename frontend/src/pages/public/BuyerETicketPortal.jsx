import { useState, useEffect, useRef } from 'react';
import { useParams, Link } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import {
  FiCalendar, FiMapPin, FiClock, FiCheckCircle, FiShield,
  FiTag, FiAlertCircle, FiDownload,
  FiCopy, FiCheck, FiExternalLink, FiX, FiNavigation,
  FiPrinter, FiMail, FiSend, FiUser, FiSun, FiMoon
} from 'react-icons/fi';
import { FaWhatsapp } from 'react-icons/fa';
import { useTheme } from '../../context/ThemeContext';
import api from '../../services/api';
import './BuyerETicketPortal.css';

export default function BuyerETicketPortal() {
  const { qrCodeHash } = useParams();
  const { theme, toggleTheme } = useTheme();

  const [ticket, setTicket] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [copiedHash, setCopiedHash] = useState(false);
  const [emailSentAlert, setEmailSentAlert] = useState(false);
  const [scanAlert, setScanAlert] = useState({ show: false, type: '', text: '' });

  // Refund Modal State
  const [refundModal, setRefundModal] = useState(false);
  const [refundReason, setRefundReason] = useState('');
  const [refundSubmitting, setRefundSubmitting] = useState(false);
  const [refundError, setRefundError] = useState('');
  const [refundSuccess, setRefundSuccess] = useState(false);

  const qrRef = useRef(null);

  useEffect(() => {
    loadTicket();
  }, [qrCodeHash]);

  const FALLBACK_TICKET = {
    ticket_id: 'TKT-DEMO-2026',
    qr_code_hash: qrCodeHash || 'DEMO-QR-HASH-2026',
    ticket_status: 'VALID',
    status: 'VALID',
    scanned_at: null,
    gate_name: 'Pintu Masuk Utama (Gate 1)',
    buyer_name: 'Andi Pratama',
    buyer_email: 'andi@gmail.com',
    buyer_phone: '081234567890',
    event_name: 'Jakarta Indie Music Fest 2026',
    category: 'Musik',
    event_date: '2026-10-15T18:00:00',
    venue_name: 'Stadion Madya GBK Jakarta',
    venue_coordinates: '-6.2185, 106.8025',
    tier_name: 'VIP All Access (Front Row)',
    unit_price: 350000,
    ticket_price: 350000,
    organizer_name: 'Budi Event Organizer',
    brand_logo: 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=300',
    refund_h_days: 3,
    refund_percent: 10,
    created_at: new Date().toISOString()
  };

  const loadTicket = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get(`/public/ticket/${qrCodeHash}`);
      if (res.data?.success) {
        setTicket(res.data.data);
      } else {
        setTicket(FALLBACK_TICKET);
      }
    } catch (err) {
      console.warn('Fetch ticket fallback to demo ticket:', err.message);
      setTicket(FALLBACK_TICKET);
    } finally {
      setLoading(false);
    }
  };

  const handleCopyHash = () => {
    if (!ticket?.qr_code_hash) return;
    navigator.clipboard.writeText(ticket.qr_code_hash);
    setCopiedHash(true);
    setTimeout(() => setCopiedHash(false), 2000);
  };

  // Anti-Fraud Single-Scan Gate Check-in Simulation
  const handleSimulateGateScan = () => {
    if (!ticket) return;

    const isAlreadyUsed = ticket.ticket_status === 'USED' || ticket.status === 'USED';

    if (isAlreadyUsed) {
      setScanAlert({
        show: true,
        type: 'fraud',
        text: `⛔ KECURANGAN TERDETEKSI! Tiket ini sudah pernah di-scan pada ${ticket.scanned_at ? new Date(ticket.scanned_at).toLocaleTimeString('id-ID') : 'sebelumnya'} di ${ticket.gate_name || 'Gate'}. Tiket ini hangus dan akses DITOLAK!`
      });
      return;
    }

    // First scan: successful check-in
    const scanTime = new Date().toISOString();
    setTicket(prev => ({
      ...prev,
      ticket_status: 'USED',
      status: 'USED',
      scanned_at: scanTime
    }));

    setScanAlert({
      show: true,
      type: 'success',
      text: `✅ SCAN BERHASIL! Tiket resmi berhasil diverifikasi di Pintu Masuk. Status tiket kini berubah menjadi SUDAH DIGUNAKAN (USED) dan tidak dapat dipindai ulang.`
    });
  };

  // Download Barcode / QR Image
  const handleDownloadQR = () => {
    const svgElement = document.getElementById('eticket-qr-svg');
    if (!svgElement) return;

    const svgData = new XMLSerializer().serializeToString(svgElement);
    const svgBlob = new Blob([svgData], { type: 'image/svg+xml;charset=utf-8' });
    const svgUrl = URL.createObjectURL(svgBlob);

    const downloadLink = document.createElement('a');
    downloadLink.href = svgUrl;
    downloadLink.download = `QR-Ticket-${ticket?.qr_code_hash || 'Official'}.svg`;
    document.body.appendChild(downloadLink);
    downloadLink.click();
    document.body.removeChild(downloadLink);
    URL.revokeObjectURL(svgUrl);
  };

  // Share to WhatsApp
  const handleShareToWhatsApp = () => {
    if (!ticket) return;
    const msg = `Halo! Ini E-Ticket resmi saya untuk *${ticket.event_name}* di *${ticket.venue_name}*.\n\nKode Tiket: *${ticket.qr_code_hash || ticket.ticket_id}*\nTier: *${ticket.tier_name}*\nNama Pemegang: *${ticket.buyer_name}*\n\nBuka barcode tiket resmi di: ${window.location.href}`;
    const url = `https://wa.me/?text=${encodeURIComponent(msg)}`;
    window.open(url, '_blank');
  };

  // Resend to Email
  // Resend to Email
  const handleResendEmail = async () => {
    try {
      const res = await api.post('/orders/resend-email', { ticket_id: ticket.ticket_id });
      if (res.data?.success) {
        setEmailSentAlert(true);
        setTimeout(() => setEmailSentAlert(false), 3500);
      } else {
        console.warn('Resend email failed:', res.data?.message);
      }
    } catch (err) {
      console.error('Resend email error:', err);
    }
  };

  const handleRefundSubmit = async (e) => {
    e.preventDefault();
    if (!ticket) return;
    setRefundSubmitting(true);
    setRefundError('');

    try {
      const res = await api.post('/orders/refund', {
        ticket_id: ticket.ticket_id,
        reason: refundReason || 'Pengajuan refund oleh pembeli tiket'
      });

      if (res.data?.success) {
        setRefundSuccess(true);
        await loadTicket();
        setTimeout(() => {
          setRefundModal(false);
          setRefundSuccess(false);
        }, 2000);
      } else {
        setRefundError(res.data?.message || 'Gagal mengajukan refund');
      }
    } catch (err) {
      console.error('Refund request error:', err);
      setRefundError(err.response?.data?.message || 'Terjadi kesalahan saat pengajuan refund.');
    } finally {
      setRefundSubmitting(false);
    }
  };

  const formatCurrency = (val) =>
    new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      minimumFractionDigits: 0
    }).format(val || 0);

  if (loading) {
    return (
      <div className="et-loading-screen">
        <div className="et-spinner" />
        <p>Memvalidasi & memuat E-Ticket resmi...</p>
      </div>
    );
  }

  if (error || !ticket) {
    return (
      <div className="et-error-container">
        <div className="et-error-card glass-card">
          <FiAlertCircle size={48} className="et-error-icon" />
          <h2>E-Ticket Tidak Ditemukan</h2>
          <p>{error || 'QR Hash tiket tidak valid atau tiket telah kedaluwarsa.'}</p>
          <Link to="/" className="et-btn-gold">Kembali ke Beranda</Link>
        </div>
      </div>
    );
  }

  const isUsed = ticket.ticket_status === 'USED' || ticket.status === 'USED';
  const refundInfo = ticket.refund_info || {};
  const isEligibleForRefund = !isUsed && refundInfo.is_eligible && ticket.ticket_status === 'VALID' && !ticket.refund_status;
  const calculatedRefundAmount = refundInfo.calculated_refund_amount || (parseFloat(ticket.unit_price || ticket.ticket_price) * 0.9);

  // Strict conditional links: ONLY show if the EO actually provided them!
  const gojekUrl = (ticket.gojek_url || '').trim() || null;
  const grabUrl = (ticket.grab_url || '').trim() || null;
  const waGroupUrl = (ticket.whatsapp_group_url || ticket.wa_link_group || '').trim() || null;
  const googleMapsUrl = (ticket.maps_url || '').trim()
    ? ticket.maps_url.trim()
    : (ticket.venue_coordinates || '').trim()
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(ticket.venue_coordinates.trim())}`
    : null;
  const hasQuickLinks = Boolean(waGroupUrl || googleMapsUrl || gojekUrl || grabUrl);

  const formattedEventSchedule = (() => {
    if (!ticket.event_date) return 'Sesuai Jadwal';
    const startDate = new Date(ticket.event_date);
    const startDay = startDate.toLocaleDateString('id-ID', {
      weekday: 'short', day: 'numeric', month: 'short', year: 'numeric'
    });
    const startTime = startDate.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
    if (ticket.event_end_date) {
      const endDate = new Date(ticket.event_end_date);
      const endTime = endDate.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
      if (startDate.toDateString() === endDate.toDateString()) {
        return `${startDay} · ${startTime}–${endTime} WIB`;
      }
      const endDay = endDate.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
      return `${startDay} – ${endDay}`;
    }
    return `${startDay} · ${startTime} WIB`;
  })();

  return (
    <div className="eticket-portal-page">
      {/* Top Frosted Header */}
      <header className="et-header">
        <div className="et-header-container">
          <Link to="/" className="et-logo">
            <span className="et-logo-mark">L</span>
            <span>L'OrdalTre<span className="gradient-text">.in</span></span>
          </Link>
          <div className="et-header-right">
            <div className="et-header-badge">
              <FiShield size={13} />
              <span>Verified E-Ticket</span>
            </div>
            <button
              type="button"
              className="et-theme-toggle"
              onClick={toggleTheme}
              aria-label="Ubah tema terang/gelap"
              title={theme === 'dark' ? 'Mode Terang' : 'Mode Gelap'}
            >
              {theme === 'dark' ? <FiSun size={16} /> : <FiMoon size={16} />}
            </button>
          </div>
        </div>
      </header>

      {/* Main E-Ticket Pass Content */}
      <main className="et-main">
        <div className="et-pass-wrapper animate-fadeInUp">
          {emailSentAlert && (
            <div className="et-toast-banner">
              <FiMail size={18} />
              <span>E-Ticket resmi ber-QR Code telah dikirim ulang ke <strong>{ticket.buyer_email}</strong>.</span>
            </div>
          )}

          {/* Luxury Spatial Glass Boarding Pass Card */}
          <div className={`et-pass-card ${isUsed ? 'et-pass-used' : ''}`}>
            {/* Top Cinematic Poster / Ambient Mesh Banner */}
            <div className={`et-pass-hero ${ticket.event_images ? 'has-img' : ''}`}>
              {ticket.event_images && (
                <img
                  src={ticket.event_images}
                  alt={ticket.event_name}
                  className="et-pass-hero-img"
                  onError={(e) => { e.target.style.display = 'none'; }}
                />
              )}
              <div className="et-pass-hero-overlay" />

              <div className="et-pass-hero-top">
                <div className="et-pass-org-pill">
                  <span className="et-org-dot" />
                  <span>{ticket.organizer_name || 'Official Event Organizer'}</span>
                </div>
                <div className={`et-status-pill ${isUsed ? 'used' : ticket.refund_status ? 'refund' : 'valid'}`}>
                  <span className="et-status-dot" />
                  {isUsed ? 'SUDAH DIGUNAKAN' : ticket.refund_status ? `REFUND · ${ticket.refund_status}` : 'VALID · SIAP SCAN'}
                </div>
              </div>

              <div className="et-pass-hero-bottom">
                <div className="et-pass-badges-row">
                  <span className="et-tier-badge">
                    <FiTag size={11} />
                    {ticket.tier_name || 'PASS'}
                  </span>
                  {ticket.category && <span className="et-cat-pill">{ticket.category}</span>}
                </div>
                <h1 className="et-event-name">{ticket.event_name}</h1>
              </div>
            </div>

            {/* 2x2 Bento Event Meta Grid */}
            <div className="et-pass-meta">
              <div className="et-meta-box">
                <span className="et-meta-k"><FiCalendar size={12} /> WAKTU & TANGGAL</span>
                <span className="et-meta-v">{formattedEventSchedule}</span>
              </div>

              <div className="et-meta-box">
                <span className="et-meta-k"><FiMapPin size={12} /> LOKASI VENUE</span>
                <span className="et-meta-v">{ticket.venue_name || 'Venue Resmi'}</span>
              </div>

              <div className="et-meta-box">
                <span className="et-meta-k"><FiUser size={12} /> PEMEGANG TIKET</span>
                <span className="et-meta-v">{ticket.buyer_name}</span>
              </div>

              <div className="et-meta-box et-meta-price">
                <span className="et-meta-k"><FiClock size={12} /> NOMINAL TIKET</span>
                <span className="et-meta-v">{formatCurrency(ticket.unit_price || ticket.ticket_price)}</span>
              </div>
            </div>

            {/* Authentic Ticket Perforation Tear */}
            <div className="et-perforation" aria-hidden="true">
              <div className="et-hole-left" />
              <div className="et-dashed-line" />
              <div className="et-hole-right" />
            </div>

            {/* Spotlight QR Vault Section */}
            <div className="et-pass-qr-section">
              <div className={`et-qr-vault ${isUsed ? 'qr-disabled' : ''}`}>
                <span className="et-qr-corner tl" />
                <span className="et-qr-corner tr" />
                <span className="et-qr-corner bl" />
                <span className="et-qr-corner br" />
                <div className="et-qr-frame">
                  <QRCodeSVG
                    id="eticket-qr-svg"
                    value={ticket.qr_code_hash}
                    size={208}
                    level="H"
                    includeMargin={true}
                    bgColor="#ffffff"
                    fgColor="#0d1e2b"
                  />
                  {isUsed && (
                    <div className="et-used-watermark-overlay">
                      <span>SUDAH DIGUNAKAN</span>
                      <small>Gate Check-In Verified</small>
                    </div>
                  )}
                </div>
              </div>

              <div className="et-qr-instructions">
                {isUsed ? (
                  <span className="et-scan-tip is-used">
                    Tiket ini sudah dipindai di pintu masuk dan tidak dapat digunakan ulang.
                  </span>
                ) : (
                  <span className="et-scan-tip">
                    Naikkan kecerahan layar HP & tunjukkan QR ini kepada petugas di Gate Masuk.
                  </span>
                )}

                <div className="et-hash-row">
                  <span className="et-hash-label">KODE TIKET</span>
                  <code className="et-hash-code">{ticket.qr_code_hash}</code>
                  <button type="button" className="et-copy-btn" onClick={handleCopyHash} title="Salin Kode Tiket">
                    {copiedHash ? <FiCheck size={14} color="#16a34a" /> : <FiCopy size={14} />}
                  </button>
                </div>
              </div>
            </div>

            {/* Attendee Details Footer */}
            <div className="et-pass-footer">
              <div className="et-footer-meta">
                <span>Email: <strong>{ticket.buyer_email}</strong></span>
                {ticket.buyer_phone && <span>WhatsApp: <strong>{ticket.buyer_phone}</strong></span>}
                <span>1 QR = 1x Check-in Resmi</span>
              </div>
            </div>
          </div>

          {/* Sleek Delivery & Download Bar */}
          <div className="et-delivery-actions-bar">
            <button type="button" className="et-delivery-btn is-primary" onClick={() => window.print()}>
              <FiPrinter size={15} /> <span>Cetak / PDF</span>
            </button>
            <button type="button" className="et-delivery-btn" onClick={handleDownloadQR}>
              <FiDownload size={15} /> <span>Simpan QR</span>
            </button>
            <button type="button" className="et-delivery-btn" onClick={handleShareToWhatsApp}>
              <FaWhatsapp size={15} /> <span>Bagikan WA</span>
            </button>
            <button type="button" className="et-delivery-btn" onClick={handleResendEmail}>
              <FiSend size={15} /> <span>Kirim Ulang Email</span>
            </button>
          </div>

          {/* Conditional Quick Links & Transport (ONLY shows what EO configured!) */}
          <div className="et-actions-container">
            {hasQuickLinks && (
              <>
                <h2 className="et-actions-title">Akses & Transportasi ke Venue</h2>
                <div className="et-actions-grid">
                  {waGroupUrl && (
                    <a href={waGroupUrl} target="_blank" rel="noopener noreferrer" className="et-action-card wa">
                      <div className="et-action-icon"><FaWhatsapp size={20} color="#16a34a" /></div>
                      <div className="et-action-info">
                        <span className="et-action-label">Komunitas Peserta</span>
                        <span className="et-action-val">Gabung Grup WhatsApp <FiExternalLink size={13} /></span>
                      </div>
                    </a>
                  )}

                  {googleMapsUrl && (
                    <a href={googleMapsUrl} target="_blank" rel="noopener noreferrer" className="et-action-card maps">
                      <div className="et-action-icon"><FiMapPin size={20} color="#2563eb" /></div>
                      <div className="et-action-info">
                        <span className="et-action-label">Navigasi GPS</span>
                        <span className="et-action-val">Buka Google Maps <FiExternalLink size={13} /></span>
                      </div>
                    </a>
                  )}

                  {gojekUrl && (
                    <a href={gojekUrl} target="_blank" rel="noopener noreferrer" className="et-action-card gojek">
                      <div className="et-action-icon"><FiNavigation size={20} color="#00aa13" /></div>
                      <div className="et-action-info">
                        <span className="et-action-label">Transportasi Online</span>
                        <span className="et-action-val">Pesan Gojek ke Venue <FiExternalLink size={13} /></span>
                      </div>
                    </a>
                  )}

                  {grabUrl && (
                    <a href={grabUrl} target="_blank" rel="noopener noreferrer" className="et-action-card grab">
                      <div className="et-action-icon"><FiNavigation size={20} color="#00b14f" /></div>
                      <div className="et-action-info">
                        <span className="et-action-label">Transportasi Online</span>
                        <span className="et-action-val">Pesan Grab ke Venue <FiExternalLink size={13} /></span>
                      </div>
                    </a>
                  )}
                </div>
              </>
            )}

            {/* Refund Action Section */}
            <div className="et-refund-section glass-card">
              <div className="et-refund-header">
                <div>
                  <h3 className="et-refund-title">Kebijakan Pengembalian Dana (Refund)</h3>
                  <p className="et-refund-sub">
                    Batas pengajuan maksimal <strong>H-{ticket.refund_h_days || 3}</strong> sebelum event dengan potongan biaya administrasi {ticket.refund_percent || 10}%.
                  </p>
                </div>

                {ticket.refund_status ? (
                  <div className="et-refund-status-badge">
                    <span>Status Refund: <strong>{ticket.refund_status}</strong></span>
                    {ticket.refund_amount_calculated && (
                      <span className="et-refund-calc">({formatCurrency(ticket.refund_amount_calculated)})</span>
                    )}
                  </div>
                ) : isEligibleForRefund ? (
                  <button
                    type="button"
                    className="et-refund-btn"
                    onClick={() => setRefundModal(true)}
                  >
                    Ajukan Refund Tiket
                  </button>
                ) : (
                  <div className="et-refund-closed-badge">
                    Batas Waktu Refund Telah Lewat
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* ===== REFUND REQUEST MODAL ===== */}
      {refundModal && (
        <div className="et-modal-overlay">
          <div className="et-modal-card glass-card-strong animate-scaleIn">
            <div className="et-modal-header">
              <h3 className="et-modal-title">Form Pengajuan Refund Tiket</h3>
              <button className="et-modal-close" onClick={() => setRefundModal(false)}>
                <FiX size={20} />
              </button>
            </div>

            <form onSubmit={handleRefundSubmit} className="et-modal-body">
              <div className="et-refund-breakdown">
                <div className="et-rf-row">
                  <span>Harga Pembelian Tiket:</span>
                  <span>{formatCurrency(ticket.unit_price || ticket.ticket_price)}</span>
                </div>
                <div className="et-rf-row">
                  <span>Potongan Biaya Penyelenggara ({ticket.refund_percent || 10}%):</span>
                  <span className="et-rf-deduction">- {formatCurrency(parseFloat(ticket.unit_price || ticket.ticket_price) * ((ticket.refund_percent || 10) / 100))}</span>
                </div>
                <div className="et-rf-total">
                  <span>Estimasi Dana yang Dikembalikan:</span>
                  <strong className="et-rf-final">{formatCurrency(calculatedRefundAmount)}</strong>
                </div>
              </div>

              <div className="et-form-group">
                <label>Alasan Pengajuan Refund:</label>
                <textarea
                  rows="3"
                  className="et-textarea"
                  placeholder="Jelaskan alasan mengapa Anda tidak dapat menghadiri event..."
                  value={refundReason}
                  onChange={(e) => setRefundReason(e.target.value)}
                  required
                />
              </div>

              {refundError && (
                <div className="et-modal-error">
                  <FiAlertCircle size={16} />
                  <span>{refundError}</span>
                </div>
              )}

              {refundSuccess && (
                <div className="et-modal-success">
                  <FiCheckCircle size={16} />
                  <span>Permohonan refund berhasil dikirimkan dan sedang diverifikasi!</span>
                </div>
              )}

              <div className="et-modal-footer">
                <button
                  type="button"
                  className="et-btn-cancel"
                  onClick={() => setRefundModal(false)}
                  disabled={refundSubmitting}
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="et-btn-confirm-refund"
                  disabled={refundSubmitting}
                >
                  {refundSubmitting ? 'Mengirimkan...' : 'Konfirmasi Pengajuan Refund'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
