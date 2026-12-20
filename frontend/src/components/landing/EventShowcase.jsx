import { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  FiChevronLeft, FiChevronRight, FiHeart, FiMaximize2,
  FiMapPin, FiCalendar, FiCompass, FiArrowRight, FiArrowUpRight,
  FiTag, FiSearch, FiX, FiGrid, FiShare2, FiCheck, FiLayers
} from 'react-icons/fi';
import api from '../../services/api';
import './EventShowcase.css';

const DEFAULT_THEMES = [
  { key: 'Semua', label: 'Semua', icon: '🎪' },
  { key: 'Musik', label: 'Musik', icon: '🎵' },
  { key: 'Perkopian', label: 'Perkopian', icon: '☕' },
  { key: 'Seni', label: 'Seni', icon: '🎨' },
  { key: 'Kebun', label: 'Kebun', icon: '🌿' },
  { key: 'Kuliner', label: 'Kuliner', icon: '🍳' },
  { key: 'Teknologi', label: 'Teknologi', icon: '💻' },
  { key: 'Olahraga', label: 'Olahraga', icon: '⚽' },
  { key: 'Bisnis', label: 'Bisnis', icon: '💼' },
  { key: 'Edukasi', label: 'Edukasi', icon: '📚' },
];

export default function EventShowcase() {
  const navigate = useNavigate();
  const searchInputRef = useRef(null);
  const dragStartX = useRef(null);

  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeCategory, setActiveCategory] = useState('Semua');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);
  const [likedMap, setLikedMap] = useState({});
  const [isExpanded, setIsExpanded] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);

  useEffect(() => {
    let isMounted = true;
    const fetchActiveEvents = async () => {
      setLoading(true);
      try {
        const res = await api.get('/public/events/active');
        if (isMounted) {
          if (res.data?.success && Array.isArray(res.data.data)) {
            setEvents(res.data.data);
          } else {
            setEvents([]);
          }
        }
      } catch (err) {
        console.warn('Gagal memuat event aktif dari database:', err.message);
        if (isMounted) setEvents([]);
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    fetchActiveEvents();
    return () => { isMounted = false; };
  }, []);

  // Always show curated themes + any extra categories found in DB
  const categories = useMemo(() => {
    const map = new Map(DEFAULT_THEMES.map((t) => [t.key, t]));
    events.forEach((e) => {
      if (e.category && !map.has(e.category)) {
        map.set(e.category, { key: e.category, label: e.category, icon: '✨' });
      }
    });
    return Array.from(map.values());
  }, [events]);

  // Filter by theme AND search query (event name, venue, organizer, category)
  const filteredEvents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return events.filter((e) => {
      const matchCat =
        activeCategory === 'Semua' ||
        (e.category || '').toLowerCase() === activeCategory.toLowerCase();
      if (!matchCat) return false;
      if (!q) return true;
      const haystack = `${e.event_name || ''} ${e.venue_name || ''} ${e.organizer_name || ''} ${e.category || ''} ${e.description || ''}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [events, activeCategory, searchQuery]);

  useEffect(() => {
    setActiveIdx(0);
  }, [activeCategory, searchQuery]);

  const currentEvent = filteredEvents[activeIdx] || filteredEvents[0];

  const handlePrev = () => {
    if (filteredEvents.length <= 1) return;
    setActiveIdx((prev) => (prev === 0 ? filteredEvents.length - 1 : prev - 1));
  };

  const handleNext = () => {
    if (filteredEvents.length <= 1) return;
    setActiveIdx((prev) => (prev === filteredEvents.length - 1 ? 0 : prev + 1));
  };

  const handleResetFilters = () => {
    setActiveCategory('Semua');
    setSearchQuery('');
    setActiveIdx(0);
  };

  const handleShare = () => {
    const shareUrl = currentEvent
      ? `${window.location.origin}/event/${currentEvent.event_id}`
      : window.location.href;
    navigator.clipboard?.writeText(shareUrl).catch(() => {});
    setCopiedShare(true);
    setTimeout(() => setCopiedShare(false), 1800);
  };

  const toggleLike = (id, e) => {
    if (e) e.stopPropagation();
    setLikedMap((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const formatPrice = (p) => {
    if (p == null) return 'Segera Hadir';
    const num = Number(p);
    if (num === 0) return 'GRATIS';
    return new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      minimumFractionDigits: 0,
    }).format(num);
  };

  const formatDate = (dateStr) => {
    if (!dateStr) return 'Segera Diumumkan';
    const d = new Date(dateStr);
    return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
  };

  const handleBuyTicket = (eventId, e) => {
    if (e) e.stopPropagation();
    navigate(`/event/${eventId}`);
  };

  // Pointer/Touch Drag-to-Slide on 3D Viewport
  const handlePointerStart = (clientX) => {
    dragStartX.current = clientX;
  };

  const handlePointerEnd = (clientX) => {
    if (dragStartX.current == null || filteredEvents.length <= 1) {
      dragStartX.current = null;
      return;
    }
    const delta = dragStartX.current - clientX;
    if (delta > 45) handleNext();
    else if (delta < -45) handlePrev();
    dragStartX.current = null;
  };

  const hasActiveFilter = activeCategory !== 'Semua' || searchQuery.trim() !== '';

  return (
    <section className="es-stage-section" id="events">
      <div className="es-stage-frame">
        {/* Atmospheric Glass Mist */}
        <div className="es-stage-atmos" aria-hidden="true">
          <div className="es-atmos-glow es-atmos-glow-1" />
          <div className="es-atmos-glow es-atmos-glow-2" />
        </div>

        {/* Section Header */}
        <div className="es-stage-header">
          <span className="es-stage-pill">
            <FiCompass size={13} /> 3D Ticket Explorer
          </span>
          <h2 className="es-stage-title">
            Jelajahi Event <span className="gradient-text">Terbaik</span>
          </h2>
          <p className="es-stage-subtitle">
            Cari nama event, pilih tema favorit, lalu geser tiket 3D interaktif untuk memesan langsung.
          </p>
        </div>

        {/* TOP SPATIAL GLASS EXPLORER BAR (Reference #1) */}
        <div className="es-vision-bar">
          <div className="es-vision-group">
            <button
              type="button"
              className={`es-vision-circle ${!hasActiveFilter ? 'active' : ''}`}
              onClick={handleResetFilters}
              title="Tampilkan Semua Event"
              aria-label="Reset filter"
            >
              <FiGrid size={15} />
            </button>
            <button
              type="button"
              className="es-vision-circle"
              onClick={handlePrev}
              disabled={filteredEvents.length <= 1}
              title="Event Sebelumnya"
              aria-label="Event Sebelumnya"
            >
              <FiChevronLeft size={17} />
            </button>
            <button
              type="button"
              className="es-vision-circle"
              onClick={handleNext}
              disabled={filteredEvents.length <= 1}
              title="Event Selanjutnya"
              aria-label="Event Selanjutnya"
            >
              <FiChevronRight size={17} />
            </button>
          </div>

          {/* Center Spatial Search Input */}
          <div className="es-vision-search" onClick={() => searchInputRef.current?.focus()}>
            <FiSearch size={15} className="es-vision-search-icon" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama event, venue, atau EO..."
              aria-label="Cari event"
            />
            {searchQuery && (
              <button
                type="button"
                className="es-vision-clear"
                onClick={(e) => {
                  e.stopPropagation();
                  setSearchQuery('');
                }}
                aria-label="Hapus pencarian"
              >
                <FiX size={13} />
              </button>
            )}
          </div>

          <div className="es-vision-group">
            <button
              type="button"
              className="es-vision-circle"
              onClick={handleShare}
              title={copiedShare ? 'Link Disalin!' : 'Salin Link Event'}
              aria-label="Bagikan"
            >
              {copiedShare ? <FiCheck size={15} /> : <FiShare2 size={15} />}
            </button>
            <button
              type="button"
              className="es-vision-circle"
              onClick={() => currentEvent && setIsExpanded(true)}
              disabled={!currentEvent}
              title="Lihat Detail Tiket"
              aria-label="Detail Tiket"
            >
              <FiLayers size={15} />
            </button>
          </div>
        </div>

        {/* THEME / CATEGORY FILTER PILLS (Always Visible & Scrollable) */}
        <div className="es-cat-bar" role="tablist" aria-label="Filter tema event">
          {categories.map((cat) => (
            <button
              key={cat.key}
              type="button"
              role="tab"
              aria-selected={activeCategory === cat.key}
              className={`es-cat-pill ${activeCategory === cat.key ? 'active' : ''}`}
              onClick={() => setActiveCategory(cat.key)}
            >
              <span className="es-cat-emoji">{cat.icon}</span>
              <span>{cat.label}</span>
            </button>
          ))}
        </div>

        {/* STAGE VIEWPORT */}
        {loading ? (
          <div className="es-state-wrap">
            <div className="es-loading-spinner" />
            <h3 className="es-state-title">Memuat Tiket Event...</h3>
            <p className="es-state-subtitle">Mengambil jadwal event resmi langsung dari database.</p>
          </div>
        ) : filteredEvents.length === 0 ? (
          /* 3D Glass Ticket Empty / No-Match Preview */
          <div className="es-empty-3d-wrap">
            <div className="es-3d-viewport es-empty-viewport">
              <div className="es-ticket-card es-ticket-ghost es-ghost-left" aria-hidden="true">
                <div className="es-ticket-top">
                  <span className="es-ticket-eyebrow">EXCLUSIVE · MUSIK</span>
                  <h3 className="es-ticket-name">Live Festival</h3>
                  <p className="es-ticket-org">Official E-Ticket</p>
                </div>
                <div className="es-ticket-perf" />
                <div className="es-ticket-stub">
                  <div><label>VENUE</label><strong>Open Air Stage</strong></div>
                  <div className="align-right"><label>DATE</label><strong>Segera Hadir</strong></div>
                </div>
              </div>

              <div className="es-ticket-card es-ticket-empty-center is-active">
                <div className="es-ticket-top">
                  <span className="es-ticket-eyebrow">
                    {activeCategory !== 'Semua' ? `TEMA · ${activeCategory.toUpperCase()}` : 'OFFICIAL E-TICKET PORTAL'}
                  </span>
                  <h3 className="es-ticket-name">
                    {hasActiveFilter ? 'Event Tidak Ditemukan' : 'Belum Ada Event Aktif'}
                  </h3>
                  <p className="es-ticket-org">
                    {searchQuery.trim()
                      ? `Tidak ada hasil untuk "${searchQuery}"`
                      : activeCategory !== 'Semua'
                      ? `Belum ada event bertema ${activeCategory} saat ini`
                      : 'Event Organizer belum mempublikasikan event saat ini'}
                  </p>
                  <div className="es-empty-ticket-art">
                    <FiTag size={26} />
                    <span>{hasActiveFilter ? 'Coba kata kunci atau tema lain' : 'Siap Terbit Kapan Saja'}</span>
                  </div>
                </div>
                <div className="es-ticket-perf" />
                <div className="es-ticket-stub">
                  <div>
                    <label>PLATFORM</label>
                    <strong>L'OrdalTre.in</strong>
                  </div>
                  <div className="align-right">
                    <label>TEMA</label>
                    <strong>{activeCategory}</strong>
                  </div>
                  <div>
                    <label>FITUR</label>
                    <strong>QR Check-In</strong>
                  </div>
                  <div className="align-right">
                    <label>AKSES</label>
                    <strong>Real-Time</strong>
                  </div>
                </div>
              </div>

              <div className="es-ticket-card es-ticket-ghost es-ghost-right" aria-hidden="true">
                <div className="es-ticket-top">
                  <span className="es-ticket-eyebrow">EXCLUSIVE · SENI</span>
                  <h3 className="es-ticket-name">Creative Expo</h3>
                  <p className="es-ticket-org">Official E-Ticket</p>
                </div>
                <div className="es-ticket-perf" />
                <div className="es-ticket-stub">
                  <div><label>VENUE</label><strong>Main Hall</strong></div>
                  <div className="align-right"><label>DATE</label><strong>Segera Hadir</strong></div>
                </div>
              </div>
            </div>

            {/* Bottom VisionOS Dock even in Empty State */}
            <div className="es-vision-dock">
              <button type="button" className="es-dock-circle" disabled aria-label="Sebelumnya">
                <FiChevronLeft size={18} />
              </button>

              <div className="es-dock-main" onClick={hasActiveFilter ? handleResetFilters : () => navigate('/login')}>
                <div className="es-dock-thumb-fallback">
                  <FiTag size={20} />
                </div>
                <div className="es-dock-text">
                  <strong>{hasActiveFilter ? 'Reset Filter Pencarian' : 'Mulai Publikasikan Event'}</strong>
                  <span>
                    {hasActiveFilter
                      ? 'Klik untuk menampilkan semua tema & event'
                      : 'Masuk sebagai Event Organizer untuk menerbitkan e-ticket'}
                  </span>
                </div>
              </div>

              <button
                type="button"
                className="es-dock-circle primary"
                onClick={hasActiveFilter ? handleResetFilters : () => navigate('/login')}
                aria-label="Aksi"
              >
                <FiArrowUpRight size={17} />
              </button>
            </div>
          </div>
        ) : (
          /* 3D PERSPECTIVE COVERFLOW TICKET CAROUSEL */
          <>
            <div
              className="es-3d-viewport"
              onTouchStart={(e) => handlePointerStart(e.touches[0].clientX)}
              onTouchEnd={(e) => handlePointerEnd(e.changedTouches[0].clientX)}
              onMouseDown={(e) => handlePointerStart(e.clientX)}
              onMouseUp={(e) => handlePointerEnd(e.clientX)}
            >
              {filteredEvents.map((event, idx) => {
                const offset = idx - activeIdx;
                const absOffset = Math.abs(offset);

                let transformStyle = '';
                let opacityStyle = 1;
                let zIndexStyle = 20 - absOffset;
                let filterStyle = 'none';

                if (offset === 0) {
                  transformStyle = 'translateX(0%) translateZ(0px) rotateY(0deg) scale(1)';
                  opacityStyle = 1;
                } else if (offset === -1) {
                  transformStyle = 'translateX(-84%) translateZ(-130px) rotateY(24deg) scale(0.88)';
                  opacityStyle = 0.82;
                } else if (offset === 1) {
                  transformStyle = 'translateX(84%) translateZ(-130px) rotateY(-24deg) scale(0.88)';
                  opacityStyle = 0.82;
                } else if (offset === -2) {
                  transformStyle = 'translateX(-152%) translateZ(-260px) rotateY(36deg) scale(0.74)';
                  opacityStyle = 0.45;
                  filterStyle = 'blur(1.5px)';
                } else if (offset === 2) {
                  transformStyle = 'translateX(152%) translateZ(-260px) rotateY(-36deg) scale(0.74)';
                  opacityStyle = 0.45;
                  filterStyle = 'blur(1.5px)';
                } else {
                  transformStyle = `translateX(${offset * 85}%) translateZ(-420px) scale(0.55)`;
                  opacityStyle = 0;
                }

                const endRef = event.event_end_date || event.event_date;
                const isEnded = endRef ? new Date(endRef).getTime() < Date.now() : false;
                const ticketStatus = isEnded
                  ? 'Selesai'
                  : event.available_tickets != null
                  ? Number(event.available_tickets) > 0
                    ? `${event.available_tickets} Tersisa`
                    : 'Habis'
                  : 'Tersedia';

                const imageSrc =
                  event.event_images ||
                  'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=1200';

                return (
                  <article
                    key={event.event_id}
                    className={`es-ticket-card ${offset === 0 ? 'is-active' : ''}`}
                    style={{
                      transform: transformStyle,
                      opacity: opacityStyle,
                      zIndex: zIndexStyle,
                      filter: filterStyle,
                    }}
                    onClick={() => {
                      if (offset !== 0) setActiveIdx(idx);
                      else setIsExpanded(true);
                    }}
                  >
                    <div className="es-ticket-top">
                      <div className="es-ticket-top-actions">
                        <button
                          type="button"
                          className="es-ticket-mini-btn"
                          onClick={(e) => {
                            e.stopPropagation();
                            setActiveIdx(idx);
                            setIsExpanded(true);
                          }}
                          title="Detail Event"
                          aria-label="Detail Event"
                        >
                          <FiMaximize2 size={13} />
                        </button>
                        <span className="es-ticket-eyebrow">
                          {event.category ? `EXCLUSIVE · ${event.category.toUpperCase()}` : 'EXCLUSIVE ENTRY'}
                        </span>
                        <button
                          type="button"
                          className={`es-ticket-mini-btn ${likedMap[event.event_id] ? 'liked' : ''}`}
                          onClick={(e) => toggleLike(event.event_id, e)}
                          title="Simpan Favorit"
                          aria-label="Simpan Favorit"
                        >
                          <FiHeart size={13} fill={likedMap[event.event_id] ? 'currentColor' : 'none'} />
                        </button>
                      </div>

                      <h3 className="es-ticket-name">{event.event_name}</h3>
                      <p className="es-ticket-org">
                        {event.organizer_name || 'Official Event Organizer'}
                      </p>

                      <div className="es-ticket-visual">
                        <img
                          src={imageSrc}
                          alt={event.event_name}
                          loading="lazy"
                          draggable={false}
                          onError={(e) => {
                            e.target.src =
                              'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=1200';
                          }}
                        />
                        <div className="es-ticket-visual-fade" />
                      </div>
                    </div>

                    <div className="es-ticket-perf" />

                    <div className="es-ticket-stub">
                      <div>
                        <label>VENUE</label>
                        <strong>{event.venue_name || 'Lokasi Acara'}</strong>
                      </div>
                      <div className="align-right">
                        <label>DATE</label>
                        <strong>{formatDate(event.event_date)}</strong>
                      </div>
                      <div>
                        <label>HARGA</label>
                        <strong className="es-stub-price">{formatPrice(event.min_price)}</strong>
                      </div>
                      <div className="align-right">
                        <label>STATUS</label>
                        <strong className={isEnded ? 'es-stub-ended' : 'es-stub-live'}>
                          {ticketStatus}
                        </strong>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>

            {/* BOTTOM SPATIAL GLASS PREVIEW DOCK (Reference #2) */}
            {currentEvent && (
              <div className="es-vision-dock">
                <button
                  type="button"
                  className="es-dock-circle"
                  onClick={handlePrev}
                  disabled={filteredEvents.length <= 1}
                  aria-label="Event sebelumnya"
                >
                  <FiChevronLeft size={18} />
                </button>

                <div
                  className="es-dock-main"
                  onClick={() => setIsExpanded(true)}
                  title="Klik untuk melihat detail acara"
                >
                  <img
                    src={
                      currentEvent.event_images ||
                      'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=240'
                    }
                    alt={currentEvent.event_name}
                    className="es-dock-thumb-img"
                    onError={(e) => {
                      e.target.src =
                        'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=240';
                    }}
                  />
                  <div className="es-dock-text">
                    <strong>{currentEvent.event_name}</strong>
                    <span>
                      {currentEvent.venue_name || 'Venue Resmi'} · {formatDate(currentEvent.event_date)} · {formatPrice(currentEvent.min_price)}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  className={`es-dock-circle ${likedMap[currentEvent.event_id] ? 'liked' : ''}`}
                  onClick={(e) => toggleLike(currentEvent.event_id, e)}
                  aria-label="Simpan Favorit"
                >
                  <FiHeart size={16} fill={likedMap[currentEvent.event_id] ? 'currentColor' : 'none'} />
                </button>

                <button
                  type="button"
                  className="es-dock-circle"
                  onClick={handleNext}
                  disabled={filteredEvents.length <= 1}
                  aria-label="Event selanjutnya"
                >
                  <FiChevronRight size={18} />
                </button>
              </div>
            )}

            {/* Pagination Pill Dots */}
            {filteredEvents.length > 1 && (
              <div className="es-dots-bar">
                {filteredEvents.map((_, i) => (
                  <button
                    key={i}
                    type="button"
                    className={`es-dot ${i === activeIdx ? 'active' : ''}`}
                    onClick={() => setActiveIdx(i)}
                    aria-label={`Pilih event ${i + 1}`}
                  />
                ))}
              </div>
            )}
          </>
        )}
      </div>

      {/* Expanded Spatial Glass Event Detail Sheet */}
      {isExpanded && currentEvent && (() => {
        const curEndRef = currentEvent.event_end_date || currentEvent.event_date;
        const isCurrentEnded = curEndRef ? new Date(curEndRef).getTime() < Date.now() : false;
        const availLabel = isCurrentEnded
          ? 'Acara Selesai'
          : currentEvent.available_tickets != null
          ? Number(currentEvent.available_tickets) > 0
            ? `${currentEvent.available_tickets} Tiket Tersedia`
            : 'Tiket Habis'
          : 'Tersedia';

        return (
          <div className="es-expanded-modal-overlay" onClick={() => setIsExpanded(false)}>
            <div className="es-expanded-modal" onClick={(e) => e.stopPropagation()}>
              {/* Top Cinematic Hero Poster with Overlaid Title & Floating Glass Controls */}
              <div className="es-modal-hero-img">
                <img
                  src={
                    currentEvent.event_images ||
                    'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=1600'
                  }
                  alt={currentEvent.event_name}
                  onError={(e) => {
                    e.target.src =
                      'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=1600';
                  }}
                />
                <div className="es-modal-img-gradient" />

                {/* Floating Glass Top Actions */}
                <div className="es-modal-top-bar">
                  <div className="es-modal-top-badges">
                    <span className="es-modal-category-badge">{currentEvent.category || 'Event'}</span>
                    <span className={`es-modal-status-pill ${isCurrentEnded ? 'ended' : 'live'}`}>
                      <span className="es-modal-dot" />
                      {isCurrentEnded ? 'SELESAI' : 'LIVE TICKETING'}
                    </span>
                  </div>

                  <div className="es-modal-top-btns">
                    <button
                      type="button"
                      className={`es-modal-glass-ico ${likedMap[currentEvent.event_id] ? 'liked' : ''}`}
                      onClick={(e) => toggleLike(currentEvent.event_id, e)}
                      aria-label="Simpan Favorit"
                      title="Simpan Favorit"
                    >
                      <FiHeart size={15} fill={likedMap[currentEvent.event_id] ? 'currentColor' : 'none'} />
                    </button>
                    <button
                      type="button"
                      className="es-modal-glass-ico"
                      onClick={handleShare}
                      aria-label="Salin Link Event"
                      title={copiedShare ? 'Link Disalin!' : 'Salin Link Event'}
                    >
                      {copiedShare ? <FiCheck size={15} /> : <FiShare2 size={15} />}
                    </button>
                    <button
                      type="button"
                      className="es-modal-glass-ico"
                      onClick={() => setIsExpanded(false)}
                      aria-label="Tutup"
                    >
                      <FiX size={16} />
                    </button>
                  </div>
                </div>

                {/* Title & Organizer Overlaid on Poster Bottom */}
                <div className="es-modal-hero-text">
                  <h2 className="es-modal-title">{currentEvent.event_name}</h2>
                  <p className="es-modal-organizer">
                    Diselenggarakan oleh <strong>{currentEvent.organizer_name || 'Official Event Organizer'}</strong>
                  </p>
                </div>
              </div>

              {/* Ticket Perforation Divider */}
              <div className="es-modal-perf" aria-hidden="true" />

              {/* Body Content */}
              <div className="es-modal-content">
                {/* 3-Column Bento Info Strip */}
                <div className="es-modal-info-grid">
                  <div className="es-modal-info-card">
                    <div className="es-modal-info-ico"><FiCalendar size={16} /></div>
                    <div className="es-modal-info-txt">
                      <span className="lbl">WAKTU ACARA</span>
                      <span className="val">
                        {formatDate(currentEvent.event_date)}
                        {currentEvent.event_end_date ? ` – ${formatDate(currentEvent.event_end_date)}` : ''}
                      </span>
                    </div>
                  </div>

                  <div className="es-modal-info-card">
                    <div className="es-modal-info-ico"><FiMapPin size={16} /></div>
                    <div className="es-modal-info-txt">
                      <span className="lbl">LOKASI VENUE</span>
                      <span className="val">{currentEvent.venue_name || 'Venue Acara'}</span>
                    </div>
                  </div>

                  <div className="es-modal-info-card">
                    <div className="es-modal-info-ico"><FiTag size={16} /></div>
                    <div className="es-modal-info-txt">
                      <span className="lbl">KETERSEDIAAN</span>
                      <span className={`val ${isCurrentEnded ? 'ended' : 'live'}`}>{availLabel}</span>
                    </div>
                  </div>
                </div>

                {/* Editorial Description Card */}
                <div className="es-modal-description">
                  <h4>Tentang Event Ini</h4>
                  <p>{currentEvent.description || 'Pemesanan tiket resmi terverifikasi melalui portal L\'OrdalTre.in.'}</p>
                </div>

                {/* Trust Highlights */}
                <div className="es-modal-trust-row">
                  <span><FiCheck size={13} /> E-Ticket QR Resmi</span>
                  <span><FiCheck size={13} /> Pengiriman Email Instan</span>
                  <span><FiCheck size={13} /> Check-In Gate Cepat</span>
                </div>

                {/* Floating Glass Price & CTA Dock */}
                <div className="es-modal-footer">
                  <div className="es-modal-price-wrap">
                    <span className="lbl">HARGA MULAI DARI</span>
                    <span className="val-price">{formatPrice(currentEvent.min_price)}</span>
                  </div>
                  <button
                    type="button"
                    className="btn-primary es-modal-cta"
                    onClick={() => {
                      setIsExpanded(false);
                      navigate(`/event/${currentEvent.event_id}`);
                    }}
                  >
                    {isCurrentEnded ? (
                      <>Lihat Halaman Acara <FiArrowRight size={15} /></>
                    ) : (
                      <>Beli Tiket Sekarang <FiArrowRight size={15} /></>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </section>
  );
}
