import { Link } from 'react-router-dom';
import { FiArrowRight, FiBookOpen } from 'react-icons/fi';
import './HowItWorks.css';

const STEPS = [
  {
    num: '01',
    title: 'Pilih Jadwal & Deposit Awal',
    desc: 'Tentukan tanggal event di kalender interaktif dan pilih nominal deposit awal (Min. Rp 100.000). Tanpa biaya sewa harian!',
    icon: '📅',
  },
  {
    num: '02',
    title: 'Konfigurasi Subdomain & Brand',
    desc: 'Dapatkan website kustom (eventmu.lordaltren.in), upload logo, banner poster, lokasi venue Google Maps, dan link WhatsApp Group.',
    icon: '⚙️',
  },
  {
    num: '03',
    title: 'Buat Tiering Tiket & Go Live',
    desc: 'Atur tiket Early Bird, Presale, VIP, dan kuota. Mulai jual tiket otomatis 24/7 dengan notifikasi E-Ticket QR Code ke pembeli.',
    icon: '🎪',
  },
  {
    num: '04',
    title: 'Check-in Hari-H & Payout',
    desc: 'Staf lapangan memindai QR Code via Scanner App (mendukung offline delta sync). Tarik hasil penjualan tiket ke rekening kamu kapan saja.',
    icon: '📱',
  },
];

export default function HowItWorks() {
  return (
    <section className="hiw-section" id="how-it-works">
      <div className="container">
        <div className="section-header">
          <span className="section-badge">🚀 PROSES ALUR</span>
          <h2 className="section-title">
            Mulai dalam <span className="gradient-text">4 Langkah Mudah</span>
          </h2>
          <p className="section-subtitle">
            Dari registrasi hingga check-in event, prosesnya sederhana dan serba otomatis
          </p>
        </div>

        <div className="hiw-timeline">
          {STEPS.map((step, i) => (
            <div key={i} className="hiw-step-item">
              <div className="hiw-step-left">
                <div className="hiw-num-badge">
                  <span className="hiw-emoji">{step.icon}</span>
                  <span className="hiw-step-num">{step.num}</span>
                </div>
                {i < STEPS.length - 1 && <div className="hiw-step-line" />}
              </div>
              <div className="hiw-step-card glass-card">
                <h3>{step.title}</h3>
                <p>{step.desc}</p>
              </div>
            </div>
          ))}
        </div>

        <div style={{ textAlign: 'center', marginTop: '36px' }}>
          <Link to="/tutorial" className="btn-primary" style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '14px 28px', textDecoration: 'none' }}>
            <FiBookOpen size={18} /> Lihat Panduan Visual & Tutorial Lengkap EO <FiArrowRight size={16} />
          </Link>
        </div>
      </div>
    </section>
  );
}
