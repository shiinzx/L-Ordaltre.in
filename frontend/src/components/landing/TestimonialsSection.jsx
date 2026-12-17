import { useState, useEffect } from 'react';
import { FiStar, FiChevronLeft, FiChevronRight } from 'react-icons/fi';
import './TestimonialsSection.css';

const TESTIMONIALS = [
  {
    name: 'Budi Santoso',
    role: 'Event Organizer, KopiKita',
    text: 'Platform ini benar-benar mengubah cara kami mengelola event. Dari penjualan tiket hingga check-in, semuanya seamless. Subdomain khusus bikin branding kami makin profesional!',
    rating: 5,
    avatar: 'B',
  },
  {
    name: 'Necut Gomblong',
    role: 'Founder, 2epNako',
    text: 'Scanner app-nya luar biasa! Staf kami bisa check-in bahkan di basement yang tidak ada sinyal. Delta sync-nya bekerja sempurna. Revenue naik 40% sejak pakai L\'OrdalTre.in.',
    rating: 5,
    avatar: 'N',
  },
  {
    name: 'Putri Cibeber',
    role: 'CEO, TahuBulat.',
    text: 'Deposit system dan auto-block feature-nya cerdas banget. Kami tidak perlu khawatir soal billing. Top-up mudah, transparan, dan real-time.',
    rating: 5,
    avatar: 'P',
  },
  {
    name: 'Resna Cugenang',
    role: 'Manager, CilokCihuy ID',
    text: 'E-Ticket interaktif dengan QR code, WhatsApp group link, dan Google Maps venue — peserta kami jadi lebih mudah akses semua info. Sangat recommended!',
    rating: 5,
    avatar: 'R',
  },
];

export default function TestimonialsSection() {
  const [current, setCurrent] = useState(0);

  const prev = () => setCurrent(c => (c === 0 ? TESTIMONIALS.length - 1 : c - 1));
  const next = () => setCurrent(c => (c === TESTIMONIALS.length - 1 ? 0 : c + 1));

  useEffect(() => {
    const timer = setInterval(() => next(), 5000);
    return () => clearInterval(timer);
  }, [current]);

  return (
    <section className="testimonials-section" id="testimonials">
      <div className="container">
        <div className="section-header">
          <span className="section-badge">💬 TESTIMONIAL</span>
          <h2 className="section-title">
            Dipercaya oleh <span className="gradient-text">Event Organizer</span>
          </h2>
        </div>

        <div className="testi-carousel">
          <button className="testi-nav-btn prev" onClick={prev} aria-label="Previous"><FiChevronLeft size={20} /></button>

          <div className="testi-stage">
            {TESTIMONIALS.map((t, i) => (
              <div
                key={i}
                className={`testi-card-cinematic glass-card-strong ${i === current ? 'active' : ''}`}
                style={{
                  transform: `translateX(${(i - current) * 110}%) scale(${i === current ? 1 : 0.85})`,
                  opacity: Math.abs(i - current) > 1 ? 0 : i === current ? 1 : 0.35,
                  zIndex: i === current ? 10 : 5,
                  filter: i !== current ? 'blur(3px)' : 'none',
                }}
              >
                <div className="testi-stars">
                  {Array.from({ length: t.rating }).map((_, j) => (
                    <FiStar key={j} size={16} fill="#5eadb6" color="#5eadb6" />
                  ))}
                </div>
                <p className="testi-text">"{t.text}"</p>
                <div className="testi-author-row">
                  <div className="testi-avatar">{t.avatar}</div>
                  <div>
                    <span className="testi-author-name">{t.name}</span>
                    <span className="testi-author-role">{t.role}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <button className="testi-nav-btn next" onClick={next} aria-label="Next"><FiChevronRight size={20} /></button>
        </div>

        <div className="testi-dots">
          {TESTIMONIALS.map((_, i) => (
            <button key={i} className={`testi-dot ${i === current ? 'active' : ''}`} onClick={() => setCurrent(i)} aria-label={`Go to slide ${i + 1}`} />
          ))}
        </div>
      </div>
    </section>
  );
}
