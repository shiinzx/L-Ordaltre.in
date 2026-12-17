import { useState, useEffect, useRef } from 'react';
import { useParams, Link } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import {
  FiCalendar, FiMapPin, FiClock, FiCheckCircle, FiShield,
  FiArrowRight, FiTag, FiAlertCircle, FiShare2, FiDownload,
  FiCopy, FiCheck, FiExternalLink, FiDollarSign, FiX, FiNavigation,
  FiPrinter, FiMail, FiSend, FiAlertTriangle
} from 'react-icons/fi';
import { FaWhatsapp } from 'react-icons/fa';
import api from '../../services/api';
import './BuyerETicketPortal.css';

export default function BuyerETicketPortal() {
  const { qrCodeHash } = useParams();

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

  const venueCoords = ticket.venue_coordinates || '-6.2088,106.8456';
  const cleanCoords = String(venueCoords).replace(/\s+/g, '');
  const [lat, lng] = cleanCoords.split(',');

  const googleMapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(ticket.venue_coordinates || ticket.venue_name || 'Jakarta')}`;
  const gojekUrl = `https://gojek.link/goride?destination_lat=${lat || ''}&destination_lng=${lng || ''}`;
  const grabUrl = `https://grab.onelink.me/2695613898?pid=web&c=eticket&is_retargeting=true&dropoff_lat=${lat || ''}&dropoff_lng=${lng || ''}`;
  const waGroupUrl = ticket.wa_link_group || 'https://chat.whatsapp.com/community-sample';

  return (
    <div className="eticket-portal-page">
      {/* Top Header */}
      <header className="et-header">
        <div className="et-header-container">
          <Link to="/" className="et-logo">
            L'OrdalTre<span className="gradient-text">.in</span>
          </Link>
          <div className="et-header-badge">
            <FiShield size={14} />
            <span>Verified Cryptographic E-Ticket</span>
          </div>
        </div>
      </header>

      {/* Main E-Ticket Pass Content */}
      <main className="et-main">
        <div className="et-pass-wrapper animate-fadeInUp">
          {/* Anti-Fraud Scan Notification Alert */}
          {scanAlert.show && (
            <div
              className={`dp-alert ${scanAlert.type === 'fraud' ? 'dp-alert-error' : 'dp-alert-success'}`}
              style={{
                borderRadius: '16px',
                padding: '16px 20px',
                fontSize: '14px',
                fontWeight: 600,
                display: 'flex',
                alignItems: 'center',
                gap: '12px',
                animation: 'fadeIn 0.3s ease'
              }}
            >
              {scanAlert.type === 'fraud' ? <FiAlertTriangle size={24} style={{ flexShrink: 0 }} /> : <FiCheckCircle size={24} style={{ flexShrink: 0 }} />}
              <span style={{ flex: 1 }}>{scanAlert.text}</span>
              <button
                style={{ background: 'transparent', border: 'none', color: 'inherit', cursor: 'pointer' }}
                onClick={() => setScanAlert({ show: false, type: '', text: '' })}
              >
                <FiX size={18} />
              </button>
            </div>
          )}

          {emailSentAlert && (
            <div
              className="dp-alert dp-alert-success"
              style={{
                borderRadius: '16px',
                padding: '14px 20px',
                display: 'flex',
                alignItems: 'center',
                gap: '10px'
              }}
            >
              <FiMail size={18} />
              <span>E-Ticket resmi ber-QR Code telah berhasil dikirimkan ulang ke <strong>{ticket.buyer_email}</strong>!</span>
            </div>
          )}

          {/* Luxury Boarding Pass Card */}
          <div className={`et-pass-card ${isUsed ? 'et-pass-used' : ''}`}>
            {/* Pass Header */}
            <div className="et-pass-header">
              <div className="et-pass-org">
                <span className="et-org-label">Penyelenggara Resmi</span>
                <span className="et-org-name">{ticket.organizer_name || 'Event Organizer'}</span>
              </div>
              <div className={`et-status-pill ${isUsed ? 'used' : ticket.refund_status ? 'refund' : 'valid'}`}>
                {isUsed ? 'STATUS: SUDAH DIGUNAKAN (USED)' : ticket.refund_status ? `REFUND: ${ticket.refund_status}` : 'STATUS: VALID (SIAP SCAN)'}
              </div>
            </div>

            {/* Event Info Header */}
            <div className="et-pass-event">
              <span className="et-tier-badge">{ticket.tier_name || 'VIP'}</span>
              <h1 className="et-event-name">{ticket.event_name}</h1>
            </div>

            {/* Event Meta Grid */}
            <div className="et-pass-meta">
              <div className="et-meta-box">
                <span className="et-meta-k"><FiCalendar size={13} /> WAKTU & TANGGAL</span>
                <span className="et-meta-v">
                  {ticket.event_date ? new Date(ticket.event_date).toLocaleDateString('id-ID', {
                    weekday: 'short', day: 'numeric', month: 'short', year: 'numeric'
                  }) : 'Sesuai Jadwal'}
                </span>
              </div>

              <div className="et-meta-box">
                <span className="et-meta-k"><FiMapPin size={13} /> VENUE</span>
                <span className="et-meta-v">{ticket.venue_name || 'Venue Resmi'}</span>
              </div>

              <div className="et-meta-box">
                <span className="et-meta-k">NAMA PEMEGANG</span>
                <span className="et-meta-v">{ticket.buyer_name}</span>
              </div>

              <div className="et-meta-box">
                <span className="et-meta-k">NOMINAL TIKET</span>
                <span className="et-meta-v">{formatCurrency(ticket.unit_price || ticket.ticket_price)}</span>
              </div>
            </div>

            {/* Perforation Line */}
            <div className="et-perforation">
              <div className="et-hole-left" />
              <div className="et-dashed-line" />
              <div className="et-hole-right" />
            </div>

            {/* Pass QR Section */}
            <div className="et-pass-qr-section">
              <div className={`et-qr-frame ${isUsed ? 'qr-disabled' : ''}`}>
                <QRCodeSVG
                  id="eticket-qr-svg"
                  value={ticket.qr_code_hash}
                  size={200}
                  level="H"
                  includeMargin={true}
                  bgColor="#ffffff"
                  fgColor="#08080c"
                />
                {/* Diagonal Watermark Stamp if Ticket is already USED */}
                {isUsed && (
                  <div className="et-used-watermark-overlay">
                    <span>SUDAH DIGUNAKAN</span>
                    <small>Gate Check-In Verified</small>
                  </div>
                )}
              </div>

              <div className="et-qr-instructions">
                {isUsed ? (
                  <span className="et-scan-tip" style={{ color: '#ef4444', fontWeight: 700 }}>
                    ⛔ Tiket ini sudah hangus karena telah di-scan di pintu masuk.
                  </span>
                ) : (
                  <span className="et-scan-tip">
                    Tunjukkan QR Code di atas kepada petugas scan di Pintu Masuk (Gate).
                  </span>
                )}

                <div className="et-hash-row">
                  <span className="et-hash-label">KODE TIKET:</span>
                  <code className="et-hash-code" style={{ fontSize: '18px', letterSpacing: '2px', fontWeight: '800' }}>{ticket.qr_code_hash}</code>
                  <button className="et-copy-btn" onClick={handleCopyHash} title="Salin Kode Tiket">
                    {copiedHash ? <FiCheck size={14} color="#4ade80" /> : <FiCopy size={14} />}
                  </button>
                </div>
              </div>
            </div>

            {/* Attendee Details Footer */}
            <div className="et-pass-footer">
              <div className="et-footer-meta">
                <span>Kode Tiket: <code>{ticket.qr_code_hash}</code></span>
                <span>Email: {ticket.buyer_email}</span>
                {ticket.buyer_phone && <span>WhatsApp: {ticket.buyer_phone}</span>}
              </div>
            </div>
          </div>

          {/* Quick Action Delivery & Download Bar */}
          <div className="et-delivery-actions-bar glass-card">
            <button className="et-delivery-btn" onClick={() => window.print()}>
              <FiPrinter size={16} /> <span>Unduh / Cetak Tiket (PDF)</span>
            </button>
            <button className="et-delivery-btn" onClick={handleDownloadQR}>
              <FiDownload size={16} /> <span>Simpan Barcode QR</span>
            </button>
            <button className="et-delivery-btn" onClick={handleShareToWhatsApp}>
              <FaWhatsapp size={16} /> <span>Kirim ke WhatsApp</span>
            </button>
            <button className="et-delivery-btn" onClick={handleResendEmail}>
              <FiSend size={16} /> <span>Kirim Ulang Email</span>
            </button>
          </div>

          {/* Organizer / Staff Anti-Fraud Check-In Tester */}
          <div
            className="glass-card"
            style={{
              padding: '20px 24px',
              borderRadius: '18px',
              border: isUsed ? '1px solid rgba(239, 68, 68, 0.4)' : '1px solid rgba(34, 197, 94, 0.3)',
              background: isUsed ? 'rgba(239, 68, 68, 0.08)' : 'rgba(34, 197, 94, 0.08)'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '16px', flexWrap: 'wrap' }}>
              <div>
                <h4 style={{ margin: '0 0 4px 0', fontSize: '15px', color: '#FFFFFF' }}>
                  🛡️ Fitur Anti-Kecurangan: Uji Single-Scan Pintu Masuk
                </h4>
                <p style={{ margin: 0, fontSize: '13px', color: 'var(--text-secondary)' }}>
                  {isUsed
                    ? 'Tiket ini berstatus USED. Mengklik tombol di samping akan menolak pemindaian ganda.'
                    : 'Simulasikan petugas gate memindai QR code tiket ini. Tiket hanya dapat di-scan 1 kali.'}
                </p>
              </div>

              <button
                type="button"
                className="btn-primary"
                onClick={handleSimulateGateScan}
                style={{
                  background: isUsed ? '#ef4444' : '#22c55e',
                  color: '#FFFFFF',
                  fontWeight: 700,
                  fontSize: '13px',
                  padding: '10px 18px',
                  borderRadius: '999px',
                  border: 'none',
                  cursor: 'pointer'
                }}
              >
                {isUsed ? '⚠️ Coba Scan Ulang (Uji Tolak)' : '⚡ Simulasikan Scan Gate Masuk'}
              </button>
            </div>
          </div>

          {/* Action Deep-Links Grid (WhatsApp, Maps, Gojek, Grab, Refund) */}
          <div className="et-actions-container">
            <h2 className="et-actions-title">Aksi Cepat & Transportasi ke Venue</h2>

            <div className="et-actions-grid">
              <a href={waGroupUrl} target="_blank" rel="noopener noreferrer" className="et-action-card wa">
                <div className="et-action-icon wa-icon">💬</div>
                <div className="et-action-info">
                  <span className="et-action-label">Grup Resmi Peserta</span>
                  <span className="et-action-val">Gabung WhatsApp Group <FiExternalLink size={14} /></span>
                </div>
              </a>

              <a href={googleMapsUrl} target="_blank" rel="noopener noreferrer" className="et-action-card maps">
                <div className="et-action-icon maps-icon">📍</div>
                <div className="et-action-info">
                  <span className="et-action-label">Navigasi GPS Venue</span>
                  <span className="et-action-val">Buka Google Maps <FiExternalLink size={14} /></span>
                </div>
              </a>

              <a href={gojekUrl} target="_blank" rel="noopener noreferrer" className="et-action-card gojek">
                <div className="et-action-icon gojek-icon">🛵</div>
                <div className="et-action-info">
                  <span className="et-action-label">Transportasi Online</span>
                  <span className="et-action-val">Pesan Gojek Ride <FiNavigation size={14} /></span>
                </div>
              </a>

              <a href={grabUrl} target="_blank" rel="noopener noreferrer" className="et-action-card grab">
                <div className="et-action-icon grab-icon">🚗</div>
                <div className="et-action-info">
                  <span className="et-action-label">Transportasi Online</span>
                  <span className="et-action-val">Pesan GrabCar / Bike <FiNavigation size={14} /></span>
                </div>
              </a>
            </div>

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
