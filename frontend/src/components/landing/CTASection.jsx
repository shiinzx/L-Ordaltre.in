import { FiArrowRight } from 'react-icons/fi';
import './CTASection.css';

export default function CTASection() {
  const scrollToHome = () => document.getElementById('home')?.scrollIntoView({ behavior: 'smooth' });

  return (
    <section className="cta-section">
      <div className="container">
        <div className="cta-card-cinematic">
          <div className="cta-ambient-orbs">
            <div className="cta-orb cta-orb-1" />
            <div className="cta-orb cta-orb-2" />
          </div>

          <div className="cta-content">
            <h2 className="cta-title">
              Siap Memulai Event <br />
              <span className="gradient-text">Pertamamu?</span>
            </h2>
            <p className="cta-desc">
              Bergabung dengan ratusan Event Organizer yang sudah mempercayakan platform ticketing mereka kepada L'OrdalTre.in. Daftar sekarang dan mulai dalam hitungan menit.
            </p>

            <div className="cta-actions">
              <button className="btn-primary cta-main-btn" onClick={scrollToHome}>
                Mulai Booking Sekarang <FiArrowRight size={16} />
              </button>
              <a href="https://wa.me/6287818475075" target="_blank" rel="noopener noreferrer" className="btn-secondary cta-wa-btn">
                Chat via WhatsApp
              </a>
            </div>

            <div className="cta-trust-bar">
              <span>🔒 Data Terenkripsi SSL</span>
              <span>⚡ Setup 5 Menit</span>
              <span>💰 Biaya Transparan</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
