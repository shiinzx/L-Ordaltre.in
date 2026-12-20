import { useEffect, useRef, useState } from 'react';
import {
  FiArrowUpRight,
  FiHome,
  FiCompass,
  FiGrid,
  FiCreditCard,
  FiMessageCircle,
  FiSun,
  FiMoon,
  FiBookOpen,
} from 'react-icons/fi';
import heroBg from '@hero-bg';
import { useTheme } from '../../context/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import CalendarWidget from './CalendarWidget';
import './HeroSection.css';

export default function HeroSection() {
  const heroRef = useRef(null);
  const { theme, toggleTheme } = useTheme();
  const { isAuthenticated, isAdmin } = useAuth();
  const [mousePos, setMousePos] = useState({ x: 0, y: 0 });
  const [activeRail, setActiveRail] = useState('home');

  useEffect(() => {
    const hero = heroRef.current;
    if (!hero) return undefined;
    const handleMove = (e) => {
      const rect = hero.getBoundingClientRect();
      setMousePos({
        x: ((e.clientX - rect.left) / rect.width - 0.5) * 2,
        y: ((e.clientY - rect.top) / rect.height - 0.5) * 2,
      });
    };
    hero.addEventListener('mousemove', handleMove, { passive: true });
    return () => hero.removeEventListener('mousemove', handleMove);
  }, []);

  const scrollTo = (id) => {
    setActiveRail(id);
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
  };

  const railItems = [
    { id: 'home', label: 'Beranda', icon: FiHome },
    { id: 'events', label: 'Jelajahi Event', icon: FiCompass },
    { id: 'features', label: 'Fitur Platform', icon: FiGrid },
    { id: 'pricing', label: 'Paket & Harga', icon: FiCreditCard },
    { id: 'contact', label: 'Hubungi Kami', icon: FiMessageCircle },
  ];

  return (
    <section className="hero-shell" id="home" ref={heroRef}>
      <div className="hero-canvas">
        {/* Full-bleed Architectural Glass Pavilion Backdrop with gentle parallax */}
        <div
          className="hero-backdrop"
          style={{
            backgroundImage: `url(${heroBg})`,
            transform: `scale(1.045) translate3d(${mousePos.x * -10}px, ${mousePos.y * -7}px, 0)`,
          }}
          aria-hidden="true"
        />
        <div className="hero-sky-veil" aria-hidden="true" />

        {/* TOP ORGANIC SCULPTED BAR */}
        <header className="hero-top-bar">
          <button
            type="button"
            className="hero-top-pill hero-top-pill-left"
            onClick={() => scrollTo('events')}
          >
            <span className="hero-pill-arrow"><FiArrowUpRight size={15} /></span>
            <span>Jelajahi Event</span>
          </button>

          {/* Center Sculpted Inverted Notch */}
          <div className="hero-top-notch">
            <button type="button" className="hero-notch-brand" onClick={() => scrollTo('home')}>
              <span className="hero-notch-mark">L</span>
              <span className="hero-notch-name">L'OrdalTre<span>.in</span></span>
            </button>
            <span className="hero-notch-divider" aria-hidden="true" />
            <nav className="hero-notch-links" aria-label="Navigasi utama">
              <button type="button" onClick={() => scrollTo('events')}>Events</button>
              <button type="button" onClick={() => scrollTo('features')}>Features</button>
              <button type="button" onClick={() => scrollTo('pricing')}>Pricing</button>
              <a href="/tutorial">
                <FiBookOpen size={13} /> Panduan EO
              </a>
            </nav>
          </div>

          <a
            href={isAuthenticated ? (isAdmin ? '/admin' : '/dashboard') : '/login'}
            className="hero-top-pill hero-top-pill-right"
          >
            <span>{isAuthenticated ? 'Dashboard' : 'Login EO'}</span>
            <span className="hero-pill-arrow"><FiArrowUpRight size={15} /></span>
          </a>
        </header>

        {/* LEFT FLOATING GLASS PILL RAIL (senada dengan Super Admin) */}
        <aside className="hero-side-rail" aria-label="Navigasi cepat">
          <div className="hero-rail-pill">
            {railItems.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`hero-rail-btn ${activeRail === item.id ? 'active' : ''}`}
                  onClick={() => scrollTo(item.id)}
                  data-tooltip={item.label}
                  aria-label={item.label}
                >
                  <Icon size={17} />
                </button>
              );
            })}
          </div>

          <div className="hero-rail-pill hero-rail-theme">
            <button
              type="button"
              className={`hero-rail-btn ${theme === 'dark' ? 'active' : ''}`}
              onClick={() => theme !== 'dark' && toggleTheme()}
              data-tooltip="Mode Gelap"
              aria-label="Mode Gelap"
            >
              <FiMoon size={16} />
            </button>
            <button
              type="button"
              className={`hero-rail-btn ${theme === 'light' ? 'active' : ''}`}
              onClick={() => theme !== 'light' && toggleTheme()}
              data-tooltip="Mode Terang"
              aria-label="Mode Terang"
            >
              <FiSun size={16} />
            </button>
          </div>
        </aside>

        {/* UPPER EDITORIAL DISPLAY HEADLINE */}
        <div className="hero-editorial">
          <h1 className="hero-giant-title">
            Cara Baru
            <br />
            Kelola Event
          </h1>
          <p className="hero-editorial-copy">
            Kelola event, jual tiket online, dan pantau check-in real-time.
            Platform all-in-one untuk Event Organizer dengan subdomain eksklusif,
            QR E-Ticket, dan scanner mobile.
          </p>
        </div>

        {/* BOTTOM-LEFT ORGANIC WHITE CUTOUT CARD */}
        <div className="hero-cutout-bl">
          <div className="hero-cutout-eyebrow">SAAS EVENT TICKETING</div>
          <h2 className="hero-cutout-title">Platform Ticketing Modern</h2>
          <p className="hero-cutout-desc">
            Subdomain eksklusif, payment gateway otomatis, dan aplikasi scanner offline-online untuk EO profesional.
          </p>

          <div className="hero-cutout-bottom">
            <div className="hero-cutout-metric">
              <strong>500+</strong>
              <span>Event &amp; 50K+ Tiket</span>
            </div>

            <div className="hero-cutout-chips" aria-hidden="true">
              <span className="hero-chip-dot">☕</span>
              <span className="hero-chip-dot">🎵</span>
              <span className="hero-chip-dot">🌿</span>
            </div>

            <button
              type="button"
              className="hero-circle-cta"
              onClick={() => scrollTo('events')}
              aria-label="Jelajahi Event"
              title="Jelajahi Event"
            >
              <FiArrowUpRight size={18} />
            </button>
          </div>
        </div>

        {/* BOTTOM-RIGHT FLOATING FROSTED GLASS CARD (KALKULATOR RENTAL) */}
        <div
          className="hero-glass-widget"
          style={{
            transform: `perspective(1200px) rotateY(${mousePos.x * -1.8}deg) rotateX(${mousePos.y * 1.2}deg)`,
          }}
        >
          {/* Floating Deep-Teal Brand Emblem at bottom-left corner */}
          <div className="hero-emblem-orb" aria-hidden="true">
            <span>L</span>
          </div>

          <CalendarWidget compact onContinue={() => scrollTo('pricing')} />
        </div>
      </div>
    </section>
  );
}
