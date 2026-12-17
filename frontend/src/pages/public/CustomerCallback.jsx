import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import { useCustomer, getPendingCheckout } from '../../context/CustomerContext';
import api from '../../services/api';

export default function CustomerCallback() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { saveSession } = useCustomer();
  const [status, setStatus] = useState('Memverifikasi login sosial...');
  const [error, setError] = useState('');

  useEffect(() => {
    const run = async () => {
      const err = searchParams.get('error');
      const token = searchParams.get('token');
      const returnTo = searchParams.get('returnTo') || getPendingCheckout()?.returnTo || '/tiket';
      if (err) {
        setError(err);
        setStatus('');
        return;
      }
      if (!token) {
        setError('Token login tidak diterima dari server. Silakan ulangi login.');
        setStatus('');
        return;
      }
      try {
        // Customer identity travels on x-customer-token ONLY — never
        // Authorization (interceptor EO stamps that one, would collide
        // and the verified session would never be saved).
        const res = await api.get('/customer/me', {
          headers: { 'x-customer-token': token },
        });
        const me = res.data?.data || null;
        if (!me) throw new Error('Profil customer tidak ditemukan');
        saveSession(token, me);
        // NOTE: pending checkout is intentionally KEPT here — PublicEventPage
        // restores event/tier/qty from it, then clears it after applying.
        setStatus('Login berhasil! Mengembalikan ke checkout...');
        setTimeout(() => navigate(returnTo, { replace: true }), 800);
      } catch (e) {
        setError(e.response?.data?.message || e.message || 'Gagal memverifikasi sesi customer.');
        setStatus('');
      }
    };
    run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div style={{ minHeight: '80vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
      <div style={{ maxWidth: 480, width: '100%', textAlign: 'center', border: '1px solid var(--border, #333)', borderRadius: 12, padding: 32 }}>
        <h2 style={{ marginBottom: 12 }}>Login Customer</h2>
        {status && !error && <p>{status}</p>}
        {error && (
          <>
            <p style={{ color: '#ef4444', marginBottom: 16 }}>{error}</p>
            <Link to={getPendingCheckout()?.returnTo || '/tiket'} className="btn-cinema-gold" style={{ padding: '10px 18px', borderRadius: 8, textDecoration: 'none' }}>
              Kembali ke Tiket
            </Link>
          </>
        )}
      </div>
    </div>
  );
}
