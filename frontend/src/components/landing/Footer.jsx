import { useState } from 'react';
import { FiMail, FiPhone, FiMapPin, FiInstagram, FiTwitter, FiYoutube, FiSend, FiHeart } from 'react-icons/fi';
import './Footer.css';

export default function Footer() {
  const [email, setEmail] = useState('');
  const [subscribed, setSubscribed] = useState(false);

  const handleSubscribe = (e) => {
    e.preventDefault();
    if (email.includes('@')) {
      setSubscribed(true);
      setEmail('');
      setTimeout(() => setSubscribed(false), 3000);
    }
  };

  return (
    <footer className="footer" id="contact">
      <div className="container">
        {/* Newsletter */}
        <div className="footer-newsletter glass-card-strong">
          <div className="fn-content">
            <h3>📬 Dapatkan Update Terbaru</h3>
            <p>Subscribe newsletter untuk info event, tips, dan promo eksklusif</p>
          </div>
          <form className="fn-form" onSubmit={handleSubscribe}>
            <input
              type="email"
              placeholder="Masukkan email kamu"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
            <button type="submit" className="btn-primary fn-btn">
              {subscribed ? '✓ Subscribed!' : <><FiSend size={16} /> Subscribe</>}
            </button>
          </form>
        </div>

        <div className="footer-grid">
          {/* Brand */}
          <div className="footer-brand">
            <div className="footer-logo">
              <div className="logo-icon"><span>L</span></div>
              <span className="logo-text">L'OrdalTre<span className="logo-dot">.in</span></span>
            </div>
            <p className="footer-desc">
              Platform SaaS Ticketing Enterprise untuk Event Organizer profesional. 
              Kelola, jual, dan pantau event dengan mudah.
            </p>
            <div className="footer-socials">
              <a href="#" aria-label="Instagram" className="social-link"><FiInstagram size={18} /></a>
              <a href="#" aria-label="Twitter" className="social-link"><FiTwitter size={18} /></a>
              <a href="#" aria-label="YouTube" className="social-link"><FiYoutube size={18} /></a>
            </div>
          </div>

          {/* Links */}
          <div className="footer-links-group">
            <h4>Platform</h4>
            <ul>
              <li><button onClick={() => document.getElementById('features')?.scrollIntoView({ behavior: 'smooth' })}>Fitur</button></li>
              <li><button onClick={() => document.getElementById('pricing')?.scrollIntoView({ behavior: 'smooth' })}>Harga</button></li>
              <li><button onClick={() => document.getElementById('events')?.scrollIntoView({ behavior: 'smooth' })}>Event</button></li>
              <li><a href="/dashboard">Dashboard</a></li>
            </ul>
          </div>

          <div className="footer-links-group">
            <h4>Dukungan</h4>
            <ul>
              <li><a href="/tutorial#faq">FAQ</a></li>
              <li><a href="/tutorial">Panduan EO</a></li>
              <li><a href="#">API Docs</a></li>
              <li><a href="#">Status</a></li>
            </ul>
          </div>

          {/* Contact */}
          <div className="footer-links-group">
            <h4>Kontak</h4>
            <ul className="footer-contact">
              <li><FiMail size={14} /> <a href="mailto:hello@lordaltren.in">hello@lordaltren.in</a></li>
              <li><FiPhone size={14} /> <a href="tel:+6287818475075">+62 878-1847-5075</a></li>
              <li><FiMapPin size={14} /> <span>Bandung, Indonesia</span></li>
            </ul>
          </div>
        </div>

        <div className="footer-bottom">
          <p>Made with <FiHeart size={12} style={{ color: '#ef4444', verticalAlign: 'middle' }} /> by L'OrdalTre.in Team — &copy; 2026</p>
          <div className="footer-bottom-links">
            <a href="#">Privacy Policy</a>
            <a href="#">Terms of Service</a>
          </div>
        </div>
      </div>
    </footer>
  );
}
