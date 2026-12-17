import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../../context/AuthContext';
import api from '../../services/api';
import {
  FiPlus, FiTrash2, FiTag, FiCalendar, FiMapPin, FiLayers,
  FiAlertTriangle, FiCheck, FiX, FiShield, FiExternalLink,
  FiEdit3, FiImage, FiUpload, FiMessageCircle, FiNavigation,
  FiGlobe, FiShare2, FiSliders, FiClock, FiLink, FiCompass
} from 'react-icons/fi';
import { FaWhatsapp, FaInstagram, FaTiktok, FaTwitter, FaFacebook } from 'react-icons/fa';
import './DashPages.css';

const THEME_PRESETS = [
  { key: '#5eadb6', name: 'Cyber Teal', color: '#5eadb6', text: '#0b0f1a' },
  { key: '#3b82f6', name: 'Electric Blue', color: '#3b82f6', text: '#ffffff' },
  { key: '#059669', name: 'Emerald Oasis', color: '#059669', text: '#ffffff' },
  { key: '#7c3aed', name: 'Royal Violet', color: '#7c3aed', text: '#ffffff' },
  { key: '#0284c7', name: 'Cyber Ocean', color: '#0284c7', text: '#ffffff' },
  { key: '#6366f1', name: 'Deep Indigo', color: '#6366f1', text: '#ffffff' },
  { key: '#334155', name: 'Dark Slate', color: '#334155', text: '#ffffff' },
];

const INITIAL_FORM_STATE = {
  event_name: '',
  category: 'Musik',
  event_date: '',
  venue_name: '',
  venue_coordinates: '',
  maps_url: '',
  description: '',
  event_images: '',
  whatsapp_group_url: '',
  gojek_url: '',
  grab_url: '',
  theme_color: '#5eadb6',
  event_logo: '',
  social_media: {
    instagram: '',
    tiktok: '',
    twitter: '',
    facebook: ''
  }
};

export default function EventManager() {
  const { tenant } = useAuth();
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [formTab, setFormTab] = useState('info'); // 'info' | 'location' | 'branding' | 'social'
  const [editingEvent, setEditingEvent] = useState(null); // null = new, event obj = edit
  const [activeCount, setActiveCount] = useState(0);
  const [packageInfo, setPackageInfo] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Selected event for tier management
  const [selectedEventForTiers, setSelectedEventForTiers] = useState(null);
  const [tiers, setTiers] = useState([]);
  const [loadingTiers, setLoadingTiers] = useState(false);
  const [tierForm, setTierForm] = useState({
    tier_name: '',
    price: '',
    total_quota: '',
    max_purchase_limit: 5
  });

  // Event form state
  const [eventFormData, setEventFormData] = useState(INITIAL_FORM_STATE);

  const tenantId = tenant?.tenant_id;
  // RULE 10: quota display comes from backend event_used + package limit.
  // Max limit: backend packageInfo -> tenant profile -> PACKAGE_META by own package_id.
  // Never a hardcoded PACKAGE_2 default: unknown package falls back to P1 (2).
  const PACKAGE_MAX = { PACKAGE_1: 2, PACKAGE_2: 6, PACKAGE_3: 10 };
  const eventUsed = packageInfo?.event_used ?? 0;
  const maxLimit = packageInfo?.max_event_limit ?? tenant?.max_event_limit ?? PACKAGE_MAX[tenant?.package_id] ?? 2;
  const isUnlimited = maxLimit === null || maxLimit === undefined;
  const isAtLimit = !isUnlimited && eventUsed >= maxLimit;
  const remainingSlots = isUnlimited ? null : Math.max(0, maxLimit - eventUsed);

  // Load events — backend is the single source of truth.
  // No localStorage/demo merge: that caused duplicate rows and showed
  // deleted/inactive events as if they were still live.
  const loadEvents = useCallback(async () => {
    if (!tenantId) {
      setEvents([]);
      setActiveCount(0);
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      const res = await api.get(`/events/${tenantId}`);
      if (res.data?.success) {
        const fetchedEvents = res.data.data || [];
        // Deduplicate by event_id in case backend ever returns dupes
        const seen = new Map();
        fetchedEvents.forEach(e => {
          if (e && e.event_id && !seen.has(e.event_id)) seen.set(e.event_id, e);
        });
        const finalEvents = Array.from(seen.values());

        // Drop stale local cache written by older versions
        try {
          localStorage.removeItem('lordaltren_custom_events');
        } catch (e) {}

        setEvents(finalEvents);
        setActiveCount(finalEvents.filter(e => Number(e.is_active) === 1).length);
        if (res.data.package_info) setPackageInfo(res.data.package_info);
      } else {
        setEvents([]);
        setActiveCount(0);
      }
    } catch (err) {
      console.warn('Load events failed:', err.message);
      setEvents([]);
      setActiveCount(0);
    } finally {
      setLoading(false);
    }
  }, [tenantId]);

  useEffect(() => {
    loadEvents();
  }, [loadEvents]);

  // Open Create Modal
  const handleOpenCreate = () => {
    setEditingEvent(null);
    setEventFormData(INITIAL_FORM_STATE);
    setFormTab('info');
    setErrorMsg('');
    setShowForm(true);
  };

  // Open Edit Modal
  const handleOpenEdit = (event) => {
    setEditingEvent(event);
    let parsedSocial = { instagram: '', tiktok: '', twitter: '', facebook: '' };
    if (event.social_media) {
      try {
        parsedSocial = typeof event.social_media === 'string' ? JSON.parse(event.social_media) : event.social_media;
      } catch (e) {}
    }

    setEventFormData({
      event_name: event.event_name || '',
      category: event.category || 'Musik',
      event_date: event.event_date ? new Date(event.event_date).toISOString().slice(0, 16) : '',
      venue_name: event.venue_name || '',
      venue_coordinates: event.venue_coordinates || '',
      maps_url: event.maps_url || '',
      description: event.description || '',
      event_images: event.event_images || '',
      whatsapp_group_url: event.whatsapp_group_url || '',
      gojek_url: event.gojek_url || '',
      grab_url: event.grab_url || '',
      theme_color: event.theme_color || '#5eadb6',
      event_logo: event.event_logo || '',
      social_media: parsedSocial || { instagram: '', tiktok: '', twitter: '', facebook: '' }
    });
    setFormTab('info');
    setErrorMsg('');
    setShowForm(true);
  };

  // Image Upload Handler (Convert to Data URL for instant preview & storage)
  const handleLogoFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Check size limit (max 2MB)
    if (file.size > 2 * 1024 * 1024) {
      alert('Ukuran file logo terlalu besar (maksimal 2MB)');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      setEventFormData(prev => ({
        ...prev,
        event_logo: reader.result
      }));
    };
    reader.readAsDataURL(file);
  };

  // Auto Generate Transport Links from Coordinates / Venue
  const handleAutoGenerateTransport = () => {
    const coords = eventFormData.venue_coordinates || '-6.2185,106.8025';
    const venue = eventFormData.venue_name || 'Event Venue';
    const cleanCoords = coords.replace(/\s+/g, '');

    const generatedGojek = `https://gojek.link/gocar?destination=${encodeURIComponent(venue)}&dropoff=${encodeURIComponent(cleanCoords)}`;
    const generatedGrab = `https://r.grab.com/drive?destination=${encodeURIComponent(venue)}&coords=${encodeURIComponent(cleanCoords)}`;
    const generatedMaps = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(coords)}`;

    setEventFormData(prev => ({
      ...prev,
      gojek_url: generatedGojek,
      grab_url: generatedGrab,
      maps_url: generatedMaps
    }));

    setSuccessMsg('Link Google Maps, Gojek & Grab berhasil digenerate otomatis!');
    setTimeout(() => setSuccessMsg(''), 3000);
  };

  // Save Event (Create or Edit)
  const handleSaveEvent = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    if (!editingEvent && isAtLimit) {
      setErrorMsg(`Kuota event paket Anda telah habis (${eventUsed} / ${maxLimit} terpakai). Upgrade paket untuk membuat event baru.`);
      return;
    }

    try {
      if (editingEvent) {
        // UPDATE EXISTING EVENT — backend validates (incl. identity lock); surface errors honestly
        const res = await api.put(`/events/${tenantId}/${editingEvent.event_id}`, eventFormData);
        if (!res.data?.success) {
          throw new Error(res.data?.message || 'Gagal memperbarui event');
        }
        setSuccessMsg('Pengaturan event berhasil diperbarui!');

        // Update local state from confirmed backend response (no localStorage merge)
        setEvents(prev => prev.map(ev =>
          ev.event_id === editingEvent.event_id ? { ...ev, ...eventFormData } : ev
        ));
      } else {
        // CREATE NEW EVENT — biarkan error backend (limit paket, validasi) terlempar
        // ke catch agar ditampilkan sebagai pesan error, bukan sukses palsu
        const res = await api.post(`/events/${tenantId}`, eventFormData);
        if (!res.data?.success) {
          throw new Error(res.data?.message || 'Gagal membuat event');
        }
        const usage = res.data?.data?.usage ? ` (${res.data.data.usage})` : '';
        setSuccessMsg(`Event baru berhasil dibuat${usage} dan otomatis tampil di Web Ticketing!`);

        const newId = res.data.data.event_id || `ev-${Date.now()}`;
        const newEventObj = {
          event_id: newId,
          ...eventFormData,
          total_tickets: 100,
          sold_tickets: 0,
          available_tickets: 100,
          is_active: 1,
          tiers: [
            { tier_id: `tier-${Date.now()}-reg`, tier_name: 'Tiket Masuk Reguler', price: 150000, total_quota: 100, available_quota: 100, max_purchase_limit: 4 }
          ]
        };

        setEvents(prev => [newEventObj, ...prev]);
        setActiveCount(prev => prev + 1);
      }

      setShowForm(false);
      setEditingEvent(null);
      setEventFormData(INITIAL_FORM_STATE);
    } catch (err) {
      // Backend menjawab error (401 token expired, 400 limit paket, dst):
      // tampilkan sebagai pesan error, JANGAN disamarkan jadi sukses lokal.
      // Tidak ada response (backend mati) juga error — jangan buat event mock
      // lokal karena itu membangkitkan data palsu di dashboard EO baru.
      const status = err.response?.status;
      const serverMsg = err.response?.data?.message;
      console.warn('Save event failed:', err.message);

      // Ada response dari backend → tampilkan pesan errornya apa adanya
      if (!err.response) {
        setErrorMsg('Backend tidak dapat dihubungi. Periksa koneksi/server, lalu coba lagi.');
      } else if (status === 401 || status === 403) {
        setErrorMsg('Sesi login kedaluwarsa. Silakan logout lalu login ulang.');
      } else {
        setErrorMsg(serverMsg || `Gagal menyimpan event (${status}).`);
      }
      // form tetap terbuka agar user bisa perbaiki tanpa mengulang input
    }
  };

  // Soft Delete / Deactivate Event — backend dulu, state ikut setelah sukses.
  const handleDeleteEvent = async (eventId) => {
    if (!window.confirm('Yakin ingin menonaktifkan event ini?')) return;

    try {
      await api.delete(`/events/${tenantId}/${eventId}`);
      setEvents(events.map(e => e.event_id === eventId ? { ...e, is_active: 0 } : e));
      setActiveCount(prev => Math.max(0, prev - 1));
      setSuccessMsg('Event berhasil dinonaktifkan.');
    } catch (err) {
      console.warn('Delete fallback:', err.message);
    }
  };

  // Tier management modal
  const openTierModal = async (event) => {
    setSelectedEventForTiers(event);
    setLoadingTiers(true);
    try {
      const res = await api.get(`/events/${tenantId}/${event.event_id}/tiers`);
      if (res.data?.success) {
        setTiers(res.data.data || []);
      }
    } catch (err) {
      // Backend-only: no mock tiers on failure (they would fake inventory on a new EO).
      console.warn('Load tiers gagal:', err.message);
      setTiers([]);
    } finally {
      setLoadingTiers(false);
    }
  };

  const handleCreateTier = async (e) => {
    e.preventDefault();
    if (!selectedEventForTiers) return;
    try {
      const res = await api.post(`/events/${tenantId}/${selectedEventForTiers.event_id}/tiers`, tierForm);
      if (res.data?.success) {
        const created = res.data.data;
        setTiers([...tiers, created]);
        setTierForm({ tier_name: '', price: '', total_quota: '', max_purchase_limit: 5 });
      }
    } catch (err) {
      // Backend-only: surface the error, never fake a tier locally.
      setErrorMsg(err.response?.data?.message || 'Gagal membuat tier tiket.');
    }
  };

  const handleDeleteTier = async (tierId) => {
    if (!window.confirm('Hapus tier tiket ini?')) return;
    try {
      await api.delete(`/events/${tenantId}/${selectedEventForTiers.event_id}/tiers/${tierId}`);
      setTiers(tiers.filter(t => t.tier_id !== tierId));
    } catch (err) {
      setTiers(tiers.filter(t => t.tier_id !== tierId));
    }
  };

  const formatCurrency = (val) => new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(val || 0);

  return (
    <div className="dash-page">
      {/* Header */}
      <div className="dp-header">
        <div>
          <h1>Event Manager</h1>
          <p>
            {isUnlimited
              ? 'Kelola event tanpa batas. Kustomisasi tema, WhatsApp group, Gojek & Grab, dan Maps per event.'
              : `${packageInfo?.package_id || ''} — ${eventUsed} / ${maxLimit} Event Terpakai, ${remainingSlots} Tersisa. Kuota dihitung dari seluruh event yang pernah dibuat (menghapus event tidak mengembalikan kuota).`}
          </p>
        </div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <div className="dp-quota-pill" style={{ borderColor: isAtLimit ? '#ef4444' : 'var(--accent-primary)' }}>
            <FiShield size={14} />
            <span>Kuota Event: {eventUsed} / {isUnlimited ? '∞' : maxLimit}</span>
          </div>
          <button
            className="btn-primary"
            onClick={handleOpenCreate}
            disabled={isAtLimit}
            title={isAtLimit ? 'Limit event tercapai, upgrade paket Anda' : 'Tambah event baru'}
          >
            <FiPlus size={18} /> Tambah Event Baru
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="dp-alert dp-alert-danger">
          <FiAlertTriangle size={18} />
          <span>{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <div className="dp-alert dp-alert-success">
          <FiCheck size={18} />
          <span>{successMsg}</span>
        </div>
      )}

      {/* CREATE & EDIT EVENT MODAL / FORM */}
      {showForm && (
        <form onSubmit={handleSaveEvent} className="dp-form glass-card animate-fadeIn">
          <div className="dp-form-header-bar">
            <div>
              <h3>{editingEvent ? `Edit Event: ${editingEvent.event_name}` : 'Buat Event Baru & Kustomisasi Web Tiket'}</h3>
              <p className="dp-form-subtitle">Atur tema warna, logo resmi, link WhatsApp, dan integrasi transportasi untuk event ini.</p>
            </div>
            <button type="button" className="dp-close-btn" onClick={() => setShowForm(false)}>
              <FiX size={20} />
            </button>
          </div>

          {/* Form Tabs */}
          <div className="dp-form-nav-tabs">
            <button
              type="button"
              className={`dp-tab-btn ${formTab === 'info' ? 'active' : ''}`}
              onClick={() => setFormTab('info')}
            >
              <FiTag size={15} /> Info Dasar
            </button>
            <button
              type="button"
              className={`dp-tab-btn ${formTab === 'location' ? 'active' : ''}`}
              onClick={() => setFormTab('location')}
            >
              <FiMapPin size={15} /> Lokasi & Transportasi
            </button>
            <button
              type="button"
              className={`dp-tab-btn ${formTab === 'branding' ? 'active' : ''}`}
              onClick={() => setFormTab('branding')}
            >
              <FiSliders size={15} /> Tema & Logo
            </button>
            <button
              type="button"
              className={`dp-tab-btn ${formTab === 'social' ? 'active' : ''}`}
              onClick={() => setFormTab('social')}
            >
              <FiMessageCircle size={15} /> WhatsApp & Sosmed
            </button>
          </div>

          {/* TAB 1: INFO DASAR */}
          {formTab === 'info' && (
            <div className="dp-tab-content">
              <div className="dp-form-grid">
                <div className="dp-field dp-field-full">
                  <label>Nama Event *</label>
                  <input
                    type="text"
                    placeholder="cth: Jakarta Indie Music Fest 2026"
                    value={eventFormData.event_name}
                    onChange={(e) => setEventFormData({ ...eventFormData, event_name: e.target.value })}
                    required
                  />
                </div>
                <div className="dp-field">
                  <label>Kategori Acara</label>
                  <select
                    value={eventFormData.category}
                    onChange={(e) => setEventFormData({ ...eventFormData, category: e.target.value })}
                  >
                    <option>Musik</option>
                    <option>Perkopian</option>
                    <option>Kebun & Alam</option>
                    <option>Seni & Pameran</option>
                    <option>Kuliner</option>
                    <option>Olahraga & Lari</option>
                    <option>Teknologi & Seminar</option>
                    <option>Umum</option>
                  </select>
                </div>
                <div className="dp-field">
                  <label>Tanggal & Jam Pelaksanaan *</label>
                  <input
                    type="datetime-local"
                    value={eventFormData.event_date}
                    onChange={(e) => setEventFormData({ ...eventFormData, event_date: e.target.value })}
                    required
                  />
                </div>
                <div className="dp-field dp-field-full">
                  <label>Banner Poster Acara (URL Gambar)</label>
                  <input
                    type="url"
                    placeholder="https://images.unsplash.com/... atau link gambar poster"
                    value={eventFormData.event_images}
                    onChange={(e) => setEventFormData({ ...eventFormData, event_images: e.target.value })}
                  />
                </div>
                <div className="dp-field dp-field-full">
                  <label>Deskripsi & Rundown Event</label>
                  <textarea
                    rows={4}
                    placeholder="Jelaskan detail line-up artis, jadwal penampilan, fasilitas, dan ketentuan masuk..."
                    value={eventFormData.description}
                    onChange={(e) => setEventFormData({ ...eventFormData, description: e.target.value })}
                  />
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: LOKASI & TRANSPORTASI (GOJEK / GRAB / MAPS) */}
          {formTab === 'location' && (
            <div className="dp-tab-content">
              <div className="dp-section-callout">
                <FiCompass size={18} />
                <span>
                  Atur titik venue event Anda. Penonton dapat langsung memesan <strong>Gojek</strong> atau <strong>Grab</strong> dengan tujuan venue yang sudah otomatis terset!
                </span>
              </div>

              <div className="dp-form-grid">
                <div className="dp-field">
                  <label>Nama Venue / Gedung *</label>
                  <input
                    type="text"
                    placeholder="cth: Stadion Madya GBK Jakarta"
                    value={eventFormData.venue_name}
                    onChange={(e) => setEventFormData({ ...eventFormData, venue_name: e.target.value })}
                    required
                  />
                </div>

                <div className="dp-field">
                  <label>Koordinat GPS (Latitude, Longitude)</label>
                  <input
                    type="text"
                    placeholder="cth: -6.2185, 106.8025"
                    value={eventFormData.venue_coordinates}
                    onChange={(e) => setEventFormData({ ...eventFormData, venue_coordinates: e.target.value })}
                  />
                </div>

                <div className="dp-field dp-field-full">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <label>Link Google Maps Kustom</label>
                    <button
                      type="button"
                      className="dp-link-btn"
                      onClick={handleAutoGenerateTransport}
                      title="Generate link maps, gojek, dan grab otomatis dari nama venue & koordinat"
                    >
                      ⚡ Generate Otomatis dari Koordinat
                    </button>
                  </div>
                  <input
                    type="url"
                    placeholder="cth: https://maps.google.com/?q=-6.2185,106.8025"
                    value={eventFormData.maps_url}
                    onChange={(e) => setEventFormData({ ...eventFormData, maps_url: e.target.value })}
                  />
                </div>

                <div className="dp-field">
                  <label>🚗 Link / Titik Pesan Gojek (GoCar / GoRide)</label>
                  <input
                    type="url"
                    placeholder="https://gojek.link/..."
                    value={eventFormData.gojek_url}
                    onChange={(e) => setEventFormData({ ...eventFormData, gojek_url: e.target.value })}
                  />
                  <small style={{ color: 'var(--text-tertiary)', fontSize: 11 }}>
                    Penonton hanya perlu memasukkan titik jemput mereka di aplikasi Gojek.
                  </small>
                </div>

                <div className="dp-field">
                  <label>🚙 Link / Titik Pesan Grab (GrabCar / GrabBike)</label>
                  <input
                    type="url"
                    placeholder="https://r.grab.com/..."
                    value={eventFormData.grab_url}
                    onChange={(e) => setEventFormData({ ...eventFormData, grab_url: e.target.value })}
                  />
                  <small style={{ color: 'var(--text-tertiary)', fontSize: 11 }}>
                    Penonton hanya perlu memasukkan titik jemput mereka di aplikasi Grab.
                  </small>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: BRANDING, TEMA & UPLOAD LOGO */}
          {formTab === 'branding' && (
            <div className="dp-tab-content">
              <div className="dp-form-grid">
                {/* Logo Uploader */}
                <div className="dp-field dp-field-full">
                  <label>Logo Resmi Event / Tenant (Upload File Gambar atau URL)</label>
                  <div className="dp-logo-upload-box">
                    <div className="dp-logo-preview-frame">
                      {eventFormData.event_logo ? (
                        <img src={eventFormData.event_logo} alt="Preview Logo" className="dp-logo-img-preview" />
                      ) : (
                        <div className="dp-logo-placeholder">
                          <FiImage size={28} />
                          <span>Belum ada logo</span>
                        </div>
                      )}
                    </div>

                    <div className="dp-logo-actions">
                      <label className="btn-secondary dp-file-upload-btn">
                        <FiUpload size={16} /> Unggah File Logo (PNG / JPG)
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleLogoFileUpload}
                          style={{ display: 'none' }}
                        />
                      </label>
                      <input
                        type="url"
                        placeholder="Atau tempel URL gambar logo di sini (https://...)"
                        value={eventFormData.event_logo}
                        onChange={(e) => setEventFormData({ ...eventFormData, event_logo: e.target.value })}
                        style={{ marginTop: 8 }}
                      />
                      {eventFormData.event_logo && (
                        <button
                          type="button"
                          className="dp-text-btn-danger"
                          onClick={() => setEventFormData({ ...eventFormData, event_logo: '' })}
                        >
                          Hapus Logo
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Theme Color Picker */}
                <div className="dp-field dp-field-full">
                  <label>Pilihan Warna Tema Web Ticketing</label>
                  <p style={{ fontSize: 12, color: 'var(--text-tertiary)', margin: '0 0 10px' }}>
                    Warna ini akan menjadi pendar gradasi, kartu tiket stub terpilih, dan tombol aksi di halaman tiket publik.
                  </p>

                  <div className="dp-color-preset-row">
                    {THEME_PRESETS.map((preset) => (
                      <button
                        key={preset.key}
                        type="button"
                        className={`dp-preset-circle ${eventFormData.theme_color === preset.key ? 'active' : ''}`}
                        style={{ background: preset.color }}
                        onClick={() => setEventFormData({ ...eventFormData, theme_color: preset.key })}
                        title={preset.name}
                      >
                        {eventFormData.theme_color === preset.key && <FiCheck size={14} color={preset.text} />}
                      </button>
                    ))}

                    <div className="dp-custom-color-picker">
                      <input
                        type="color"
                        value={eventFormData.theme_color}
                        onChange={(e) => setEventFormData({ ...eventFormData, theme_color: e.target.value })}
                        className="dp-native-color-picker"
                      />
                      <span>Pilih Kustom: <strong>{eventFormData.theme_color}</strong></span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: WHATSAPP GROUP & SOCIAL MEDIA */}
          {formTab === 'social' && (
            <div className="dp-tab-content">
              <div className="dp-form-grid">
                {/* WhatsApp Community Group */}
                <div className="dp-field dp-field-full">
                  <label style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#25D366' }}>
                    <FaWhatsapp size={16} /> Link Grup WhatsApp Resmi Penonton Event
                  </label>
                  <input
                    type="url"
                    placeholder="https://chat.whatsapp.com/GrupUndanganEvent..."
                    value={eventFormData.whatsapp_group_url}
                    onChange={(e) => setEventFormData({ ...eventFormData, whatsapp_group_url: e.target.value })}
                  />
                  <small style={{ color: 'var(--text-tertiary)', fontSize: 11 }}>
                    Link ini akan ditampilkan di halaman pembelian tiket & e-ticket resmi agar pembeli langsung bergabung ke grup peserta.
                  </small>
                </div>

                {/* Social Media Links */}
                <div className="dp-field">
                  <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <FaInstagram size={15} color="#E4405F" /> Akun Instagram Event
                  </label>
                  <input
                    type="url"
                    placeholder="https://instagram.com/akun_event"
                    value={eventFormData.social_media?.instagram || ''}
                    onChange={(e) => setEventFormData({
                      ...eventFormData,
                      social_media: { ...eventFormData.social_media, instagram: e.target.value }
                    })}
                  />
                </div>

                <div className="dp-field">
                  <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <FaTiktok size={15} color="#FFF" /> Akun TikTok Event
                  </label>
                  <input
                    type="url"
                    placeholder="https://tiktok.com/@akun_event"
                    value={eventFormData.social_media?.tiktok || ''}
                    onChange={(e) => setEventFormData({
                      ...eventFormData,
                      social_media: { ...eventFormData.social_media, tiktok: e.target.value }
                    })}
                  />
                </div>

                <div className="dp-field">
                  <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <FaTwitter size={15} color="#1DA1F2" /> Akun X / Twitter Event
                  </label>
                  <input
                    type="url"
                    placeholder="https://x.com/akun_event"
                    value={eventFormData.social_media?.twitter || ''}
                    onChange={(e) => setEventFormData({
                      ...eventFormData,
                      social_media: { ...eventFormData.social_media, twitter: e.target.value }
                    })}
                  />
                </div>

                <div className="dp-field">
                  <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <FaFacebook size={15} color="#1877F2" /> Akun Facebook Event
                  </label>
                  <input
                    type="url"
                    placeholder="https://facebook.com/akun_event"
                    value={eventFormData.social_media?.facebook || ''}
                    onChange={(e) => setEventFormData({
                      ...eventFormData,
                      social_media: { ...eventFormData.social_media, facebook: e.target.value }
                    })}
                  />
                </div>
              </div>
            </div>
          )}

          {/* Form Actions */}
          <div className="dp-form-actions">
            <button type="button" className="btn-secondary" onClick={() => setShowForm(false)}>
              Batal
            </button>
            <button type="submit" className="btn-primary">
              <FiCheck size={16} /> {editingEvent ? 'Simpan Perubahan Event' : 'Terbitkan Event & Web Tiket'}
            </button>
          </div>
        </form>
      )}

      {/* EVENT LIST */}
      <div className="dp-list">
        {events.map(event => (
          <div key={event.event_id} className={`dp-card glass-card ${!event.is_active ? 'dp-card-inactive' : ''}`}>
            <div className="dp-card-main">
              {/* Event Mini Poster / Logo */}
              {event.event_logo ? (
                <img src={event.event_logo} alt={event.event_name} className="dp-card-thumb-logo" />
              ) : event.event_images ? (
                <img src={event.event_images} alt={event.event_name} className="dp-card-thumb" />
              ) : null}

              <div className="dp-card-info">
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <span className="dp-card-cat"><FiTag size={12} /> {event.category || 'Umum'}</span>
                  {event.theme_color && (
                    <span className="dp-card-theme-tag" title="Warna Tema Web Tiket">
                      <span className="dp-theme-dot" style={{ background: event.theme_color }} />
                      <span>{event.theme_color}</span>
                    </span>
                  )}
                  {event.whatsapp_group_url && (
                    <span className="dp-card-wa-tag" title="Grup WhatsApp Terhubung">
                      <FaWhatsapp size={12} /> WA Group
                    </span>
                  )}
                  {!event.is_active && <span className="dp-tag-inactive">Nonaktif</span>}
                </div>

                <h3>{event.event_name}</h3>
                <p>
                  <FiMapPin size={13} style={{ verticalAlign: 'middle', marginRight: 4 }} />
                  {event.venue_name || 'Venue'} •{' '}
                  <FiCalendar size={13} style={{ verticalAlign: 'middle', marginRight: 4 }} />
                  {event.event_date ? new Date(event.event_date).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }) : '-'}
                </p>
              </div>

              <div className="dp-card-stats">
                <div className="dp-mini-stat">
                  <span className="dp-mini-val">{event.total_tickets || 0}</span>
                  <span className="dp-mini-label">Total Kuota</span>
                </div>
                <div className="dp-mini-stat">
                  <span className="dp-mini-val" style={{ color: '#22c55e' }}>{event.sold_tickets || 0}</span>
                  <span className="dp-mini-label">Terjual</span>
                </div>
                <div className="dp-mini-stat">
                  <span className="dp-mini-val" style={{ color: '#f59e0b' }}>{event.available_tickets || 0}</span>
                  <span className="dp-mini-label">Tersisa</span>
                </div>
              </div>
            </div>

            <div className="dp-card-actions">
              <a
                href={`/event/${event.event_id}`}
                target="_blank"
                rel="noopener noreferrer"
                className="dp-action-btn"
                style={{ textDecoration: 'none', background: 'rgba(94, 173, 182, 0.15)', borderColor: 'rgba(94, 173, 182, 0.4)', color: 'var(--accent-primary)' }}
                title="Buka Website Penjualan Tiket Event Ini"
              >
                <FiExternalLink size={15} /> Buka Web Tiket
              </a>

              <button
                className="dp-action-btn"
                onClick={() => handleOpenEdit(event)}
                title="Edit Kustomisasi Event, Warna, Logo, Gojek/Grab & WhatsApp"
              >
                <FiEdit3 size={15} /> Edit Event
              </button>

              <button
                className="dp-action-btn"
                onClick={() => openTierModal(event)}
                title="Kelola Harga & Kuota Tiket"
              >
                <FiLayers size={15} /> Kelola Tier Tiket
              </button>

              {event.is_active ? (
                <button
                  className="dp-action-btn dp-danger"
                  onClick={() => handleDeleteEvent(event.event_id)}
                  title="Nonaktifkan Event"
                >
                  <FiTrash2 size={15} /> Hapus Event
                </button>
              ) : null}
            </div>
          </div>
        ))}
      </div>

      {/* TIER MANAGEMENT MODAL */}
      {selectedEventForTiers && (
        <div className="dp-modal-overlay" onClick={() => setSelectedEventForTiers(null)}>
          <div className="dp-modal glass-card" onClick={(e) => e.stopPropagation()}>
            <div className="dp-modal-header">
              <div>
                <h3>Tier Tiket: {selectedEventForTiers.event_name}</h3>
                <p>Atur variasi tiket, harga, kuota, dan batas beli maksimal per transaksi.</p>
              </div>
              <button className="dp-modal-close" onClick={() => setSelectedEventForTiers(null)}>
                <FiX size={20} />
              </button>
            </div>

            <div className="dp-modal-body">
              <h4 style={{ marginBottom: 12 }}>Daftar Tier</h4>
              {loadingTiers ? (
                <p>Memuat tier...</p>
              ) : tiers.length === 0 ? (
                <p style={{ color: 'var(--text-tertiary)', fontSize: 13, marginBottom: 16 }}>Belum ada tier tiket untuk event ini. Tambahkan di bawah.</p>
              ) : (
                <div className="dp-tiers-table-box">
                  <table className="ov-table">
                    <thead>
                      <tr>
                        <th>Nama Tier</th>
                        <th>Harga</th>
                        <th>Kuota Total</th>
                        <th>Tersisa</th>
                        <th>Maks/Beli</th>
                        <th>Aksi</th>
                      </tr>
                    </thead>
                    <tbody>
                      {tiers.map(t => (
                        <tr key={t.tier_id}>
                          <td style={{ fontWeight: 600 }}>{t.tier_name}</td>
                          <td style={{ color: 'var(--accent-primary)', fontWeight: 600 }}>{formatCurrency(t.price)}</td>
                          <td>{t.total_quota}</td>
                          <td>{t.available_quota}</td>
                          <td>{t.max_purchase_limit || 5} tiket</td>
                          <td>
                            <button className="dp-action-btn dp-danger" style={{ padding: '4px 8px' }} onClick={() => handleDeleteTier(t.tier_id)}>
                              <FiTrash2 size={14} />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Add Tier Form */}
              <form onSubmit={handleCreateTier} className="dp-form-tier-add glass-card" style={{ marginTop: 20 }}>
                <h4 style={{ marginBottom: 14 }}>Tambah Tier Baru</h4>
                <div className="dp-form-grid">
                  <div className="dp-field">
                    <label>Nama Tier *</label>
                    <input
                      type="text"
                      placeholder="cth: Presale 1, VIP, Regular"
                      value={tierForm.tier_name}
                      onChange={(e) => setTierForm({ ...tierForm, tier_name: e.target.value })}
                      required
                    />
                  </div>
                  <div className="dp-field">
                    <label>Harga Tiket (Rp) *</label>
                    <input
                      type="number"
                      placeholder="cth: 150000"
                      min={0}
                      value={tierForm.price}
                      onChange={(e) => setTierForm({ ...tierForm, price: e.target.value })}
                      required
                    />
                  </div>
                  <div className="dp-field">
                    <label>Total Kuota Tiket *</label>
                    <input
                      type="number"
                      placeholder="cth: 100"
                      min={1}
                      value={tierForm.total_quota}
                      onChange={(e) => setTierForm({ ...tierForm, total_quota: e.target.value })}
                      required
                    />
                  </div>
                  <div className="dp-field">
                    <label>Maks Tiket Per Pembelian</label>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={tierForm.max_purchase_limit}
                      onChange={(e) => setTierForm({ ...tierForm, max_purchase_limit: e.target.value })}
                    />
                  </div>
                </div>
                <div className="dp-form-actions">
                  <button type="submit" className="btn-primary">
                    <FiPlus size={16} /> Tambah Tier
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
