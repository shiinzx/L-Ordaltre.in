import { useNavigate } from 'react-router-dom';
import { FiMapPin, FiCalendar, FiTag, FiArrowRight } from 'react-icons/fi';
import './EventCard.css';

const CATEGORY_COLORS = {
  'Perkopian': '#d97706',
  'Musik': '#ec4899',
  'Kebun': '#22c55e',
  'Seni': '#a78bfa',
  'Kuliner': '#f97316',
  'Olahraga': '#3b82f6',
  'Teknologi': '#06b6d4',
  'Umum': '#94a3b8',
};

export default function EventCard({ event, isCenter }) {
  const navigate = useNavigate();

  const formatPrice = (price) => {
    if (price == null) return 'Segera Hadir';
    const num = Number(price);
    if (num === 0) return 'GRATIS';
    return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(num);
  };

  const formatDate = (dateStr) => {
    if (!dateStr) return 'Segera Diumumkan';
    const date = new Date(dateStr);
    return date.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
  };

  const catColor = CATEGORY_COLORS[event.category] || CATEGORY_COLORS['Umum'];

  const isEnded = event.event_date ? new Date(event.event_date).getTime() < Date.now() : false;

  const ticketBadge = isEnded
    ? 'Acara Selesai'
    : event.available_tickets != null
    ? (Number(event.available_tickets) > 0 ? `${event.available_tickets} tiket tersisa` : 'Tiket Habis')
    : 'Tiket Segera Hadir';

  const handleClick = () => {
    if (event.event_id) {
      navigate(`/event/${event.event_id}`);
    }
  };

  return (
    <div
      className={`event-card glass-card-strong ${isCenter ? 'event-card-center' : ''}`}
      onClick={handleClick}
      style={{ cursor: 'pointer' }}
    >
      {/* Image */}
      <div className="ec-image-wrapper">
        <img
          src={event.event_images || 'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=800'}
          alt={event.event_name}
          className="ec-image"
          loading="lazy"
          onError={(e) => {
            e.target.src = 'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=800';
          }}
        />
        <div className="ec-image-overlay" />
        
        {/* Category Badge */}
        <span className="ec-category" style={{ '--cat-clr': catColor }}>
          <FiTag size={12} />
          {event.category || 'Event'}
        </span>

        {/* Ticket Count */}
        <span
          className="ec-tickets"
          style={isEnded ? { background: 'rgba(239, 68, 68, 0.25)', color: '#f87171', borderColor: 'rgba(239, 68, 68, 0.4)' } : {}}
        >
          {ticketBadge}
        </span>
      </div>

      {/* Content */}
      <div className="ec-content">
        <h3 className="ec-title">{event.event_name}</h3>
        
        <p className="ec-description">
          {event.description || 'Pemesanan tiket resmi terverifikasi.'}
        </p>

        <div className="ec-meta">
          <div className="ec-meta-item">
            <FiCalendar size={14} />
            <span>{formatDate(event.event_date)}</span>
          </div>
          <div className="ec-meta-item">
            <FiMapPin size={14} />
            <span>{event.venue_name || 'Lokasi Acara'}</span>
          </div>
        </div>

        <div className="ec-footer">
          <div className="ec-price">
            <span className="ec-price-label">Mulai dari</span>
            <span className="ec-price-value">{formatPrice(event.min_price)}</span>
          </div>
          <button
            className="ec-btn btn-primary"
            style={isEnded ? { background: 'rgba(100, 116, 139, 0.35)', borderColor: 'rgba(148, 163, 184, 0.3)', color: '#cbd5e1' } : {}}
            onClick={(e) => {
              e.stopPropagation();
              handleClick();
            }}
          >
            {isEnded ? 'Lihat Acara' : <>Beli Tiket <FiArrowRight size={13} style={{ marginLeft: '4px' }} /></>}
          </button>
        </div>
      </div>
    </div>
  );
}
