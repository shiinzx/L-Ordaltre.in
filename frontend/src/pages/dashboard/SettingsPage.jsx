import { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import api from '../../services/api';
import GlassSelect from '../../components/GlassSelect';
import { FiSave, FiUpload, FiGlobe, FiKey, FiRefreshCw, FiCheck, FiAlertTriangle, FiX, FiLock } from 'react-icons/fi';
import './DashPages.css';

export default function SettingsPage() {
  const { tenant, refreshTenant } = useAuth();
  const [searchParams] = useSearchParams();
  const forcePassword = searchParams.get('force_password') === '1';
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  // Password change state
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwdSaving, setPwdSaving] = useState(false);
  const [pwdFeedback, setPwdFeedback] = useState({ type: '', text: '' });

  const handleChangePassword = async () => {
    setPwdFeedback({ type: '', text: '' });
    if (!newPassword || newPassword.length < 8) {
      setPwdFeedback({ type: 'error', text: 'Password baru minimal 8 karakter.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwdFeedback({ type: 'error', text: 'Konfirmasi password tidak sama.' });
      return;
    }
    setPwdSaving(true);
    try {
      // First-login (must_change_password=1): current password not required by backend
      await api.put(`/tenant/${tenantId}/password`, { new_password: newPassword });
      setNewPassword('');
      setConfirmPassword('');
      await refreshTenant();
      setPwdFeedback({ type: 'success', text: 'Password berhasil diganti. Akun Anda kini aktif penuh.' });
    } catch (err) {
      setPwdFeedback({ type: 'error', text: err.response?.data?.message || 'Gagal mengganti password.' });
    } finally {
      setPwdSaving(false);
    }
  };

  // Settings State
  const [customDomain, setCustomDomain] = useState('');
  const [brandLogo, setBrandLogo] = useState('');
  const [ticketingSiteTitle, setTicketingSiteTitle] = useState('');
  const [ticketingSiteTagline, setTicketingSiteTagline] = useState('');
  const [refundHDays, setRefundHDays] = useState(3);
  const [refundPercent, setRefundPercent] = useState(10);

  // PG Config State
  const [pgProvider, setPgProvider] = useState('MIDTRANS');
  const [serverKey, setServerKey] = useState('');
  const [clientKey, setClientKey] = useState('');

  const tenantId = tenant?.tenant_id;
  const subdomain = tenant?.domain_name || 'budi';

  useEffect(() => {
    if (!tenantId) {
      setTicketingSiteTitle(tenant?.ticketing_site_title || `${tenant?.name || 'Budi'} Official Ticketing Portal`);
      setTicketingSiteTagline(tenant?.ticketing_site_tagline || 'Pusat pemesanan tiket resmi pertunjukan musik, festival, dan cinema terverifikasi.');
      return;
    }
    const loadProfile = async () => {
      try {
        setLoading(true);
        const res = await api.get(`/tenant/${tenantId}/profile`);
        if (res.data?.success) {
          const d = res.data.data;
          setCustomDomain(d.custom_domain || '');
          setBrandLogo(d.brand_logo || '');
          setTicketingSiteTitle(d.ticketing_site_title || `${d.name || 'Budi'} Official Ticketing Portal`);
          setTicketingSiteTagline(d.ticketing_site_tagline || 'Pusat pemesanan tiket resmi pertunjukan musik, festival, dan cinema terverifikasi.');
          setRefundHDays(d.refund_h_days ?? 3);
          setRefundPercent(d.refund_percent ?? 10);
          if (d.pg_provider) setPgProvider(d.pg_provider);
        }
      } catch (err) {
        console.warn('Load profile fallback:', err.message);
        setTicketingSiteTitle(tenant?.ticketing_site_title || `${tenant?.name || 'Budi'} Official Ticketing Portal`);
        setTicketingSiteTagline(tenant?.ticketing_site_tagline || 'Pusat pemesanan tiket resmi pertunjukan musik, festival, dan cinema terverifikasi.');
      } finally {
        setLoading(false);
      }
    };
    loadProfile();
  }, [tenantId, tenant]);

  const handleSaveAll = async (e) => {
    e.preventDefault();
    setSaving(true);
    setFeedback({ type: '', text: '' });

    try {
      // 1. Update general settings
      await api.put(`/tenant/${tenantId}/settings`, {
        custom_domain: customDomain,
        brand_logo: brandLogo,
        ticketing_site_title: ticketingSiteTitle,
        ticketing_site_tagline: ticketingSiteTagline,
        refund_h_days: Number(refundHDays),
        refund_percent: Number(refundPercent)
      });

      // 2. Update PG config if keys provided
      if (serverKey && clientKey) {
        await api.put(`/tenant/${tenantId}/payment-config`, {
          pg_provider: pgProvider,
          server_key: serverKey,
          client_key: clientKey
        });
      }

      await refreshTenant();
      setFeedback({ type: 'success', text: 'Pengaturan dan Nama Web Ticketing berhasil disimpan!' });
    } catch (err) {
      setFeedback({ type: 'error', text: err.response?.data?.message || 'Gagal menyimpan pengaturan' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="dash-page">
      <div className="dp-header">
        <div>
          <h1>Pengaturan</h1>
          <p>Konfigurasi nama web ticketing, subdomain, identitas brand, payment gateway, dan kebijakan refund tiket.</p>
        </div>
      </div>

      {feedback.text && (
        <div className={`dp-alert dp-alert-${feedback.type} animate-fadeIn`}>
          {feedback.type === 'error' ? <FiAlertTriangle size={18} /> : <FiCheck size={18} />}
          <span>{feedback.text}</span>
          <button className="dp-alert-close" onClick={() => setFeedback({ type: '', text: '' })}><FiX size={16} /></button>
        </div>
      )}

      <form onSubmit={handleSaveAll}>
        {/* Force password change (first login with temp password) */}
        {Boolean(forcePassword || tenant?.must_change_password) && (
          <div className="settings-section glass-card" style={{ borderLeft: '4px solid #eab308' }}>
            <h3><FiLock size={18} /> Ganti Password Sementara</h3>
            <p style={{ fontSize: 13, color: 'var(--text-tertiary)', marginBottom: 16 }}>
              Demi keamanan, Anda wajib mengganti password sementara dari email approval sebelum menggunakan dashboard.
            </p>
            {pwdFeedback.text && (
              <div className={`dp-alert dp-alert-${pwdFeedback.type} animate-fadeIn`} style={{ marginBottom: 12 }}>
                <span>{pwdFeedback.text}</span>
              </div>
            )}
            <div>
              <div className="dp-form-grid">
                <div className="dp-field">
                  <label>Password Baru (min. 8 karakter)</label>
                  <input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required minLength={8} />
                </div>
                <div className="dp-field">
                  <label>Konfirmasi Password Baru</label>
                  <input type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} required minLength={8} />
                </div>
              </div>
              <button type="button" onClick={handleChangePassword} className="btn-primary" style={{ marginTop: 10 }} disabled={pwdSaving}>
                <FiLock size={16} /> {pwdSaving ? 'Menyimpan...' : 'Ganti Password'}
              </button>
            </div>
          </div>
        )}

        {/* Web Ticketing Title & Branding */}
        <div className="settings-section glass-card" style={{ borderLeft: '4px solid var(--accent-primary)' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
            <h3 style={{ margin: 0 }}><FiGlobe size={18} /> Nama & Judul Web Ticketing Resmi EO</h3>
            <a
              href={`/t/${subdomain}`}
              target="_blank"
              rel="noreferrer"
              className="btn-secondary"
              style={{ padding: '6px 14px', fontSize: '12.5px', textDecoration: 'none' }}
            >
              Lihat Web Ticketing Live ↗
            </a>
          </div>
          <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 18 }}>
            Kustomisasi nama dan deskripsi portal ticketing Anda yang memuat seluruh event aktif (seperti web bioskop XXI atau Sunset di Kebun).
          </p>

          <div className="dp-form-grid">
            <div className="dp-field dp-field-full">
              <label>Nama / Judul Utama Web Ticketing</label>
              <input
                type="text"
                placeholder="Contoh: Budi Cinema & Concert Pass / Sunset di Kebun Official"
                value={ticketingSiteTitle}
                onChange={(e) => setTicketingSiteTitle(e.target.value)}
                required
              />
              <small style={{ fontSize: 11.5, color: 'var(--text-tertiary)', marginTop: 4 }}>
                Judul ini akan tampil sebagai tajuk utama di header web ticketing publik Anda.
              </small>
            </div>

            <div className="dp-field dp-field-full">
              <label>Tagline / Deskripsi Singkat Web Ticketing</label>
              <input
                type="text"
                placeholder="Contoh: Pusat pemesanan tiket resmi konser musik, festival indie, dan pertunjukan cinema eksklusif."
                value={ticketingSiteTagline}
                onChange={(e) => setTicketingSiteTagline(e.target.value)}
              />
            </div>
          </div>
        </div>

        {/* Subdomain & Branding */}
        <div className="settings-section glass-card">
          <h3><FiGlobe size={18} /> Subdomain & Domain Kustom</h3>
          <div className="dp-form-grid">
            <div className="dp-field">
              <label>Subdomain Platform</label>
              <div className="settings-domain-input">
                <input type="text" value={subdomain} readOnly />
                <span>.lordaltren.in</span>
              </div>
            </div>
            <div className="dp-field">
              <label>Custom Domain (opsional)</label>
              <input
                type="text"
                placeholder="events.brandkamuvip.com"
                value={customDomain}
                onChange={(e) => setCustomDomain(e.target.value)}
              />
            </div>
            <div className="dp-field dp-field-full">
              <label>URL Logo Brand (Opsional)</label>
              <input
                type="text"
                placeholder="https://example.com/logo.png"
                value={brandLogo}
                onChange={(e) => setBrandLogo(e.target.value)}
              />
            </div>
          </div>
        </div>

        {/* Payment Gateway */}
        <div className="settings-section glass-card">
          <h3><FiKey size={18} /> Payment Gateway Langsung (Direct Settlement)</h3>
          <p style={{ fontSize: 13, color: 'var(--text-tertiary)', marginBottom: 16 }}>
            Masukkan API key payment gateway Anda agar hasil penjualan tiket langsung masuk ke rekening merchant Anda.
          </p>
          <div className="dp-form-grid">
            <div className="dp-field">
              <label>Provider Gateway</label>
              <GlassSelect
                fullWidth
                value={pgProvider}
                onChange={setPgProvider}
                options={[
                  { value: 'MIDTRANS', label: 'MIDTRANS', dotColor: '#3d8a93' },
                  { value: 'XENDIT', label: 'XENDIT', dotColor: '#5eadb6' },
                ]}
              />
            </div>
            <div className="dp-field">
              <label>Server Key</label>
              <input
                type="password"
                placeholder="SB-Mid-server-xxxxxxxxxxxx"
                value={serverKey}
                onChange={(e) => setServerKey(e.target.value)}
              />
            </div>
            <div className="dp-field">
              <label>Client Key</label>
              <input
                type="password"
                placeholder="SB-Mid-client-xxxxxxxxxxxx"
                value={clientKey}
                onChange={(e) => setClientKey(e.target.value)}
              />
            </div>
          </div>
        </div>

        {/* Refund Rules */}
        <div className="settings-section glass-card">
          <h3><FiRefreshCw size={18} /> Aturan & Kebijakan Refund Tiket</h3>
          <div className="dp-form-grid">
            <div className="dp-field">
              <label>Batas Pengajuan Refund (H-X hari sebelum event)</label>
              <input
                type="number"
                min={1}
                max={30}
                value={refundHDays}
                onChange={(e) => setRefundHDays(e.target.value)}
              />
            </div>
            <div className="dp-field">
              <label>Potongan Administrasi Refund (%)</label>
              <input
                type="number"
                min={0}
                max={100}
                value={refundPercent}
                onChange={(e) => setRefundPercent(e.target.value)}
              />
            </div>
          </div>
        </div>

        <button type="submit" className="btn-primary" style={{ marginTop: 10 }} disabled={saving}>
          <FiSave size={18} /> {saving ? 'Menyimpan...' : 'Simpan Pengaturan'}
        </button>
      </form>
    </div>
  );
}
