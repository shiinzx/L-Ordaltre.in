import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  FiArrowLeft, FiArrowRight, FiCheckCircle, FiGlobe, FiCalendar,
  FiCreditCard, FiSliders, FiShield, FiTrendingUp,
  FiCheck, FiInfo, FiSmartphone,
  FiLayers, FiDollarSign, FiSun, FiMoon, FiHelpCircle
} from 'react-icons/fi';
import { IoQrCodeOutline } from 'react-icons/io5';
import { useTheme } from '../context/ThemeContext';
import './TutorialPage.css';

const TUTORIAL_STEPS = [
  {
    id: 1,
    badge: 'LANGKAH 01',
    title: 'Pilih Jadwal Event & Nominal Deposit Awal',
    category: 'Kalkulator & Estimasi',
    summary: 'Tentukan tanggal mulai dan selesai event di kalender interaktif serta tentukan nominal saldo deposit awal untuk mengaktifkan platform.',
    details: [
      'Buka kalkulator di halaman utama dan klik tanggal mulai serta selesai event kamu.',
      'Pilih nominal deposit awal (minimal Rp 100.000). Saldo ini sepenuhnya milik akun kamu dan digunakan sebagai pemotong biaya platform Rp 2.000 per tiket yang terjual.',
      'Sistem tidak membebankan biaya sewa harian. Berapapun hari durasi event kamu, biaya murni dihitung dari tiket yang terjual.',
    ],
    tips: 'Jika kamu memperkirakan menjual 100 tiket, saldo deposit Rp 200.000 sudah cukup meng-cover seluruh biaya platform.',
    mockupType: 'calendar_deposit',
  },
  {
    id: 2,
    badge: 'LANGKAH 02',
    title: 'Pilih Subdomain Kustom & Isi Data EO',
    category: 'Registrasi Subdomain',
    summary: 'Dapatkan alamat website tiket eksklusif dengan brand kamu sendiri, misalnya https://festivalkamu.lordaltren.in.',
    details: [
      'Ketikkan nama brand atau nama event kamu di kolom Subdomain (contoh: jazzfest, soundofbandung, seminarai).',
      'Masukkan Nama Business Organizer / Penanggung Jawab dan Email resmi untuk menerima kredensial dashboard.',
      'Sistem otomatis memverifikasi ketersediaan subdomain secara instan tanpa proses manual yang rumit.',
    ],
    tips: 'Gunakan nama subdomain yang singkat, mudah diingat, dan sesuai dengan materi promosi di media sosial kamu.',
    mockupType: 'subdomain_form',
  },
  {
    id: 3,
    badge: 'LANGKAH 03',
    title: 'Pembayaran Deposit & Aktivasi Otomatis',
    category: 'Aktivasi Instan',
    summary: 'Lakukan pembayaran deposit awal melalui berbagai metode instan (QRIS, Virtual Account, Transfer Bank).',
    details: [
      'Setelah klik tombol "Daftar & Aktifkan Sekarang", sistem menampilkan invoice pembayaran deposit awal.',
      'Scan QRIS melalui GoPay, OVO, Dana, BCA, atau bank manapun, atau bayar via Virtual Account.',
      'Setelah pembayaran terverifikasi dalam hitungan detik, subdomain langsung LIVE dan akun Dashboard EO kamu aktif otomatis.',
    ],
    tips: 'Simpan bukti invoice dan tautan login dashboard yang juga dikirimkan langsung ke email terdaftar.',
    mockupType: 'payment_activation',
  },
  {
    id: 4,
    badge: 'LANGKAH 04',
    title: 'Kustomisasi Brand & Informasi Event',
    category: 'Dashboard EO',
    summary: 'Lengkapi halaman penjualan tiket kamu dengan banner visual yang memukau, deskripsi lengkap, lokasi venue Google Maps, dan link komunitas.',
    details: [
      'Masuk ke Dashboard EO melalui https://subdomainkamu.lordaltren.in/dashboard atau panel utama.',
      'Upload logo brand EO, poster event beresolusi tinggi, dan teks deskripsi event yang menarik.',
      'Set lokasi venue fisik atau sematkan URL Google Maps dan tautan WhatsApp Group resmi untuk para pembeli tiket.',
    ],
    tips: 'Visual poster 16:9 yang profesional terbukti meningkatkan konversi penjualan tiket hingga 45%.',
    mockupType: 'event_branding',
  },
  {
    id: 5,
    badge: 'LANGKAH 05',
    title: 'Buat Kategori & Kuota Tiket (Tiering)',
    category: 'Pengaturan Tiket',
    summary: 'Atur kategori tiket berjenjang seperti Early Bird, Presale, Regular, dan VIP dengan batas kuota dan harga masing-masing.',
    details: [
      'Buka menu "Manajemen Tiket" di Dashboard dan klik "Tambah Kategori Tiket".',
      'Tentukan nama tiket, harga jual, kuota maksimal, dan batas pembelian per transaksi.',
      'Aktifkan opsi tiket berjadwal (misal Presale 1 otomatis ditutup jika kuota habis atau tanggal berakhir).',
    ],
    tips: 'Gunakan strategi multi-tier dengan kuota terbatas untuk menciptakan efek FOMO (Fear of Missing Out) di awal rilis.',
    mockupType: 'ticket_tiering',
  },
  {
    id: 6,
    badge: 'LANGKAH 06',
    title: 'Publikasikan Website & Mulai Penjualan',
    category: 'Go Live & Sharing',
    summary: 'Bagikan link website tiket ke audiens, media sosial, dan influencer untuk mulai menerima pesanan tiket dari calon peserta.',
    details: [
      'Website penjualan tiket kamu sudah siap menerima pembayaran dari pembeli secara otomatis 24/7.',
      'Pembeli menerima E-Ticket resmi berformat QR Code unik yang dikirim otomatis via Email & WhatsApp.',
      'Pantau grafik penjualan, saldo deposit, dan pendapatan kotor secara real-time dari Dashboard Analytics.',
    ],
    tips: 'Sematkan link subdomain kamu di bio Instagram, TikTok, dan broadcast WhatsApp promosi.',
    mockupType: 'live_sales',
  },
  {
    id: 7,
    badge: 'LANGKAH 07',
    title: 'Hari-H Event: Scanner QR Code & Check-in',
    category: 'Operasional Lapangan',
    summary: 'Staf gate di pintu masuk memindai QR Code tiket menggunakan aplikasi scanner mobile terintegrasi dengan dukungan offline delta sync.',
    details: [
      'Beri akses staf lapangan melalui menu "Manajemen Staf" di dashboard dengan PIN/QR khusus.',
      'Staf membuka Scanner App di HP masing-masing dan langsung memindai QR Code pengunjung dalam 0.3 detik.',
      'Mendukung mode offline! Jika sinyal venue drop, data check-in tetap tersimpan dan otomatis tersinkronisasi saat tersambung kembali.',
    ],
    tips: '1 akun staf dengan HP biasa mampu memvalidasi hingga 600 pengunjung per jam tanpa antrean panjang.',
    mockupType: 'gate_scanner',
  },
];

const FAQS = [
  {
    q: 'Apakah ada biaya sewa per hari untuk website event?',
    a: 'Tidak ada sama sekali! L\'OrdalTre.in menggunakan sistem murni Deposit Awal (minimal Rp 100.000) dan biaya platform Rp 2.000 per tiket yang terjual. Kamu tidak dibebani biaya sewa harian.'
  },
  {
    q: 'Bagaimana jika saldo deposit saya habis saat penjualan sedang berlangsung?',
    a: 'Kamu akan menerima notifikasi otomatis sebelum saldo habis. Kamu bisa melakukan Top-Up saldo deposit kapan saja dengan mudah langsung dari dashboard billing agar penjualan tiket tidak terhenti.'
  },
  {
    q: 'Kapan hasil penjualan tiket bisa saya cairkan (Payout)?',
    a: 'Hasil penjualan tiket dari peserta dapat kamu tarik ke rekening bank EO kamu kapan saja sesuai jadwal payout yang kamu inginkan, dengan laporan keuangan yang transparan dan lengkap.'
  },
  {
    q: 'Apakah website ticketing saya bisa diakses dari HP?',
    a: 'Ya, 100% responsif dan dioptimalkan untuk perangkat mobile, tablet, maupun desktop dengan kecepatan loading di bawah 1 detik.'
  },
  {
    q: 'Apakah saya bisa menambahkan staf lapangan untuk scan tiket di lokasi?',
    a: 'Tentu! Kamu bisa membuat akun staf tak terbatas dengan hak akses khusus scanner di menu Staff Management.'
  }
];

export default function TutorialPage() {
  const { theme, toggleTheme } = useTheme();
  const [activeStep, setActiveStep] = useState(1);
  const [openFaq, setOpenFaq] = useState(0);

  // Live Calculator Simulator State
  const [simTickets, setSimTickets] = useState(150);
  const [simPrice, setSimPrice] = useState(75000);
  const initialDeposit = 100000;
  const platformFeePerTicket = 2000;
  const totalPlatformFee = simTickets * platformFeePerTicket;
  const grossRevenue = simTickets * simPrice;
  const netEoRevenue = grossRevenue - totalPlatformFee;

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const currentData = TUTORIAL_STEPS.find(s => s.id === activeStep) || TUTORIAL_STEPS[0];

  const formatIDR = (num) => new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(num);

  return (
    <div className="tutorial-page">
      {/* Background Ambience */}
      <div className="tut-ambient-glow tut-glow-top" />
      <div className="tut-ambient-glow tut-glow-bottom" />

      {/* Top Navbar */}
      <header className="tut-header">
        <div className="container tut-header-inner">
          <Link to="/" className="tut-back-btn">
            <FiArrowLeft size={18} />
            <span>Kembali ke Beranda</span>
          </Link>

          <div className="tut-header-center">
            <div className="tut-logo-mark">L</div>
            <span className="tut-logo-text">L'OrdalTre<span className="tut-logo-dot">.in</span></span>
            <span className="tut-guide-badge">📘 PANDUAN LENGKAP EO</span>
          </div>

          <div className="tut-header-actions">
            <button className="tut-theme-btn" onClick={toggleTheme} aria-label="Ganti Tema">
              {theme === 'dark' ? <FiSun size={17} /> : <FiMoon size={17} />}
            </button>
            <a href="/#pricing" className="btn-primary tut-cta-nav">
              Mulai Buat Website
            </a>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="tut-hero-section">
        <div className="container">
          <div className="tut-hero-content">
            <span className="section-badge">🚀 STEP-BY-STEP TUTORIAL</span>
            <h1 className="tut-hero-title">
              Panduan Lengkap Membuat & Mengelola <br />
              <span className="gradient-text">Website Ticketing Eksklusif EO</span>
            </h1>
            <p className="tut-hero-sub">
              Pelajari alur mudah dari memilih subdomain custom, aktivasi deposit awal, kustomisasi tiket, hingga scanner QR Code di hari pelaksanaan event.
            </p>
          </div>

          {/* Quick Metrics Bar */}
          <div className="tut-metrics-bar glass-card">
            <div className="tut-metric-item">
              <div className="tut-metric-icon"><FiGlobe size={22} /></div>
              <div>
                <h4>Subdomain Eksklusif</h4>
                <p>eventmu.lordaltren.in</p>
              </div>
            </div>
            <div className="tut-metric-sep" />
            <div className="tut-metric-item">
              <div className="tut-metric-icon"><FiCreditCard size={22} /></div>
              <div>
                <h4>Deposit Awal</h4>
                <p>Min. Rp 100.000 (1x di awal)</p>
              </div>
            </div>
            <div className="tut-metric-sep" />
            <div className="tut-metric-item">
              <div className="tut-metric-icon"><FiDollarSign size={22} /></div>
              <div>
                <h4>Biaya Platform</h4>
                <p>Rp 2.000 / tiket terjual</p>
              </div>
            </div>
            <div className="tut-metric-sep" />
            <div className="tut-metric-item">
              <div className="tut-metric-icon"><IoQrCodeOutline size={22} /></div>
              <div>
                <h4>Gate Scanner</h4>
                <p>Real-time & Offline Sync</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Interactive Step Navigator Section */}
      <section className="tut-interactive-section">
        <div className="container">
          {/* Step Pills Bar */}
          <div className="tut-steps-pills-wrap">
            <div className="tut-steps-pills">
              {TUTORIAL_STEPS.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  className={`tut-step-pill ${activeStep === s.id ? 'active' : ''} ${s.id < activeStep ? 'completed' : ''}`}
                  onClick={() => setActiveStep(s.id)}
                >
                  <span className="pill-num">
                    {s.id < activeStep ? <FiCheck size={14} /> : s.id}
                  </span>
                  <span className="pill-text">{s.category}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Main Active Step Showcase Card */}
          <div className="tut-showcase-grid">
            {/* Left: Detailed Instructions */}
            <div className="tut-card glass-card-strong tut-info-col">
              <div className="tut-card-top">
                <span className="tut-badge-step">{currentData.badge}</span>
                <span className="tut-badge-cat">{currentData.category}</span>
              </div>

              <h2 className="tut-step-title">{currentData.title}</h2>
              <p className="tut-step-summary">{currentData.summary}</p>

              <div className="tut-detail-list">
                <h4>📌 Rincian Langkah:</h4>
                <ul>
                  {currentData.details.map((detail, idx) => (
                    <li key={idx}>
                      <span className="check-bullet"><FiCheckCircle size={16} /></span>
                      <span>{detail}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="tut-tip-box">
                <FiInfo size={18} className="tip-icon" />
                <div>
                  <strong>Tips EO Pro:</strong>
                  <p>{currentData.tips}</p>
                </div>
              </div>

              {/* Navigation Controls */}
              <div className="tut-step-nav-buttons">
                <button
                  type="button"
                  className="tut-nav-btn prev"
                  disabled={activeStep === 1}
                  onClick={() => setActiveStep(prev => Math.max(1, prev - 1))}
                >
                  <FiArrowLeft size={16} /> Langkah Sebelumnya
                </button>

                {activeStep < TUTORIAL_STEPS.length ? (
                  <button
                    type="button"
                    className="btn-primary tut-nav-btn next"
                    onClick={() => setActiveStep(prev => Math.min(TUTORIAL_STEPS.length, prev + 1))}
                  >
                    Langkah Berikutnya <FiArrowRight size={16} />
                  </button>
                ) : (
                  <a href="/#pricing" className="btn-primary tut-nav-btn finish">
                    Buat Event Sekarang <FiArrowRight size={16} />
                  </a>
                )}
              </div>
            </div>

            {/* Right: Rich Visual Mockup UI */}
            <div className="tut-card glass-card-strong tut-mockup-col">
              <div className="tut-browser-window">
                <div className="tut-browser-bar">
                  <div className="tut-traffic-dots">
                    <span className="dot red" />
                    <span className="dot yellow" />
                    <span className="dot green" />
                  </div>
                  <div className="tut-browser-url">
                    <FiShield size={12} className="shield-icon" />
                    <span>https://{activeStep >= 2 ? 'soundofbandung' : 'event'}.lordaltren.in/{activeStep >= 4 ? 'dashboard' : ''}</span>
                  </div>
                  <span className="tut-status-indicator">● LIVE PREVIEW</span>
                </div>

                <div className="tut-mockup-content">
                  {/* Step 1: Calendar & Deposit Setup Mockup */}
                  {currentData.mockupType === 'calendar_deposit' && (
                    <div className="mockup-view animate-fadeIn">
                      <div className="mock-section-title">
                        <FiCalendar size={18} />
                        <h4>1. Pilih Tanggal & Deposit Awal</h4>
                      </div>
                      
                      <div className="mock-grid-two">
                        <div className="mock-box">
                          <span className="mock-box-label">Tanggal Mulai Event</span>
                          <div className="mock-value-highlight">15 Okt 2026</div>
                          <span className="mock-sub-info">Hari Pertama</span>
                        </div>
                        <div className="mock-box">
                          <span className="mock-box-label">Tanggal Selesai Event</span>
                          <div className="mock-value-highlight">17 Okt 2026</div>
                          <span className="mock-sub-info">3 Hari Total Pelaksanaan</span>
                        </div>
                      </div>

                      <div className="mock-deposit-preview">
                        <div className="mock-dep-header">
                          <span>Deposit Awal Dipilih:</span>
                          <span className="mock-dep-amount">Rp 100.000</span>
                        </div>
                        <div className="mock-dep-bar">
                          <div className="mock-dep-fill" style={{ width: '25%' }} />
                        </div>
                        <div className="mock-dep-chips">
                          <span className="chip active">Rp 100.000 (Min)</span>
                          <span className="chip">Rp 250.000</span>
                          <span className="chip">Rp 500.000</span>
                          <span className="chip">Rp 1.000.000</span>
                        </div>
                      </div>

                      <div className="mock-highlight-badge">
                        <FiCheck size={14} /> Bebas biaya sewa harian. Biaya platform hanya Rp 2.000 / tiket terjual.
                      </div>
                    </div>
                  )}

                  {/* Step 2: Subdomain Form Mockup */}
                  {currentData.mockupType === 'subdomain_form' && (
                    <div className="mockup-view animate-fadeIn">
                      <div className="mock-section-title">
                        <FiGlobe size={18} />
                        <h4>2. Registrasi Subdomain Kustom</h4>
                      </div>

                      <div className="mock-input-field">
                        <label>Subdomain Pilihan Kamu:</label>
                        <div className="mock-domain-input">
                          <span className="prefix">soundofbandung</span>
                          <span className="suffix">.lordaltren.in</span>
                          <span className="avail-badge">✓ Tersedia</span>
                        </div>
                      </div>

                      <div className="mock-input-field">
                        <label>Nama Event Organizer (EO):</label>
                        <div className="mock-input-val">Sound Wave Entertainment ID</div>
                      </div>

                      <div className="mock-input-field">
                        <label>Email Penanggung Jawab:</label>
                        <div className="mock-input-val">organizer@soundofbandung.com</div>
                      </div>

                      <div className="mock-callout-box">
                        <span className="emoji">🌐</span>
                        <span>Website kamu nanti langsung dapat diakses publik di: <strong>soundofbandung.lordaltren.in</strong></span>
                      </div>
                    </div>
                  )}

                  {/* Step 3: Payment & Activation Mockup */}
                  {currentData.mockupType === 'payment_activation' && (
                    <div className="mockup-view animate-fadeIn">
                      <div className="mock-section-title">
                        <FiCreditCard size={18} />
                        <h4>3. Invoice & Aktivasi Instan</h4>
                      </div>

                      <div className="mock-invoice-card">
                        <div className="invoice-header">
                          <span>INVOICE DEPOSIT AWAL</span>
                          <span className="status-badge paid">LUNAS / ACTIVE</span>
                        </div>
                        <div className="invoice-row">
                          <span>Saldo Deposit Masuk Akun:</span>
                          <strong>Rp 100.000</strong>
                        </div>
                        <div className="invoice-row">
                          <span>Metode Pembayaran:</span>
                          <span>QRIS / Instant VA</span>
                        </div>
                        <div className="invoice-total">
                          <span>Total Pembayaran:</span>
                          <span className="total-val">Rp 100.000</span>
                        </div>
                      </div>

                      <div className="mock-success-banner">
                        <div className="pulse-circle">🎉</div>
                        <div>
                          <strong>Website & Dashboard Langsung Aktif!</strong>
                          <p>Kredensial login & link admin telah dikirimkan ke email.</p>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Step 4: Event Branding Mockup */}
                  {currentData.mockupType === 'event_branding' && (
                    <div className="mockup-view animate-fadeIn">
                      <div className="mock-section-title">
                        <FiSliders size={18} />
                        <h4>4. Kustomisasi Halaman Event</h4>
                      </div>

                      <div className="mock-event-preview-card">
                        <div className="mock-event-banner">
                          <span className="tag">KONSER MUSIK</span>
                          <div className="banner-title">Sound of Bandung 2026</div>
                        </div>
                        <div className="mock-event-details">
                          <div className="item">
                            <span className="lbl">📍 Lokasi:</span>
                            <span>Lapangan Brigif, Cimahi Bandung</span>
                          </div>
                          <div className="item">
                            <span className="lbl">📅 Jadwal:</span>
                            <span>15 - 17 Oktober 2026</span>
                          </div>
                          <div className="item">
                            <span className="lbl">💬 WhatsApp Group:</span>
                            <span className="mock-link">chat.whatsapp.com/inv-sound26</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Step 5: Ticket Tiering Mockup */}
                  {currentData.mockupType === 'ticket_tiering' && (
                    <div className="mockup-view animate-fadeIn">
                      <div className="mock-section-title">
                        <FiLayers size={18} />
                        <h4>5. Pengaturan Tiering Tiket</h4>
                      </div>

                      <div className="mock-tiers-list">
                        <div className="mock-tier-row">
                          <div className="tier-info">
                            <span className="tier-name">Early Bird</span>
                            <span className="tier-quota">Kuota: 200 Tiket</span>
                          </div>
                          <div className="tier-price">Rp 75.000</div>
                          <span className="tier-status soldout">Sold Out</span>
                        </div>

                        <div className="mock-tier-row active">
                          <div className="tier-info">
                            <span className="tier-name">Presale 1</span>
                            <span className="tier-quota">Kuota: 500 Tiket</span>
                          </div>
                          <div className="tier-price">Rp 120.000</div>
                          <span className="tier-status selling">Tersedia</span>
                        </div>

                        <div className="mock-tier-row">
                          <div className="tier-info">
                            <span className="tier-name">VIP Access + Merchandise</span>
                            <span className="tier-quota">Kuota: 50 Tiket</span>
                          </div>
                          <div className="tier-price">Rp 350.000</div>
                          <span className="tier-status selling">Tersedia</span>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Step 6: Live Sales Mockup */}
                  {currentData.mockupType === 'live_sales' && (
                    <div className="mockup-view animate-fadeIn">
                      <div className="mock-section-title">
                        <FiTrendingUp size={18} />
                        <h4>6. Live Sales & E-Ticket QR Code</h4>
                      </div>

                      <div className="mock-sales-stats">
                        <div className="stat-card">
                          <span className="stat-label">Tiket Terjual</span>
                          <span className="stat-val">348 / 750</span>
                          <span className="stat-sub">+42 hari ini</span>
                        </div>
                        <div className="stat-card">
                          <span className="stat-label">Pendapatan Kotor</span>
                          <span className="stat-val">Rp 41.760.000</span>
                          <span className="stat-sub">100% Real-time</span>
                        </div>
                      </div>

                      <div className="mock-eticket-card">
                        <div className="eticket-header">
                          <span>E-TICKET RESMI</span>
                          <span>#TK-98234</span>
                        </div>
                        <div className="eticket-body">
                          <div className="eticket-qr">
                            <IoQrCodeOutline size={52} />
                          </div>
                          <div className="eticket-info">
                            <strong>Budi Santoso</strong>
                            <p>Presale 1 — Sound of Bandung</p>
                            <span className="badge-valid">✓ VALID CODE</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Step 7: Gate Scanner Mockup */}
                  {currentData.mockupType === 'gate_scanner' && (
                    <div className="mockup-view animate-fadeIn">
                      <div className="mock-section-title">
                        <FiSmartphone size={18} />
                        <h4>7. Scanner Check-In Hari-H</h4>
                      </div>

                      <div className="mock-scanner-phone">
                        <div className="scanner-target-box">
                          <div className="scanner-line" />
                          <IoQrCodeOutline size={40} className="faint-qr" />
                        </div>
                        <div className="scanner-result-box">
                          <div className="scan-icon-ok"><FiCheck size={18} /></div>
                          <div>
                            <strong>TIKET VALID (CHECK-IN BERHASIL)</strong>
                            <p>Budi Santoso — Presale 1 (Gate A)</p>
                          </div>
                        </div>
                      </div>

                      <div className="mock-delta-sync-tag">
                        <span>⚡ Offline Delta Sync Active — Data aman walau tanpa sinyal</span>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Interactive Simulator Section */}
      <section className="tut-simulator-section">
        <div className="container">
          <div className="tut-sim-card glass-card-strong">
            <div className="tut-sim-header">
              <span className="section-badge">🧮 SIMULATOR ESTIMASI REVENUE</span>
              <h2 className="tut-sim-title">Hitung Proyeksi Biaya & Keuntungan Event Kamu</h2>
              <p className="tut-sim-sub">
                Sistem transparan: Deposit Awal Rp 100.000 + Biaya Platform Rp 2.000 / tiket terjual. Tanpa potongan persentase yang membingungkan.
              </p>
            </div>

            <div className="tut-sim-grid">
              {/* Sliders Input */}
              <div className="tut-sim-inputs">
                <div className="tut-slider-group">
                  <div className="tut-slider-header">
                    <label>Target Tiket Terjual:</label>
                    <span className="tut-slider-val">{simTickets} Tiket</span>
                  </div>
                  <input
                    type="range"
                    min="10"
                    max="2000"
                    step="10"
                    value={simTickets}
                    onChange={(e) => setSimTickets(parseInt(e.target.value, 10))}
                    className="tut-range-input"
                  />
                  <div className="range-marks">
                    <span>10</span>
                    <span>500</span>
                    <span>1.000</span>
                    <span>2.000+</span>
                  </div>
                </div>

                <div className="tut-slider-group">
                  <div className="tut-slider-header">
                    <label>Harga Rata-Rata Tiket:</label>
                    <span className="tut-slider-val">{formatIDR(simPrice)}</span>
                  </div>
                  <input
                    type="range"
                    min="10000"
                    max="500000"
                    step="5000"
                    value={simPrice}
                    onChange={(e) => setSimPrice(parseInt(e.target.value, 10))}
                    className="tut-range-input"
                  />
                  <div className="range-marks">
                    <span>Rp 10.000</span>
                    <span>Rp 150.000</span>
                    <span>Rp 300.000</span>
                    <span>Rp 500.000</span>
                  </div>
                </div>

                <div className="tut-formula-note">
                  <FiInfo size={14} />
                  <span>
                    Deposit awal Rp 100.000 dibayarkan di awal. Biaya platform sebesar Rp 2.000 dipotong otomatis per tiket terjual.
                  </span>
                </div>
              </div>

              {/* Simulation Result Box */}
              <div className="tut-sim-result glass-card">
                <h4 className="res-title">Ringkasan Proyeksi</h4>

                <div className="res-row">
                  <span>Pendapatan Kotor ({simTickets} Tiket):</span>
                  <strong>{formatIDR(grossRevenue)}</strong>
                </div>

                <div className="res-row">
                  <span>Biaya Platform ({simTickets} × Rp 2.000):</span>
                  <span className="text-warning">-{formatIDR(totalPlatformFee)}</span>
                </div>

                <div className="res-row">
                  <span>Deposit Awal EO (1x di awal):</span>
                  <span>{formatIDR(initialDeposit)}</span>
                </div>

                <div className="res-divider" />

                <div className="res-row total">
                  <span>ESTIMASI BERSIH EO:</span>
                  <span className="res-total-val">{formatIDR(netEoRevenue)}</span>
                </div>

                <a href="/#pricing" className="btn-primary tut-sim-cta">
                  Mulai Buat Website Event <FiArrowRight size={16} />
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* FAQ Section */}
      <section className="tut-faq-section">
        <div className="container">
          <div className="section-header">
            <span className="section-badge">❓ TANYA JAWAB</span>
            <h2 className="section-title">
              Pertanyaan Seputar <span className="gradient-text">Website Ticketing EO</span>
            </h2>
            <p className="section-subtitle">
              Hal-hal yang sering ditanyakan oleh Event Organizer mengenai sistem deposit, subdomain, dan payout.
            </p>
          </div>

          <div className="tut-faq-list">
            {FAQS.map((faq, i) => (
              <div
                key={i}
                className={`tut-faq-item glass-card ${openFaq === i ? 'open' : ''}`}
                onClick={() => setOpenFaq(openFaq === i ? -1 : i)}
              >
                <div className="tut-faq-q">
                  <span className="faq-icon"><FiHelpCircle size={18} /></span>
                  <h4>{faq.q}</h4>
                  <span className="faq-toggle">{openFaq === i ? '−' : '+'}</span>
                </div>
                {openFaq === i && (
                  <div className="tut-faq-a animate-fadeIn">
                    <p>{faq.a}</p>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Bottom CTA Banner */}
      <section className="tut-bottom-cta">
        <div className="container">
          <div className="tut-cta-card glass-card-strong">
            <div className="tut-cta-text">
              <h2>Siap Menjual Tiket Event Kamu Sendiri?</h2>
              <p>Hanya butuh 2 menit untuk mendaftarkan subdomain dan mengaktifkan platform ticketing kamu.</p>
            </div>
            <div className="tut-cta-buttons">
              <a href="/#pricing" className="btn-primary tut-btn-large">
                Daftar & Aktifkan Subdomain <FiArrowRight size={18} />
              </a>
              <a href="/dashboard" className="btn-secondary tut-btn-large">
                Buka Dashboard EO
              </a>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
