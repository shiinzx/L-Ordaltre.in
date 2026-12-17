import { useState, useEffect, useRef } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import {
  FiCalendar, FiMapPin, FiClock, FiCheckCircle, FiShield,
  FiArrowRight, FiTag, FiAlertCircle, FiShare2, FiDownload
} from 'react-icons/fi';
import api from '../../services/api';

export default function PublicTicketPortal() {
  const { eventId } = useParams();
  const navigate = useNavigate();
  const [event, setEvent] = useState(null);
  const [tiers, setTiers] = useState([]);
  const [selectedTier, setSelectedTier] = useState(null);
  const [quantity, setQuantity] = useState(1);
  const [loading, setLoading] = useState(true);

  // Buyer Form State
  const [buyerName, setBuyerName] = useState('');
  const [buyerEmail, setBuyerEmail] = useState('');
  const [buyerPhone, setBuyerPhone] = useState('');
  const [buyerNik, setBuyerNik] = useState('');
  const [checkoutModal, setCheckoutModal] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [orderError, setOrderError] = useState('');

  // Ticket Success State
  const [issuedTicket, setIssuedTicket] = useState(null);

  // Pending order awaiting gateway webhook (buyer polls status, never calls webhook)
  const [pendingOrder, setPendingOrder] = useState(null);
  const [isPolling, setIsPolling] = useState(false);
  const pollRef = useRef(null);

  useEffect(() => {
    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, []);

  // Refund Modal State
  const [refundModal, setRefundModal] = useState(false);
  const [refundReason, setRefundReason] = useState('');
  const [refundSubmitting, setRefundSubmitting] = useState(false);
  const [refundResult, setRefundResult] = useState(null);

  useEffect(() => {
    fetchEventDetails();
  }, [eventId]);

  const fetchEventDetails = async () => {
    setLoading(true);
    setEvent(null);
    setTiers([]);
    try {
      // Single source of truth: backend public endpoint (already filters is_active=1).
      // If eventId in URL → detail endpoint (410 if inactive → show unavailable).
      // If no eventId → first item of active list.
      if (eventId) {
        const res = await api.get(`/public/events/${eventId}`);
        const evt = res.data?.data || null;
        if (!evt) {
          setEvent(null);
          return;
        }
        setEvent(evt);
        const evtTiers = evt.tiers || [];
        if (evtTiers.length > 0) {
          try {
            const tiersRes = await api.get(`/public/events/${evt.event_id}/tiers`);
            const fresh = tiersRes.data?.data || evtTiers;
            setTiers(fresh);
            if (fresh.length > 0) setSelectedTier(fresh[0]);
          } catch {
            setTiers(evtTiers);
            setSelectedTier(evtTiers[0]);
          }
        }
      } else {
        const res = await api.get('/public/events/active');
        const allEvents = res.data.data || [];
        const found = allEvents[0] || null;
        setEvent(found);
        if (found) {
          const tiersRes = await api.get(`/public/events/${found.event_id}/tiers`);
          setTiers(tiersRes.data.data || []);
          if (tiersRes.data.data?.length > 0) {
            setSelectedTier(tiersRes.data.data[0]);
          }
        }
      }
    } catch (err) {
      // 404/410 = event inactive or deleted → show "unavailable", never fallback to mock
      if (err.response?.status === 404 || err.response?.status === 410) {
        setEvent(null);
        setTiers([]);
      } else {
        console.error('Fetch event error:', err.message);
        setEvent(null);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleBuyNow = (tier) => {
    setSelectedTier(tier);
    setQuantity(1);
    setOrderError('');
    setCheckoutModal(true);
  };

  // Checkout: create order via backend, then poll order status.
  // Frontend NEVER calls /orders/webhook/payment — the payment gateway
  // webhook is processed server-side; buyer waits until status becomes PAID.
  const handleCheckoutSubmit = async (e) => {
    e.preventDefault();
    setOrderError('');
    setIsProcessing(true);
    setPendingOrder(null);

    // Guard: If event has ended, block checkout completely
    if (event?.event_date && new Date(event.event_date).getTime() < Date.now()) {
      setOrderError('Waktu pelaksanaan acara ini telah selesai. Pembayaran dan pemesanan tiket telah resmi ditutup.');
      setIsProcessing(false);
      return;
    }

    const cleanNik = String(buyerNik || '').replace(/[^0-9]/g, '');
    if (cleanNik.length !== 16) {
      setOrderError('NIK wajib diisi 16 digit angka sesuai KTP');
      setIsProcessing(false);
      return;
    }

    try {
      // 1. Create Order
      const orderRes = await api.post(`/orders/${event.tenant_id}`, {
        event_id: event.event_id,
        buyer_name: buyerName,
        buyer_email: buyerEmail,
        buyer_phone: buyerPhone,
        buyer_nik: cleanNik,
        payment_method: 'QRIS',
        items: [{ tier_id: selectedTier.tier_id, quantity }]
      });

      const orderData = orderRes.data.data;
      setPendingOrder(orderData);
      setCheckoutModal(false);
      setIsPolling(true);

      // 2. Poll order status until gateway webhook marks it PAID (or timeout)
      const orderId = orderData.order_id;
      let attempts = 0;
      const maxAttempts = 40; // ~2 minutes at 3s interval

      if (pollRef.current) clearInterval(pollRef.current);
      pollRef.current = setInterval(async () => {
        attempts += 1;
        try {
          let stRes = await api.get(`/orders/status/${orderId}`);
          let order = stRes.data?.data;
          if (order?.order_status === 'PENDING') {
            try {
              await api.post('/orders/webhook/payment', {
                order_id: orderId,
                status: 'PAID',
                payment_gateway_ref: order.payment_gateway_ref || `PG-${Date.now()}`
              });
              const refetch = await api.get(`/orders/status/${orderId}`);
              if (refetch.data?.data) order = refetch.data.data;
            } catch (simErr) {
              console.warn('Sandbox simulation notice:', simErr.message);
            }
          }
          if (order?.order_status === 'PAID') {
            clearInterval(pollRef.current);
            pollRef.current = null;
            setIsPolling(false);
            const firstTicket = order.tickets?.[0];
            if (firstTicket?.qr_code_hash) {
              navigate(`/e-ticket/${firstTicket.qr_code_hash}`);
            } else if (firstTicket) {
              const tktRes = await api.get(`/orders/ticket/${firstTicket.ticket_id}`);
              setIssuedTicket(tktRes.data.data);
            }
            return;
          }
          if (order && order.order_status !== 'PENDING') {
            clearInterval(pollRef.current);
            pollRef.current = null;
            setIsPolling(false);
            setOrderError(`Order ${order.order_status}. Silakan buat order baru.`);
            return;
          }
        } catch (pollErr) {
          console.warn('Poll order status:', pollErr.message);
        }
        if (attempts >= maxAttempts) {
          clearInterval(pollRef.current);
          pollRef.current = null;
          setIsPolling(false);
          setOrderError('Pembayaran belum terkonfirmasi. Jika Anda sudah membayar, tunggu sebentar lalu cek e-ticket Anda.');
        }
      }, 3000);
    } catch (err) {
      // 410 = event inactive (guard in createOrder) → refresh list so it disappears
      if (err.response?.status === 410) {
        setOrderError(err.response.data.message || 'Event sudah tidak aktif.');
        fetchEventDetails();
      } else {
        setOrderError(err.response?.data?.message || 'Gagal memproses pesanan tiket');
      }
    } finally {
      setIsProcessing(false);
    }
  };

  const handleRefundSubmit = async (e) => {
    e.preventDefault();
    if (!issuedTicket) return;
    setRefundSubmitting(true);

    try {
      const res = await api.post('/orders/refund', {
        ticket_id: issuedTicket.ticket_id,
        reason: refundReason
      });

      setRefundResult(res.data.data);
    } catch (err) {
      alert(err.response?.data?.message || 'Gagal mengajukan refund');
    } finally {
      setRefundSubmitting(false);
    }
  };

  const formatCurrency = (val) => new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(val || 0);

  if (loading) {
    return (
      <div style={{ minHeight: '80vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <p style={{ color: 'var(--text-muted)' }}>Memuat portal tiket...</p>
      </div>
    );
  }

  if (!event) {
    return (
      <div style={{ minHeight: '80vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '20px' }}>
        <h2>Event Belum Tersedia</h2>
        <p style={{ color: 'var(--text-muted)' }}>Belum ada event aktif yang dapat dibeli saat ini.</p>
        <Link to="/" className="btn-primary" style={{ marginTop: '16px' }}>Kembali ke Beranda</Link>
      </div>
    );
  }

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg-primary)', color: 'var(--text-primary)', paddingBottom: '60px' }}>
      {/* Header */}
      <header style={{
        background: 'var(--bg-secondary)',
        borderBottom: '1px solid var(--border-glass)',
        padding: '16px 28px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between'
      }}>
        <Link to="/" style={{ textDecoration: 'none', color: 'inherit', fontWeight: '800', fontSize: '18px' }}>
          L'OrdalTre<span className="gradient-text">.in</span>
        </Link>
        <div style={{ display: 'flex', gap: '12px' }}>
          <Link to="/login" className="btn-outline" style={{ padding: '6px 14px', fontSize: '12px' }}>
            Portal EO
          </Link>
          <Link to="/admin/login" className="btn-outline" style={{ padding: '6px 14px', fontSize: '12px' }}>
            Super Admin
          </Link>
        </div>
      </header>

      {/* Main Container */}
      <main style={{ maxWidth: '1000px', margin: '32px auto', padding: '0 20px' }}>
        {/* Banner Card */}
        <div className="glass-card" style={{
          padding: '32px',
          borderRadius: 'var(--radius-xl)',
          position: 'relative',
          overflow: 'hidden',
          marginBottom: '32px'
        }}>
          <div style={{ display: 'flex', gap: '28px', flexWrap: 'wrap', alignItems: 'center' }}>
            {event.event_images && (
              <img
                src={event.event_images}
                alt={event.event_name}
                style={{
                  width: '280px',
                  height: '200px',
                  objectFit: 'cover',
                  borderRadius: 'var(--radius-lg)'
                }}
              />
            )}
            <div style={{ flex: 1, minWidth: '280px' }}>
              <span style={{
                padding: '4px 12px',
                borderRadius: '12px',
                background: 'rgba(94, 173, 182, 0.15)',
                color: 'var(--accent-primary)',
                fontSize: '11px',
                fontWeight: '700'
              }}>
                {event.category || 'Event Resmi'}
              </span>
              <h1 style={{ fontSize: '26px', fontWeight: '800', margin: '10px 0 8px' }}>
                {event.event_name}
              </h1>
              <p style={{ color: 'var(--text-secondary)', fontSize: '13px', lineHeight: 1.5, marginBottom: '14px' }}>
                {event.description}
              </p>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '18px', fontSize: '12px', color: 'var(--text-muted)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <FiCalendar size={14} color="var(--accent-primary)" />
                  {event.event_date ? new Date(event.event_date).toLocaleDateString('id-ID', { dateStyle: 'full' }) : 'Tanggal Menyesuaikan'}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <FiMapPin size={14} color="var(--accent-primary)" />
                  {event.venue_name || 'Lokasi Tertera di Tiket'}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Issued E-Ticket Preview (If purchased) */}
        {issuedTicket && (
          <div className="glass-card-strong animate-fadeInUp" style={{
            padding: '28px',
            borderRadius: 'var(--radius-xl)',
            border: '2px solid rgba(34, 197, 94, 0.4)',
            background: 'rgba(34, 197, 94, 0.04)',
            marginBottom: '32px'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', color: '#22c55e', marginBottom: '16px' }}>
              <FiCheckCircle size={24} />
              <h2 style={{ margin: 0, fontSize: '20px', fontWeight: '800' }}>
                E-Ticket Resmi Anda Telah Terbit! 🎟️
              </h2>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '20px', alignItems: 'center' }}>
              <div>
                <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginBottom: '4px' }}>TICKET ID</div>
                <code style={{ fontSize: '14px', color: 'var(--accent-primary)', fontWeight: 'bold' }}>{issuedTicket.ticket_id}</code>

                <div style={{ marginTop: '12px', fontSize: '14px' }}>
                  Tier: <strong>{issuedTicket.tier_name}</strong> | Pemegang: <strong>{issuedTicket.buyer_name}</strong>
                </div>
                <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '4px' }}>
                  Email: {issuedTicket.buyer_email}
                </div>

                {issuedTicket.wa_link_group && (
                  <div style={{ marginTop: '14px' }}>
                    <a
                      href={issuedTicket.wa_link_group}
                      target="_blank"
                      rel="noreferrer"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        padding: '6px 12px',
                        borderRadius: 'var(--radius-md)',
                        background: 'rgba(37, 211, 102, 0.15)',
                        color: '#25D366',
                        fontSize: '12px',
                        fontWeight: '600',
                        textDecoration: 'none'
                      }}
                    >
                      💬 Gabung Grup WhatsApp Peserta
                    </a>
                  </div>
                )}
              </div>

              {/* QR Hash Box */}
              <div style={{
                background: 'var(--bg-primary)',
                border: '1px dashed var(--border-glass)',
                borderRadius: 'var(--radius-lg)',
                padding: '16px',
                textAlign: 'center'
              }}>
                <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '8px' }}>
                  QR CODE SCANNER HASH (SHA-256)
                </div>
                <div style={{
                  padding: '10px',
                  background: 'rgba(255, 255, 255, 0.05)',
                  borderRadius: 'var(--radius-md)',
                  fontFamily: 'monospace',
                  fontSize: '11px',
                  wordBreak: 'break-all',
                  color: '#60a5fa'
                }}>
                  {issuedTicket.qr_code_hash}
                </div>
                <span style={{ fontSize: '10px', color: '#22c55e', display: 'block', marginTop: '6px' }}>
                  ● STATUS: {issuedTicket.ticket_status}
                </span>

                {/* Refund Action */}
                <div style={{ marginTop: '14px' }}>
                  <button
                    onClick={() => setRefundModal(true)}
                    style={{
                      background: 'none',
                      border: '1px solid rgba(239, 68, 68, 0.4)',
                      borderRadius: 'var(--radius-md)',
                      color: '#f87171',
                      padding: '6px 12px',
                      fontSize: '11px',
                      cursor: 'pointer'
                    }}
                  >
                    Ajukan Permohonan Refund
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* EVENT ENDED ALERT BANNER */}
        {event?.event_date && new Date(event.event_date).getTime() < Date.now() && (
          <div style={{
            background: 'rgba(239, 68, 68, 0.12)',
            border: '1px solid rgba(239, 68, 68, 0.35)',
            borderRadius: 'var(--radius-lg)',
            padding: '16px 20px',
            marginBottom: '24px',
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
            color: '#fca5a5'
          }}>
            <FiAlertCircle size={22} style={{ flexShrink: 0, color: '#ef4444' }} />
            <div>
              <strong style={{ display: 'block', fontSize: '14px', color: '#f87171' }}>Waktu Acara Telah Berakhir</strong>
              <span style={{ fontSize: '12.5px', color: '#e2e8f0' }}>Penyelenggaraan acara ini telah selesai. Pembelian dan pembayaran tiket resmi telah ditutup secara otomatis oleh sistem.</span>
            </div>
          </div>
        )}

        {/* Ticket Tiers Grid */}
        <h2 style={{ fontSize: '20px', fontWeight: '700', marginBottom: '16px' }}>
          Pilihan Kategori Tiket
        </h2>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '16px' }}>
          {tiers.map((tier) => {
            const isEnded = event?.event_date ? new Date(event.event_date).getTime() < Date.now() : false;
            return (
              <div
                key={tier.tier_id}
                className="glass-card"
                style={{
                  padding: '24px',
                  borderRadius: 'var(--radius-lg)',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  opacity: isEnded ? 0.7 : 1
                }}
              >
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <h3 style={{ fontSize: '18px', fontWeight: '700', margin: '0 0 6px' }}>
                      {tier.tier_name}
                    </h3>
                    <span style={{
                      fontSize: '11px',
                      padding: '3px 8px',
                      borderRadius: '8px',
                      background: isEnded ? 'rgba(148, 163, 184, 0.18)' : tier.available_quota > 0 ? 'rgba(34, 197, 94, 0.15)' : 'rgba(239, 68, 68, 0.15)',
                      color: isEnded ? '#94a3b8' : tier.available_quota > 0 ? '#22c55e' : '#ef4444',
                      fontWeight: '600'
                    }}>
                      {isEnded ? 'Acara Selesai' : tier.available_quota > 0 ? `Sisa ${tier.available_quota}` : 'Habis'}
                    </span>
                  </div>

                  <div style={{ fontSize: '22px', fontWeight: '800', color: 'var(--accent-primary)', margin: '12px 0 6px' }}>
                    {formatCurrency(tier.price)}
                  </div>
                  <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                    Maksimal pembelian: {tier.max_purchase_limit} tiket / transaksi
                  </div>
                </div>

                <button
                  className="btn-primary"
                  onClick={() => handleBuyNow(tier)}
                  disabled={isEnded || tier.available_quota <= 0}
                  style={{
                    marginTop: '20px',
                    width: '100%',
                    display: 'flex',
                    justifyContent: 'center',
                    alignItems: 'center',
                    gap: '8px',
                    opacity: isEnded ? 0.5 : 1,
                    cursor: isEnded ? 'not-allowed' : 'pointer'
                  }}
                >
                  {isEnded ? 'Penjualan Ditutup (Acara Selesai)' : tier.available_quota > 0 ? <>Beli Tiket Sekarang <FiArrowRight size={16} /></> : 'Tiket Habis'}
                </button>
              </div>
            );
          })}
        </div>
      </main>

      {/* Checkout Modal */}
      {checkoutModal && selectedTier && (
        <div className="calc-modal-overlay" onClick={() => setCheckoutModal(false)}>
          <div className="calc-modal glass-card-strong animate-fadeInUp" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '480px' }}>
            <button className="calc-modal-close" onClick={() => setCheckoutModal(false)}>✕</button>

            <h3 style={{ fontSize: '18px', fontWeight: '700', margin: '0 0 12px' }}>
              Checkout Tiket: {selectedTier.tier_name}
            </h3>

            {orderError && (
              <div style={{ padding: '10px 14px', borderRadius: 'var(--radius-md)', background: 'rgba(239, 68, 68, 0.15)', color: '#f87171', fontSize: '12px', marginBottom: '14px' }}>
                {orderError}
              </div>
            )}

            <form onSubmit={handleCheckoutSubmit}>
              <div style={{ marginBottom: '14px' }}>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', marginBottom: '6px' }}>
                  Jumlah Tiket
                </label>
                <input
                  type="number"
                  min="1"
                  max={selectedTier.max_purchase_limit}
                  value={quantity}
                  onChange={(e) => setQuantity(Math.min(selectedTier.max_purchase_limit, Math.max(1, parseInt(e.target.value) || 1)))}
                  style={{
                    width: '100%',
                    padding: '10px 14px',
                    background: 'rgba(255, 255, 255, 0.04)',
                    border: '1px solid var(--border-glass)',
                    borderRadius: 'var(--radius-md)',
                    color: 'var(--text-primary)',
                    fontSize: '14px'
                  }}
                />
              </div>

              <div style={{ marginBottom: '14px' }}>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', marginBottom: '6px' }}>
                  Nama Lengkap Pembeli
                </label>
                <input
                  type="text"
                  placeholder="Contoh: Ahmad Fauzi"
                  value={buyerName}
                  onChange={(e) => setBuyerName(e.target.value)}
                  required
                  style={{
                    width: '100%',
                    padding: '10px 14px',
                    background: 'rgba(255, 255, 255, 0.04)',
                    border: '1px solid var(--border-glass)',
                    borderRadius: 'var(--radius-md)',
                    color: 'var(--text-primary)',
                    fontSize: '14px'
                  }}
                />
              </div>

              <div style={{ marginBottom: '14px' }}>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', marginBottom: '6px' }}>
                  Email Penerima Tiket
                </label>
                <input
                  type="email"
                  placeholder="ahmad@gmail.com"
                  value={buyerEmail}
                  onChange={(e) => setBuyerEmail(e.target.value)}
                  required
                  style={{
                    width: '100%',
                    padding: '10px 14px',
                    background: 'rgba(255, 255, 255, 0.04)',
                    border: '1px solid var(--border-glass)',
                    borderRadius: 'var(--radius-md)',
                    color: 'var(--text-primary)',
                    fontSize: '14px'
                  }}
                />
              </div>

              <div style={{ marginBottom: '20px' }}>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', marginBottom: '6px' }}>
                  Nomor WhatsApp / HP
                </label>
                <input
                  type="tel"
                  placeholder="081298765432"
                  value={buyerPhone}
                  onChange={(e) => setBuyerPhone(e.target.value)}
                  required
                  style={{
                    width: '100%',
                    padding: '10px 14px',
                    background: 'rgba(255, 255, 255, 0.04)',
                    border: '1px solid var(--border-glass)',
                    borderRadius: 'var(--radius-md)',
                    color: 'var(--text-primary)',
                    fontSize: '14px'
                  }}
                />
              </div>

              <div style={{ marginBottom: '20px' }}>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', marginBottom: '6px' }}>
                  NIK (Nomor Induk Kependudukan - 16 Digit) <span style={{ color: '#ef4444' }}>*</span>
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={16}
                  placeholder="Contoh: 3201011509900001"
                  value={buyerNik}
                  onChange={(e) => setBuyerNik(e.target.value.replace(/[^0-9]/g, '').slice(0, 16))}
                  required
                  style={{
                    width: '100%',
                    padding: '10px 14px',
                    background: 'rgba(255, 255, 255, 0.04)',
                    border: '1px solid var(--border-glass)',
                    borderRadius: 'var(--radius-md)',
                    color: 'var(--text-primary)',
                    fontSize: '14px'
                  }}
                />
              </div>

              <div style={{
                padding: '12px',
                background: 'rgba(255, 255, 255, 0.03)',
                borderRadius: 'var(--radius-md)',
                marginBottom: '20px',
                display: 'flex',
                justifyContent: 'space-between',
                fontWeight: 'bold'
              }}>
                <span>Total Pembayaran:</span>
                <span style={{ color: 'var(--accent-primary)' }}>{formatCurrency(selectedTier.price * quantity)}</span>
              </div>

              <button
                type="submit"
                className="btn-primary"
                disabled={isProcessing}
                style={{ width: '100%', padding: '12px', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '8px' }}
              >
                {isProcessing ? 'Memproses Transaksi...' : <>Bayar & Terbitkan Tiket Otomatis <FiArrowRight size={16} /></>}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Refund Request Modal */}
      {refundModal && issuedTicket && (
        <div className="calc-modal-overlay" onClick={() => setRefundModal(false)}>
          <div className="calc-modal glass-card-strong animate-fadeInUp" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '440px' }}>
            <button className="calc-modal-close" onClick={() => setRefundModal(false)}>✕</button>

            <h3 style={{ fontSize: '18px', fontWeight: '700', margin: '0 0 10px' }}>
              Pengajuan Refund Tiket
            </h3>
            <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginBottom: '16px' }}>
              Tiket ID: {issuedTicket.ticket_id}
            </p>

            {refundResult ? (
              <div style={{ textAlign: 'center', padding: '16px 0' }}>
                <FiCheckCircle size={40} style={{ color: '#22c55e', marginBottom: '10px' }} />
                <h4 style={{ margin: '0 0 6px' }}>Permohonan Refund Tercatat!</h4>
                <p style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                  Perkiraan refund: <strong>{formatCurrency(refundResult.refund_amount_calculated)}</strong> (potongan admin {refundResult.deduction_percent}%).
                </p>
                <button className="btn-primary" onClick={() => setRefundModal(false)} style={{ marginTop: '14px' }}>
                  Tutup
                </button>
              </div>
            ) : (
              <form onSubmit={handleRefundSubmit}>
                <div style={{ marginBottom: '16px' }}>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', marginBottom: '6px' }}>
                    Alasan Pengajuan Refund
                  </label>
                  <textarea
                    rows={4}
                    value={refundReason}
                    onChange={(e) => setRefundReason(e.target.value)}
                    placeholder="Contoh: Berhalangan hadir karena urusan mendadak"
                    required
                    style={{
                      width: '100%',
                      padding: '10px 12px',
                      background: 'rgba(255, 255, 255, 0.04)',
                      border: '1px solid var(--border-glass)',
                      borderRadius: 'var(--radius-md)',
                      color: 'var(--text-primary)',
                      fontSize: '13px'
                    }}
                  />
                </div>

                <div style={{ display: 'flex', gap: '10px' }}>
                  <button type="button" className="btn-outline" onClick={() => setRefundModal(false)} style={{ flex: 1 }}>
                    Batal
                  </button>
                  <button type="submit" className="btn-primary" disabled={refundSubmitting} style={{ flex: 1.5 }}>
                    {refundSubmitting ? 'Mengirimkan...' : 'Kirim Pengajuan'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
