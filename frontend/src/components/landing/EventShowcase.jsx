import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  FiChevronLeft, FiChevronRight, FiHeart, FiMaximize2,
  FiMapPin, FiCalendar, FiCompass, FiLock, FiArrowRight
} from 'react-icons/fi';
import api from '../../services/api';
import './EventShowcase.css';

const CATEGORY_ICONS = {
  'Semua': '🎪',
  'Musik': '🎵',
  'Perkopian': '☕',
  'Kebun': '🌿',
  'Seni': '🎨',
  'Kuliner': '🍳',
  'Teknologi': '💻',
  'Olahraga': '⚽',
  'Bisnis': '💼',
  'Edukasi': '📚'
};

export default function EventShowcase() {
  const navigate = useNavigate();
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeCategory, setActiveCategory] = useState('Semua');
  const [activeIdx, setActiveIdx] = useState(0);
  const [likedMap, setLikedMap] = useState({});
  const [isExpanded, setIsExpanded] = useState(false);
  const [touchStart, setTouchStart] = useState(0);

  // Fetch active public events from database on mount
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

  // Derive dynamic categories strictly from real events in database
  const categories = useMemo(() => {
    const cats = ['Semua'];
    events.forEach(e => {
      if (e.category && !cats.includes(e.category)) {
        cats.push(e.category);
      }
    });
    return cats.map(cat => ({
      key: cat,
      label: cat === 'Semua' ? 'Semua Event' : cat,
      icon: CATEGORY_ICONS[cat] || '🎪'
    }));
  }, [events]);

  // Filtered events based on active category
  const filteredEvents = useMemo(() => {
    if (activeCategory === 'Semua') return events;
    return events.filter(e => e.category === activeCategory);
  }, [events, activeCategory]);

  // Clamp active index when category changes
  useEffect(() => {
    setActiveIdx(0);
  }, [activeCategory]);

  const currentEvent = filteredEvents[activeIdx] || filteredEvents[0];

  const handlePrev = () => {
    if (filteredEvents.length <= 1) return;
    setActiveIdx(prev => (prev === 0 ? filteredEvents.length - 1 : prev - 1));
  };

  const handleNext = () => {
    if (filteredEvents.length <= 1) return;
    setActiveIdx(prev => (prev === filteredEvents.length - 1 ? 0 : prev + 1));
  };

  const toggleLike = (id, e) => {
    if (e) e.stopPropagation();
    setLikedMap(prev => ({ ...prev, [id]: !prev[id] }));
  };

  const formatPrice = (p) => {
    if (p == null) return 'Segera Hadir';
    const num = Number(p);
    if (num === 0) return 'GRATIS';
    return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(num);
  };

  const formatDate = (dateStr) => {
    if (!dateStr) return 'Segera Diumumkan';
    const d = new Date(dateStr);
    return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
  };

  const handleBuyTicket = (eventId, e) => {
    if (e) e.stopPropagation();
    navigate(`/event/${eventId}`);
  };

  // Touch Swipe for Mobile
  const handleTouchStart = (e) => setTouchStart(e.touches[0].clientX);
  const handleTouchEnd = (e) => {
    if (filteredEvents.length <= 1) return;
    const touchEnd = e.changedTouches[0].clientX;
    if (touchStart - touchEnd > 50) handleNext();
    if (touchEnd - touchStart > 50) handlePrev();
  };

  return (
    <section className="es-cinematic-section" id="events">
      <div className="container">
        {/* Section Title */}
        <div className="section-header">
          <span className="section-badge">
            <FiCompass size={14} /> 3D Event Explorer
          </span>
          <h2 className="section-title">
            Jelajahi Event <span className="gradient-text">Terbaik</span>
          </h2>
          <p className="section-subtitle">
            Pengalaman eksplorasi event interaktif dengan tiket resmi langsung dari database penyelenggara.
          </p>
        </div>

        {/* Categories Bar (Only shown if there are real categories from DB) */}
        {!loading && categories.length > 1 && (
          <div className="es-cat-bar">
            {categories.map(cat => (
              <button
                key={cat.key}
                className={`es-cat-pill ${activeCategory === cat.key ? 'active' : ''}`}
                onClick={() => setActiveCategory(cat.key)}
              >
                <span className="es-cat-emoji">{cat.icon}</span>
                <span>{cat.label}</span>
              </button>
            ))}
          </div>
        )}

        {/* 3D Glass Stage Window */}
        <div className="es-3d-stage-window glass-card-strong">
          {/* Mock Browser Header Bar */}
          <div className="es-browser-bar">
            <div className="es-browser-dots">
              <span className="dot red" />
              <span className="dot yellow" />
              <span className="dot green" />
            </div>

            <div className="es-url-bar">
              <FiLock size={12} className="es-lock-icon" />
              <span className="es-url-text">
                lordaltren.in / explore {currentEvent?.category ? `/ ${currentEvent.category.toLowerCase()}` : ''}
              </span>
            </div>

            <div className="es-browser-actions">
              <span className="es-counter-badge">
                {filteredEvents.length > 0 ? `${activeIdx + 1} / ${filteredEvents.length}` : '0 / 0'}
              </span>
            </div>
          </div>

          {/* Loading State */}
          {loading ? (
            <div className="es-state-wrap">
              <div className="es-loading-spinner" />
              <h3 className="es-state-title">Memuat Event...</h3>
              <p className="es-state-subtitle">Mengambil jadwal event resmi langsung dari database.</p>
            </div>
          ) : filteredEvents.length === 0 ? (
            /* Empty State */
            <div className="es-state-wrap">
              <div className="es-empty-icon">
                <FiCalendar size={32} />
              </div>
              <h3 className="es-state-title">Belum ada event yang tersedia</h3>
              <p className="es-state-subtitle">
                {activeCategory !== 'Semua'
                  ? `Tidak ada event aktif pada kategori "${activeCategory}".`
                  : 'Event Organizer belum mempublikasikan event saat ini. Pantau terus halaman ini untuk event terbaru!'}
              </p>
              {activeCategory !== 'Semua' && (
                <button className="es-btn-reset-cat" onClick={() => setActiveCategory('Semua')}>
                  Tampilkan Semua Kategori
                </button>
              )}
            </div>
          ) : (
            /* 3D Cards Stack Container */
            <>
              <div
                className="es-3d-cards-viewport"
                onTouchStart={handleTouchStart}
                onTouchEnd={handleTouchEnd}
              >
                {filteredEvents.map((event, idx) => {
                  const offset = idx - activeIdx;
                  const absOffset = Math.abs(offset);

                  let transformStyle = '';
                  let opacityStyle = 1;
                  let zIndexStyle = 10 - absOffset;
                  let filterStyle = 'none';

                  if (offset === 0) {
                    // Active Center Card
                    transformStyle = 'perspective(1200px) translateZ(0px) rotateY(0deg) scale(1)';
                    opacityStyle = 1;
                  } else if (offset === -1) {
                    transformStyle = 'perspective(1200px) translateX(-65%) translateZ(-150px) rotateY(25deg) scale(0.85)';
                    opacityStyle = 0.7;
                    filterStyle = 'blur(1px)';
                  } else if (offset === 1) {
                    transformStyle = 'perspective(1200px) translateX(65%) translateZ(-150px) rotateY(-25deg) scale(0.85)';
                    opacityStyle = 0.7;
                    filterStyle = 'blur(1px)';
                  } else if (offset === -2) {
                    transformStyle = 'perspective(1200px) translateX(-110%) translateZ(-300px) rotateY(38deg) scale(0.7)';
                    opacityStyle = 0.35;
                    filterStyle = 'blur(3px)';
                  } else if (offset === 2) {
                    transformStyle = 'perspective(1200px) translateX(110%) translateZ(-300px) rotateY(-38deg) scale(0.7)';
                    opacityStyle = 0.35;
                    filterStyle = 'blur(3px)';
                  } else {
                    transformStyle = `perspective(1200px) translateX(${offset * 70}%) translateZ(-500px) scale(0.5)`;
                    opacityStyle = 0;
                  }

                  const isEnded = event.event_date ? new Date(event.event_date).getTime() < Date.now() : false;

                  const ticketBadge = isEnded
                    ? 'Acara Selesai'
                    : event.available_tickets != null
                    ? (Number(event.available_tickets) > 0 ? `${event.available_tickets} tiket tersisa` : 'Tiket Habis')
                    : 'Tiket Segera Hadir';

                  const imageSrc = event.event_images || 'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=1600';

                  return (
                    <div
                      key={event.event_id}
                      className={`es-3d-card ${offset === 0 ? 'is-active' : ''}`}
                      style={{
                        transform: transformStyle,
                        opacity: opacityStyle,
                        zIndex: zIndexStyle,
                        filter: filterStyle,
                        cursor: offset === 0 ? 'default' : 'pointer'
                      }}
                      onClick={() => {
                        if (offset !== 0) setActiveIdx(idx);
                      }}
                    >
                      {/* Background Image */}
                      <img
                        src={imageSrc}
                        alt={event.event_name}
                        className="es-card-bg-img"
                        loading="lazy"
                        onError={(e) => {
                          e.target.src = 'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=1600';
                        }}
                      />
                      <div className="es-card-glass-overlay" />
                      <div className="es-card-border-glow" />

                      {/* Card Header Actions */}
                      <div className="es-card-header-actions">
                        <button
                          className="es-card-glass-btn"
                          onClick={(e) => { e.stopPropagation(); setIsExpanded(true); }}
                          title="Lihat Detail Acara"
                        >
                          <FiMaximize2 size={14} />
                          <span>Detail</span>
                        </button>

                        <div className="es-card-header-right">
                          <button
                            className={`es-card-glass-btn circle ${likedMap[event.event_id] ? 'liked' : ''}`}
                            onClick={(e) => toggleLike(event.event_id, e)}
                            title="Simpan Favorit"
                          >
                            <FiHeart size={14} fill={likedMap[event.event_id] ? 'currentColor' : 'none'} />
                          </button>
                        </div>
                      </div>

                      {/* Card Body Info */}
                      <div className="es-card-content">
                        <div className="es-card-tags">
                          <span className="es-tag-category">{event.category || 'Event'}</span>
                          <span
                            className="es-tag-tickets"
                            style={isEnded ? { background: 'rgba(239, 68, 68, 0.25)', color: '#f87171', borderColor: 'rgba(239, 68, 68, 0.4)' } : {}}
                          >
                            {ticketBadge}
                          </span>
                        </div>

                        <h3 className="es-card-title">{event.event_name}</h3>

                        <p className="es-card-desc">
                          {event.description || 'Pemesanan tiket resmi terverifikasi melalui portal L`Ordaltree.in.'}
                        </p>

                        <div className="es-card-geo-info">
                          <div className="es-geo-item">
                            <FiMapPin size={14} className="es-gold-icon" />
                            <span>{event.venue_name || 'Lokasi Acara'}</span>
                          </div>
                          {event.venue_coordinates && (
                            <div className="es-geo-item coords">
                              <FiCompass size={13} />
                              <span>{event.venue_coordinates}</span>
                            </div>
                          )}
                        </div>

                        {/* Footer Row */}
                        <div className="es-card-footer">
                          <div className="es-price-box">
                            <span className="es-price-sub">MULAI DARI</span>
                            <span className="es-price-val">{formatPrice(event.min_price)}</span>
                          </div>

                          <button
                            className="btn-primary es-buy-btn"
                            style={isEnded ? { background: 'rgba(100, 116, 139, 0.35)', borderColor: 'rgba(148, 163, 184, 0.3)', color: '#cbd5e1' } : {}}
                            onClick={(e) => handleBuyTicket(event.event_id, e)}
                          >
                            {isEnded ? 'Lihat Acara' : <>Beli Tiket <FiArrowRight size={14} style={{ marginLeft: '4px' }} /></>}
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Floating Glass Control Dock Bar */}
              {currentEvent && (
                <div className="es-floating-dock glass-card">
                  {filteredEvents.length > 1 && (
                    <button className="es-dock-nav-btn" onClick={handlePrev} aria-label="Previous event">
                      <FiChevronLeft size={20} />
                    </button>
                  )}

                  <div className="es-dock-preview" onClick={() => setIsExpanded(true)}>
                    <img
                      src={currentEvent.event_images || 'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=200'}
                      alt={currentEvent.event_name}
                      className="es-dock-thumb"
                      onError={(e) => {
                        e.target.src = 'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=200';
                      }}
                    />
                    <div className="es-dock-info">
                      <span className="es-dock-title">{currentEvent.event_name}</span>
                      <span className="es-dock-sub">
                        {currentEvent.venue_name} · {formatDate(currentEvent.event_date)}
                      </span>
                    </div>
                    <button
                      className={`es-dock-like-btn ${likedMap[currentEvent.event_id] ? 'liked' : ''}`}
                      onClick={(e) => toggleLike(currentEvent.event_id, e)}
                    >
                      <FiHeart size={16} fill={likedMap[currentEvent.event_id] ? 'currentColor' : 'none'} />
                    </button>
                  </div>

                  {filteredEvents.length > 1 && (
                    <button className="es-dock-nav-btn" onClick={handleNext} aria-label="Next event">
                      <FiChevronRight size={20} />
                    </button>
                  )}
                </div>
              )}

              {/* Pagination Indicators Dots */}
              {filteredEvents.length > 1 && (
                <div className="es-dots-bar">
                  {filteredEvents.map((_, i) => (
                    <button
                      key={i}
                      className={`es-dot ${i === activeIdx ? 'active' : ''}`}
                      onClick={() => setActiveIdx(i)}
                      aria-label={`Go to item ${i + 1}`}
                    />
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Expanded Modal Overlay */}
      {isExpanded && currentEvent && (
        <div className="es-expanded-modal-overlay" onClick={() => setIsExpanded(false)}>
          <div className="es-expanded-modal glass-card-strong" onClick={e => e.stopPropagation()}>
            <button className="es-modal-close-btn" onClick={() => setIsExpanded(false)}>✕</button>

            <div className="es-modal-hero-img">
              <img
                src={currentEvent.event_images || 'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=1600'}
                alt={currentEvent.event_name}
                onError={(e) => {
                  e.target.src = 'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=1600';
                }}
              />
              <div className="es-modal-img-gradient" />
              <span className="es-modal-category-badge">{currentEvent.category || 'Event'}</span>
            </div>

            <div className="es-modal-content">
              <h2 className="es-modal-title">{currentEvent.event_name}</h2>
              <p className="es-modal-organizer">
                Diselenggarakan oleh: <strong>{currentEvent.organizer_name || 'Budi Event Organizer'}</strong>
              </p>

              <div className="es-modal-info-grid">
                <div className="es-modal-info-card">
                  <FiCalendar size={18} className="es-gold-icon" />
                  <div>
                    <span className="lbl">WAKTU</span>
                    <span className="val">{formatDate(currentEvent.event_date)}</span>
                  </div>
                </div>

                <div className="es-modal-info-card">
                  <FiMapPin size={18} className="es-gold-icon" />
                  <div>
                    <span className="lbl">LOKASI</span>
                    <span className="val">{currentEvent.venue_name || 'Venue Acara'}</span>
                  </div>
                </div>
              </div>

              <div className="es-modal-description">
                <h4>Tentang Event Ini</h4>
                <p>{currentEvent.description || 'Pemesanan tiket resmi terverifikasi.'}</p>
              </div>

              <div className="es-modal-footer">
                <div>
                  <span className="lbl">HARGA TIKET</span>
                  <span className="val-price">{formatPrice(currentEvent.min_price)}</span>
                </div>
                {(() => {
                  const isCurrentEnded = currentEvent.event_date ? new Date(currentEvent.event_date).getTime() < Date.now() : false;
                  return (
                    <button
                      className="btn-primary"
                      style={isCurrentEnded ? { background: 'rgba(100, 116, 139, 0.35)', borderColor: 'rgba(148, 163, 184, 0.3)', color: '#cbd5e1' } : {}}
                      onClick={() => {
                        setIsExpanded(false);
                        navigate(`/event/${currentEvent.event_id}`);
                      }}
                    >
                      {isCurrentEnded ? 'Lihat Halaman Acara' : <>Beli Tiket Sekarang <FiArrowRight size={16} /></>}
                    </button>
                  );
                })()}
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
