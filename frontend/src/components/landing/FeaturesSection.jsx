import { useState, useEffect, useRef } from 'react';
import { FiGlobe, FiSmartphone, FiShield, FiZap, FiBarChart2, FiRefreshCw, FiArrowUpRight } from 'react-icons/fi';
import './FeaturesSection.css';

const FEATURES = [
  {
    icon: FiGlobe,
    title: 'Subdomain Khusus',
    desc: 'Dapatkan subdomain khusus seperti namamu.lordaltren.in untuk branding event profesional.',
    accent: '#5eadb6',
  },
  {
    icon: FiSmartphone,
    title: 'Scanner App Mobile',
    desc: 'Aplikasi Flutter untuk staf lapangan dengan dual-mode validation: online & offline dengan delta sync.',
    accent: '#8b9cf7',
  },
  {
    icon: FiShield,
    title: 'Proteksi Otomatis',
    desc: 'Auto-block deposit habis & auto-expired rental menjaga keamanan transaksi secara real-time.',
    accent: '#6bc9a0',
  },
  {
    icon: FiZap,
    title: 'E-Ticket Interaktif',
    desc: 'QR Code unik, tombol WhatsApp group, Google Maps venue, dan deep-link transportasi online.',
    accent: '#7db4e0',
  },
  {
    icon: FiBarChart2,
    title: 'Dashboard Real-time',
    desc: 'Pantau penjualan tiket, revenue, check-in, dan saldo deposit dalam satu dashboard lengkap.',
    accent: '#a78bdf',
  },
  {
    icon: FiRefreshCw,
    title: 'Sistem Refund Otomatis',
    desc: 'Atur aturan refund (H-X hari, % pemotongan) dan biarkan sistem menghitung secara otomatis.',
    accent: '#5ec4d4',
  },
];

export default function FeaturesSection() {
  const [visibleCards, setVisibleCards] = useState(new Set());
  const sectionRef = useRef(null);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach(entry => {
          if (entry.isIntersecting) {
            const index = entry.target.getAttribute('data-index');
            setVisibleCards(prev => new Set([...prev, index]));
          }
        });
      },
      { threshold: 0.15 }
    );

    const cards = sectionRef.current?.querySelectorAll('.feat-card-cinematic');
    cards?.forEach(card => observer.observe(card));

    return () => observer.disconnect();
  }, []);

  return (
    <section className="features-section" id="features" ref={sectionRef}>
      <div className="container">
        <div className="section-header">
          <span className="section-badge">✨ FITUR PLATFORM</span>
          <h2 className="section-title">
            Ekosistem Ticketing <br />
            <span className="gradient-text">Terintegrasi LENGKAP</span>
          </h2>
          <p className="section-subtitle">
            Dari pembuatan event hingga check-in lapangan, semua tercover dalam ekosistem L'OrdalTre.in
          </p>
        </div>

        <div className="feat-grid">
          {FEATURES.map((feat, i) => (
            <div
              key={i}
              className={`feat-card-cinematic glass-card ${visibleCards.has(String(i)) ? 'visible' : ''}`}
              data-index={i}
              style={{ '--accent': feat.accent, '--delay': `${i * 0.1}s` }}
            >
              <div className="feat-card-top-row">
                <div className="feat-icon-badge">
                  <feat.icon size={22} />
                </div>
                <span className="feat-bento-arrow" aria-hidden="true">
                  <FiArrowUpRight size={15} />
                </span>
              </div>
              <h3 className="feat-card-title">{feat.title}</h3>
              <p className="feat-card-desc">{feat.desc}</p>
              <div className="feat-hover-glow" />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
