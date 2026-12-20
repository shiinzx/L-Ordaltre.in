import { useState, useMemo } from 'react';
import { FiChevronLeft, FiChevronRight, FiCalendar, FiClock, FiArrowRight, FiArrowUpRight } from 'react-icons/fi';
import './CalendarWidget.css';

const MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const DAYS = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
const PRICE_PER_DAY = 50000;

export default function CalendarWidget({ compact = false, onContinue }) {
  const today = new Date();
  const [currentMonth, setCurrentMonth] = useState(today.getMonth());
  const [currentYear, setCurrentYear] = useState(today.getFullYear());
  const [startDate, setStartDate] = useState(null);
  const [endDate, setEndDate] = useState(null);
  const [hoveredDate, setHoveredDate] = useState(null);

  const daysInMonth = useMemo(() => new Date(currentYear, currentMonth + 1, 0).getDate(), [currentMonth, currentYear]);
  const firstDayOfMonth = useMemo(() => new Date(currentYear, currentMonth, 1).getDay(), [currentMonth, currentYear]);

  const prevMonth = () => {
    if (currentMonth === 0) { setCurrentMonth(11); setCurrentYear(y => y - 1); }
    else { setCurrentMonth(m => m - 1); }
  };

  const nextMonth = () => {
    if (currentMonth === 11) { setCurrentMonth(0); setCurrentYear(y => y + 1); }
    else { setCurrentMonth(m => m + 1); }
  };

  const handleDateClick = (day) => {
    const clickedDate = new Date(currentYear, currentMonth, day);
    if (clickedDate < new Date(today.getFullYear(), today.getMonth(), today.getDate())) return;

    if (!startDate || (startDate && endDate)) {
      setStartDate(clickedDate);
      setEndDate(null);
    } else {
      if (clickedDate < startDate) { setStartDate(clickedDate); }
      else { setEndDate(clickedDate); }
    }
  };

  const isInRange = (day) => {
    const date = new Date(currentYear, currentMonth, day);
    const end = endDate || hoveredDate;
    if (startDate && end) {
      const min = startDate < end ? startDate : end;
      const max = startDate < end ? end : startDate;
      return date > min && date < max;
    }
    return false;
  };

  const isStart = (day) => startDate && new Date(currentYear, currentMonth, day).toDateString() === startDate.toDateString();
  const isEnd = (day) => endDate && new Date(currentYear, currentMonth, day).toDateString() === endDate.toDateString();
  const isPast = (day) => new Date(currentYear, currentMonth, day) < new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const isToday = (day) => day === today.getDate() && currentMonth === today.getMonth() && currentYear === today.getFullYear();

  const duration = startDate && endDate ? Math.ceil((endDate - startDate) / (1000 * 60 * 60 * 24)) : 0;
  const totalCost = duration * PRICE_PER_DAY;

  const formatDate = (date) => date ? `${date.getDate()} ${MONTHS[date.getMonth()].substring(0, 3)}` : '—';
  const formatCurrency = (num) => new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(num);

  return (
    <div className={`cw-container glass-card-strong ${compact ? 'cw-compact' : ''}`}>
      <div className="cw-ambient-glow" />

      {/* Header */}
      <div className="cw-header">
        <div>
          <div className="cw-badge">
            <FiCalendar size={13} />
            <span>Kalkulator Rental</span>
          </div>
          <h3 className="cw-title">Tentukan Durasi Sewa</h3>
        </div>
        {compact && (
          <button
            type="button"
            className="cw-corner-arrow"
            onClick={() => onContinue?.()}
            aria-label="Lihat Paket & Harga"
            title="Lihat Paket & Harga"
          >
            <FiArrowUpRight size={17} />
          </button>
        )}
      </div>

      {/* Month Navigation */}
      <div className="cw-nav">
        <button onClick={prevMonth} className="cw-nav-btn" aria-label="Month Prev"><FiChevronLeft size={16} /></button>
        <span className="cw-month">{MONTHS[currentMonth]} {currentYear}</span>
        <button onClick={nextMonth} className="cw-nav-btn" aria-label="Month Next"><FiChevronRight size={16} /></button>
      </div>

      {/* Days Grid */}
      <div className="cw-grid cw-days-row">
        {DAYS.map(d => <div key={d} className="cw-day-name">{d}</div>)}
      </div>

      <div className="cw-grid cw-dates-grid">
        {Array.from({ length: firstDayOfMonth }).map((_, i) => (
          <div key={`emp-${i}`} className="cw-date-cell cw-empty" />
        ))}
        {Array.from({ length: daysInMonth }).map((_, i) => {
          const day = i + 1;
          const past = isPast(day);
          return (
            <button
              key={day}
              className={`cw-date-cell ${past ? 'cw-past' : ''} ${isStart(day) ? 'cw-start' : ''} ${isEnd(day) ? 'cw-end' : ''} ${isInRange(day) ? 'cw-range' : ''} ${isToday(day) ? 'cw-today' : ''}`}
              onClick={() => !past && handleDateClick(day)}
              onMouseEnter={() => !past && startDate && !endDate && setHoveredDate(new Date(currentYear, currentMonth, day))}
              onMouseLeave={() => setHoveredDate(null)}
              disabled={past}
            >
              <span>{day}</span>
            </button>
          );
        })}
      </div>

      {/* Summary */}
      <div className="cw-footer">
        <div className="cw-selection-bar">
          <div className="cw-sel-box">
            <span className="cw-sel-lbl">MULAI</span>
            <span className="cw-sel-val">{formatDate(startDate)}</span>
          </div>
          <div className="cw-sel-line" />
          <div className="cw-sel-box">
            <span className="cw-sel-lbl">SELESAI</span>
            <span className="cw-sel-val">{formatDate(endDate)}</span>
          </div>
        </div>

        {duration > 0 && (
          <div className="cw-cost-box animate-fadeIn">
            <div className="cw-cost-row">
              <span><FiClock size={13} /> {duration} Hari Rental</span>
              <span className="cw-cost-total">{formatCurrency(totalCost)}</span>
            </div>
          </div>
        )}

        <button
          type="button"
          className="btn-primary cw-submit-btn"
          disabled={!startDate || !endDate}
          onClick={() => onContinue?.()}
        >
          {startDate && endDate ? <>Lanjutkan Booking <FiArrowRight size={15} /></> : 'Pilih Tanggal Mulai & Selesai'}
        </button>
      </div>
    </div>
  );
}
