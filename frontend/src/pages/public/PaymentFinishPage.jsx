import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { FiCheckCircle, FiAlertCircle, FiArrowRight, FiRefreshCw } from 'react-icons/fi';
import api from '../../services/api';

export default function PaymentFinishPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const orderId = searchParams.get('order_id') || (() => {
    try { return localStorage.getItem('lordaltre_last_order_id'); } catch { return null; }
  })();
  const [status, setStatus] = useState('checking'); // checking | paid | pending | error
  const [message, setMessage] = useState('Memverifikasi pembayaran Midtrans & menerbitkan E-Ticket Anda...');
  const [ticketCode, setTicketCode] = useState(null);

  const verifyOrder = async () => {
    if (!orderId) {
      setStatus('error');
      setMessage('Order ID tidak ditemukan di URL.');
      return;
    }

    setStatus('checking');
    setMessage('Memverifikasi status pembayaran langsung ke Midtrans...');
    try {
      const res = await api.get(`/orders/status/${orderId}?confirm_sandbox=1&_t=${Date.now()}`);
      const order = res.data?.data;
      if (order?.order_status === 'PAID') {
        const firstHash = order.tickets?.[0]?.qr_code_hash;
        setTicketCode(firstHash || null);
        setStatus('paid');
        setMessage('Pembayaran berhasil dikonfirmasi! Mengalihkan ke E-Ticket resmi Anda...');
        if (firstHash) {
          setTimeout(() => navigate(`/e-ticket/${firstHash}`, { replace: true }), 1200);
        }
      } else if (order?.order_status === 'PENDING') {
        setStatus('pending');
        setMessage('Pembayaran masih berstatus PENDING di Midtrans. Jika Anda baru saja transfer, klik tombol Cek Ulang di bawah.');
      } else {
        setStatus('error');
        setMessage(`Status pesanan saat ini: ${order?.order_status || 'Tidak diketahui'}.`);
      }
    } catch (err) {
      setStatus('error');
      setMessage(err.response?.data?.message || 'Gagal memverifikasi status pembayaran.');
    }
  };

  useEffect(() => {
    verifyOrder();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orderId]);

  return (
    <div style={{
      minHeight: '100vh',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '24px',
      background: 'linear-gradient(145deg, #dceef1 0%, #eef4f6 46%, #f6ebdf 100%)',
      fontFamily: 'var(--font-body, sans-serif)',
    }}>
      <div style={{
        width: 'min(460px, 100%)',
        padding: '32px 28px',
        borderRadius: '28px',
        background: 'rgba(255, 255, 255, 0.86)',
        backdropFilter: 'blur(24px)',
        border: '1px solid rgba(255, 255, 255, 0.96)',
        boxShadow: '0 24px 60px rgba(15, 34, 45, 0.12)',
        textAlign: 'center',
      }}>
        <div style={{
          width: '64px',
          height: '64px',
          borderRadius: '50%',
          margin: '0 auto 18px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: status === 'paid'
            ? 'rgba(22, 163, 74, 0.14)'
            : status === 'error'
            ? 'rgba(239, 68, 68, 0.14)'
            : 'rgba(94, 173, 182, 0.16)',
          color: status === 'paid' ? '#16a34a' : status === 'error' ? '#dc2626' : '#3d8a93',
        }}>
          {status === 'paid' ? (
            <FiCheckCircle size={32} />
          ) : status === 'error' ? (
            <FiAlertCircle size={32} />
          ) : (
            <FiRefreshCw size={28} style={{ animation: 'spin 1s linear infinite' }} />
          )}
        </div>

        <h2 style={{ margin: '0 0 8px', fontSize: '21px', fontWeight: 800, color: '#0f172a' }}>
          {status === 'paid'
            ? 'Pembayaran Berhasil!'
            : status === 'pending'
            ? 'Menunggu Konfirmasi Midtrans'
            : status === 'error'
            ? 'Verifikasi Pembayaran'
            : 'Memverifikasi Pembayaran...'}
        </h2>

        <p style={{ margin: '0 0 22px', fontSize: '13.5px', lineHeight: 1.6, color: '#475569' }}>
          {message}
        </p>

        {orderId && (
          <div style={{
            padding: '10px 14px',
            borderRadius: '14px',
            background: 'rgba(94, 173, 182, 0.1)',
            fontSize: '12px',
            color: '#3d8a93',
            fontFamily: 'monospace',
            marginBottom: '20px',
            wordBreak: 'break-all',
          }}>
            Order ID: {orderId}
          </div>
        )}

        <div style={{ display: 'flex', gap: '10px', justifyContent: 'center', flexWrap: 'wrap' }}>
          {status === 'paid' && ticketCode ? (
            <button
              type="button"
              className="btn-primary"
              onClick={() => navigate(`/e-ticket/${ticketCode}`, { replace: true })}
              style={{ borderRadius: '999px', padding: '11px 24px' }}
            >
              Buka E-Ticket Sekarang <FiArrowRight size={15} />
            </button>
          ) : (
            <>
              <button
                type="button"
                className="btn-primary"
                onClick={verifyOrder}
                style={{ borderRadius: '999px', padding: '11px 22px' }}
              >
                <FiRefreshCw size={14} /> Cek Ulang Status
              </button>
              <button
                type="button"
                className="btn-outline"
                onClick={() => navigate('/')}
                style={{ borderRadius: '999px', padding: '11px 20px' }}
              >
                Ke Beranda
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
