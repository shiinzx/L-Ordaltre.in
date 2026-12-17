import { useEffect, useRef, useState } from 'react';
import CalendarWidget from './CalendarWidget';
import { FiArrowRight, FiPlay, FiShield, FiZap } from 'react-icons/fi';
import './HeroSection.css';

export default function HeroSection() {
  const heroRef = useRef(null);
  const [mousePos, setMousePos] = useState({ x: 0, y: 0 });

  useEffect(() => {
    const hero = heroRef.current;
    if (!hero) return;
    const handleMove = (e) => {
      const rect = hero.getBoundingClientRect();
      setMousePos({
        x: ((e.clientX - rect.left) / rect.width - 0.5) * 2,
        y: ((e.clientY - rect.top) / rect.height - 0.5) * 2,
      });
    };
    hero.addEventListener('mousemove', handleMove);
    return () => hero.removeEventListener('mousemove', handleMove);
  }, []);

  const scrollTo = (id) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });

  return (
    <section className="hero" id="home" ref={heroRef}>
      {/* Cinematic Background */}
      <div className="hero-cinema" aria-hidden>
        <div className="hero-orb hero-orb-1" style={{ transform: `translate(${mousePos.x * 20}px, ${mousePos.y * 15}px)` }} />
        <div className="hero-orb hero-orb-2" style={{ transform: `translate(${mousePos.x * -15}px, ${mousePos.y * -10}px)` }} />
        <div className="hero-orb hero-orb-3" style={{ transform: `translate(${mousePos.x * 10}px, ${mousePos.y * 12}px)` }} />
        <div className="hero-ring hero-ring-1" />
        <div className="hero-ring hero-ring-2" />
        <div className="hero-grain" />
        <div className="hero-vignette" />
      </div>

      <div className="hero-inner container">
        {/* Left Content */}
        <div className="hero-content">
          <div className="hero-badge animate-fadeIn">
            <span className="hero-badge-pulse" />
            <FiZap size={12} />
            <span>SaaS Event Ticketing Platform</span>
          </div>

          <h1 className="hero-title animate-fadeInUp">
            Sewa Platform
            <span className="hero-title-accent"> Ticketing </span>
            Event Untuk Bisnismu
          </h1>

          <p className="hero-subtitle animate-fadeInUp" style={{ animationDelay: '0.15s' }}>
            Kelola event, jual tiket, dan pantau check-in real-time.
            Platform all-in-one untuk Event Organizer dengan subdomain eksklusif.
          </p>

          {/* Feature Tags */}
          <div className="hero-tags animate-fadeInUp" style={{ animationDelay: '0.25s' }}>
            {['Subdomain Eksklusif', 'QR E-Ticket', 'Payment Gateway', 'Scanner Mobile'].map(tag => (
              <span key={tag} className="hero-tag">
                <FiShield size={12} /> {tag}
              </span>
            ))}
          </div>

          <div className="hero-cta-row animate-fadeInUp" style={{ animationDelay: '0.35s' }}>
            <button className="btn-primary hero-cta" onClick={() => scrollTo('events')}>
              Jelajahi Event <FiArrowRight size={16} />
            </button>
            <button className="hero-play-btn" onClick={() => scrollTo('how-it-works')}>
              <span className="hero-play-circle"><FiPlay size={14} /></span>
              <span>Cara Kerja</span>
            </button>
          </div>

          {/* Stats Bar */}
          <div className="hero-stats-bar animate-fadeInUp" style={{ animationDelay: '0.45s' }}>
            {[
              { num: '500+', label: 'Event' },
              { num: '50K+', label: 'Tiket' },
              { num: '99.9%', label: 'Uptime' },
            ].map((s, i) => (
              <div className="hero-stat" key={s.num}>
                <span className="hero-stat-num">{s.num}</span>
                <span className="hero-stat-label">{s.label}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Right: 3D Calendar */}
        <div className="hero-widget-wrap animate-slideInRight">
          <div className="hero-widget-3d" style={{ transform: `perspective(1200px) rotateY(${mousePos.x * -3}deg) rotateX(${mousePos.y * 2}deg)` }}>
            <CalendarWidget />
          </div>
          {/* Floating decorative elements */}
          <div className="hero-float-badge hero-float-1">☕ Perkopian</div>
          <div className="hero-float-badge hero-float-2">🎵 Musik</div>
          <div className="hero-float-badge hero-float-3">🌿 Kebun</div>
        </div>
      </div>

      {/* Bottom Marquee */}
      <div className="hero-marquee" aria-hidden>
        <div className="marquee-track">
          {[...'☕ Perkopian · 🎵 Musik · 🌿 Kebun · 🎨 Seni · 🍳 Kuliner · ⚽ Olahraga · 💻 Teknologi · 🎪 Festival · '.repeat(3)].join('').split('·').map((item, i) => (
            <span key={i} className="marquee-item">{item.trim()}</span>
          ))}
        </div>
      </div>
    </section>
  );
}
