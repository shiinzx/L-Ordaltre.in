import { useState, useMemo } from 'react';
import {
  FiCalendar, FiChevronLeft, FiChevronRight, FiCreditCard,
  FiArrowRight, FiCheckCircle, FiGlobe, FiMail, FiUser, FiInfo, FiShield,
  FiZap, FiStar, FiAward, FiCheck, FiLock, FiPhone, FiClock
} from 'react-icons/fi';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import api from '../../services/api';
import './PricingSection.css';

const MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const DAYS = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
const MIN_DEPOSIT = 100000;
const DEPOSIT_PRESETS = [100000, 250000, 500000, 1000000];

const PACKAGES = [
  {
    id: 'PACKAGE_1',
    name: 'Paket 1',
    subtitle: 'Standard',
    tagline: 'Pay-Per-Ticket',
    price: 'Rp 0',
    priceSuffix: '/ Bulan',
    ticketFee: 'Rp 2.000 / tiket',
    maxEvents: 2,
    icon: FiZap,
    color: '#3b82f6',
    features: [
      'Maksimal 2 Event Aktif',
      'Rp 2.000 fee per tiket terjual',
      'Deposit minimal Rp 100.000',
      'Dashboard & Laporan Real-time',
      'Subdomain gratis (*.lordaltren.in)',
      'Cocok untuk pemula & event kecil',
    ],
    recommended: false,
  },
  {
    id: 'PACKAGE_2',
    name: 'Paket 2',
    subtitle: 'Pro',
    tagline: 'Flat Monthly',
    price: 'Rp 5.000.000',
    priceSuffix: '/ Bulan',
    ticketFee: 'Rp 0 / tiket',
    maxEvents: 6,
    icon: FiStar,
    color: '#5eadb6',
    features: [
      'Maksimal 6 Event Aktif',
      'Rp 0 fee per tiket (GRATIS)',
      'Tanpa deposit, flat bulanan',
      'Dashboard & Laporan Real-time',
      'Subdomain gratis + Custom Domain',
      'Ideal untuk EO berkembang',
    ],
    recommended: true,
  },
  {
    id: 'PACKAGE_3',
    name: 'Paket 3',
    subtitle: 'Enterprise',
    tagline: 'Multi-Month Custom',
    price: 'Flexible',
    priceSuffix: '/ Multi-Bulan',
    ticketFee: 'Rp 0 / tiket',
    maxEvents: 10,
    icon: FiAward,
    color: '#9b7af0',
    features: [
      'Maksimal 10 Event Aktif',
      'Rp 0 fee per tiket (GRATIS)',
      'Durasi fleksibel via kalender',
      'Dashboard & Laporan Real-time',
      'Custom Domain + Priority Support',
      'Untuk enterprise & multi-event EO',
    ],
    recommended: false,
  },
];

export default function PricingSection() {
  const navigate = useNavigate();
  const { register } = useAuth();

  // Step management: 1 = package selection, 2 = date + deposit, 3 = registration
  const [step, setStep] = useState(1);
  const [selectedPackage, setSelectedPackage] = useState(null);

  // Calendar State
  const today = new Date();
  const defaultStart = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 2);
  const defaultEnd = new Date(today.getFullYear(), today.getMonth() + 1, today.getDate() + 2);

  const [currentMonth, setCurrentMonth] = useState(today.getMonth());
  const [currentYear, setCurrentYear] = useState(today.getFullYear());
  const [startDate, setStartDate] = useState(defaultStart);
  const [endDate, setEndDate] = useState(defaultEnd);
  const [hoveredDate, setHoveredDate] = useState(null);

  // Form & Deposit State (Public Onboarding: contact_name, business_name, email, whatsapp_number, package_id, rental_duration)
  const [depositAmount, setDepositAmount] = useState(100000);
  const [customDeposit, setCustomDeposit] = useState('100000');
  const [contactName, setContactName] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [email, setEmail] = useState('');
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const [formError, setFormError] = useState('');
  const [onboardResult, setOnboardResult] = useState(null);

  // Calendar computations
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

  // Price Calculation
  const duration = startDate && endDate ? Math.ceil((endDate - startDate) / (1000 * 60 * 60 * 24)) : 0;
  const durationMonths = Math.max(1, Math.ceil(duration / 30));

  const getTotalCost = () => {
    if (!selectedPackage) return 0;
    if (selectedPackage.id === 'PACKAGE_1') return depositAmount;
    return 5000000 * durationMonths;
  };

  const handleDepositPreset = (val) => {
    setDepositAmount(val);
    setCustomDeposit(val.toString());
  };

  const handleCustomDepositChange = (e) => {
    const valStr = e.target.value.replace(/\D/g, '');
    setCustomDeposit(valStr);
    const num = parseInt(valStr, 10) || 0;
    setDepositAmount(num);
  };

  const selectPackage = (pkg) => {
    setSelectedPackage(pkg);
    setStep(2);
    // Scroll to the section smoothly
    setTimeout(() => {
      document.getElementById('pricing-step-2')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 100);
  };

  const goToStep3 = () => {
    if (!startDate || !endDate) {
      setFormError('Silakan pilih tanggal mulai dan selesai di kalender.');
      return;
    }
    if (selectedPackage.id === 'PACKAGE_1' && depositAmount < MIN_DEPOSIT) {
      setFormError(`Minimal deposit adalah Rp ${MIN_DEPOSIT.toLocaleString('id-ID')}.`);
      return;
    }
    setFormError('');
    setStep(3);
    setTimeout(() => {
      document.getElementById('pricing-step-3')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 100);
  };

  const handleFormSubmit = async (e) => {
    e.preventDefault();
    setFormError('');

    if (!contactName || !businessName || !email || !whatsappNumber) {
      setFormError('Nama lengkap, nama perusahaan / EO, email, dan nomor WhatsApp wajib diisi.');
      return;
    }

    setIsSubmitting(true);
    try {
      const toLocalDateStr = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const response = await api.post('/auth/onboard', {
        contact_name: contactName,
        business_name: businessName,
        email: email,
        whatsapp_number: whatsappNumber,
        package_id: selectedPackage.id,
        rental_days: Math.max(1, duration),
        rental_start_date: toLocalDateStr(startDate),
        rental_end_date: toLocalDateStr(endDate),
        initial_deposit: selectedPackage.id === 'PACKAGE_1' ? depositAmount : 0,
      });

      setOnboardResult(response.data.data);
      setShowSuccessModal(true);
    } catch (err) {
      const msg = err.response?.data?.message || 'Terjadi kesalahan saat pendaftaran. Silakan coba lagi.';
      setFormError(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const formatCurrency = (n) => new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(n);
  const formatDateStr = (date) => date ? `${date.getDate()} ${MONTHS[date.getMonth()].substring(0, 3)} ${date.getFullYear()}` : '—';

  return (
    <section className="pricing-section" id="pricing">
      <div className="container">
        {/* Header */}
        <div className="section-header">
          <span className="section-badge">💎 PILIH PAKET & MULAI</span>
          <h2 className="section-title">
            Pilih Paket <span className="gradient-text">Terbaik untuk Anda</span>
          </h2>
          <p className="section-subtitle">
            3 paket fleksibel untuk setiap skala event. Mulai dari pay-per-ticket hingga enterprise.
          </p>
        </div>

        {/* Step Indicator */}
        <div className="pricing-steps-bar">
          <div className={`pricing-step-indicator ${step >= 1 ? 'active' : ''}`}>
            <div className="step-dot">1</div>
            <span>Pilih Paket</span>
          </div>
          <div className="step-connector" />
          <div className={`pricing-step-indicator ${step >= 2 ? 'active' : ''}`}>
            <div className="step-dot">2</div>
            <span>Durasi & Deposit</span>
          </div>
          <div className="step-connector" />
          <div className={`pricing-step-indicator ${step >= 3 ? 'active' : ''}`}>
            <div className="step-dot">3</div>
            <span>Daftar</span>
          </div>
        </div>

        {/* ===== STEP 1: Package Selection Cards ===== */}
        <div className="pricing-cards-grid stagger-children">
          {PACKAGES.map(pkg => (
            <div
              key={pkg.id}
              className={`pricing-pkg-card glass-card ${selectedPackage?.id === pkg.id ? 'pkg-selected' : ''} ${pkg.recommended ? 'pkg-recommended' : ''}`}
              style={{ '--pkg-color': pkg.color }}
            >
              {pkg.recommended && <div className="pkg-badge">MOST POPULAR</div>}
              <div className="pkg-header">
                <div className="pkg-icon-wrap" style={{ background: `${pkg.color}18`, color: pkg.color }}>
                  <pkg.icon size={24} />
                </div>
                <div>
                  <h3 className="pkg-name">{pkg.name}</h3>
                  <span className="pkg-subtitle">{pkg.subtitle} — {pkg.tagline}</span>
                </div>
              </div>

              <div className="pkg-price-row">
                <span className="pkg-price">{pkg.price}</span>
                <span className="pkg-price-suffix">{pkg.priceSuffix}</span>
              </div>

              <div className="pkg-ticket-fee">
                <FiCreditCard size={14} />
                <span>Fee Tiket: <strong>{pkg.ticketFee}</strong></span>
              </div>

              <div className="pkg-event-limit">
                <span className="pkg-limit-badge">{pkg.maxEvents} Event Aktif</span>
              </div>

              <ul className="pkg-features">
                {pkg.features.map((f, i) => (
                  <li key={i}><FiCheck size={14} className="pkg-check" /> {f}</li>
                ))}
              </ul>

              <button
                className={`pkg-select-btn ${selectedPackage?.id === pkg.id ? 'pkg-btn-active' : ''}`}
                onClick={() => selectPackage(pkg)}
              >
                {selectedPackage?.id === pkg.id ? (
                  <><FiCheckCircle size={16} /> Terpilih</>
                ) : (
                  <>Pilih {pkg.subtitle} <FiArrowRight size={16} /></>
                )}
              </button>
            </div>
          ))}
        </div>

        {/* ===== STEP 2: Date Picker & Deposit ===== */}
        {step >= 2 && selectedPackage && (
          <div className="calc-container animate-fadeInUp" id="pricing-step-2">
            <div className="calc-inputs-col">
              {/* Calendar */}
              <div className="calc-card glass-card">
                <div className="calc-card-header">
                  <div className="calc-step-num">2</div>
                  <div>
                    <h3 className="calc-card-title">Pilih Durasi Aktif</h3>
                    <p className="calc-card-sub">Pilih tanggal mulai & selesai masa aktif platform Anda</p>
                  </div>
                </div>

                <div className="calc-month-nav">
                  <button onClick={prevMonth} className="calc-nav-btn" type="button" aria-label="Bulan Lalu"><FiChevronLeft size={18} /></button>
                  <span className="calc-month-title">{MONTHS[currentMonth]} {currentYear}</span>
                  <button onClick={nextMonth} className="calc-nav-btn" type="button" aria-label="Bulan Depan"><FiChevronRight size={18} /></button>
                </div>

                <div className="calc-grid calc-days-header">
                  {DAYS.map(d => <div key={d} className="calc-day-name">{d}</div>)}
                </div>

                <div className="calc-grid calc-dates-grid">
                  {Array.from({ length: firstDayOfMonth }).map((_, i) => (
                    <div key={`emp-${i}`} className="calc-date-cell empty" />
                  ))}
                  {Array.from({ length: daysInMonth }).map((_, i) => {
                    const day = i + 1;
                    const past = isPast(day);
                    return (
                      <button
                        key={day}
                        type="button"
                        className={`calc-date-cell ${past ? 'past' : ''} ${isStart(day) ? 'start' : ''} ${isEnd(day) ? 'end' : ''} ${isInRange(day) ? 'range' : ''} ${isToday(day) ? 'today' : ''}`}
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

                <div className="calc-selected-dates-bar">
                  <div className="date-box">
                    <span className="lbl">TANGGAL MULAI</span>
                    <span className="val">{formatDateStr(startDate)}</span>
                  </div>
                  <div className="arrow">➔</div>
                  <div className="date-box">
                    <span className="lbl">TANGGAL SELESAI</span>
                    <span className="val">{formatDateStr(endDate)}</span>
                  </div>
                  <div className="duration-badge">
                    <FiCalendar size={13} />
                    <span>{duration} Hari ({durationMonths} Bulan)</span>
                  </div>
                </div>
              </div>

              {/* Deposit (PACKAGE_1 only) */}
              {selectedPackage.id === 'PACKAGE_1' && (
                <div className="calc-card glass-card">
                  <div className="calc-card-header">
                    <div className="calc-step-num"><FiCreditCard size={15} /></div>
                    <div>
                      <h3 className="calc-card-title">Nominal Deposit Awal</h3>
                      <p className="calc-card-sub">Min. Rp 100.000 — Fee Rp 2.000 dipotong per tiket terjual.</p>
                    </div>
                  </div>

                  <div className="calc-deposit-presets">
                    {DEPOSIT_PRESETS.map(preset => (
                      <button
                        key={preset}
                        type="button"
                        className={`calc-preset-btn ${depositAmount === preset ? 'active' : ''}`}
                        onClick={() => handleDepositPreset(preset)}
                      >
                        {formatCurrency(preset)}
                      </button>
                    ))}
                  </div>

                  <div className="calc-field-group">
                    <label className="calc-field-label">Atau Nominal Kustom (Rp)</label>
                    <div className="calc-input-icon-wrap">
                      <FiCreditCard size={16} className="icon" />
                      <input
                        type="text"
                        className="calc-text-input"
                        value={customDeposit}
                        onChange={handleCustomDepositChange}
                        placeholder="Contoh: 100000"
                      />
                    </div>
                    {depositAmount < MIN_DEPOSIT && (
                      <span className="calc-error-msg">⚠️ Minimal deposit adalah Rp 100.000</span>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Invoice Preview & Action (Right Column) */}
            <div className="calc-summary-col">
              <div className="calc-card glass-card-strong calc-sticky-card">
                <div className="calc-summary-header">
                  <h3>Ringkasan Paket</h3>
                  <span className="pkg-type-badge" style={{ color: selectedPackage.color, borderColor: `${selectedPackage.color}40`, background: `${selectedPackage.color}10` }}>
                    {selectedPackage.subtitle}
                  </span>
                </div>

                <div className="calc-breakdown">
                  <div className="calc-row">
                    <span className="lbl">Paket</span>
                    <span className="val">{selectedPackage.name} ({selectedPackage.subtitle})</span>
                  </div>
                  <div className="calc-row">
                    <span className="lbl">Durasi</span>
                    <span className="val">{duration} Hari ({durationMonths} Bulan)</span>
                  </div>
                  <div className="calc-row">
                    <span className="lbl">Maks Event Aktif</span>
                    <span className="val">{selectedPackage.maxEvents} Event</span>
                  </div>
                  <div className="calc-row">
                    <span className="lbl">Fee per Tiket</span>
                    <span className="val">{selectedPackage.ticketFee}</span>
                  </div>

                  {selectedPackage.id === 'PACKAGE_1' ? (
                    <>
                      <div className="calc-row">
                        <span className="lbl">Deposit Awal</span>
                        <span className="val">{formatCurrency(depositAmount)}</span>
                      </div>
                      <div className="calc-row-sub">Fee Rp 2.000 dipotong dari deposit per tiket terjual</div>
                    </>
                  ) : (
                    <>
                      <div className="calc-row">
                        <span className="lbl">Biaya Bulanan</span>
                        <span className="val">{formatCurrency(5000000)}</span>
                      </div>
                      <div className="calc-row">
                        <span className="lbl">Total ({durationMonths} bln)</span>
                        <span className="val">{formatCurrency(5000000 * durationMonths)}</span>
                      </div>
                    </>
                  )}

                  <div className="calc-divider" />

                  <div className="calc-row total">
                    <span className="lbl-total">TOTAL BAYAR</span>
                    <span className="val-total">{formatCurrency(getTotalCost())}</span>
                  </div>
                </div>

                <div style={{
                  padding: '10px 12px',
                  background: 'rgba(94, 173, 182, 0.08)',
                  borderRadius: 'var(--radius-md)',
                  border: '1px solid var(--border-glass)',
                  fontSize: '11.5px',
                  color: 'var(--text-secondary)',
                  lineHeight: '1.45',
                  marginTop: '12px',
                  marginBottom: '16px'
                }}>
                  <FiInfo size={13} style={{ color: 'var(--accent-primary)', verticalAlign: 'middle', marginRight: '6px' }} />
                  {selectedPackage.id === 'PACKAGE_1'
                    ? 'Deposit awal dibayarkan satu kali. Fee platform Rp 2.000 dipotong per tiket terjual dari saldo deposit.'
                    : 'Pembayaran flat bulanan. Tidak ada fee per tiket. Subdomain langsung aktif setelah pembayaran.'}
                </div>

                <button className="btn-primary calc-continue-btn" onClick={goToStep3} type="button">
                  Lanjut ke Registrasi <FiArrowRight size={17} />
                </button>
                {formError && step === 2 && <p className="calc-error-msg" style={{ textAlign: 'center', marginTop: 8 }}>{formError}</p>}
              </div>
            </div>
          </div>
        )}

        {/* ===== STEP 3: Public Onboarding Form (NO Password, NO Subdomain) ===== */}
        {step >= 3 && selectedPackage && (
          <div className="calc-register-section animate-fadeInUp" id="pricing-step-3">
            <div className="calc-card glass-card-strong calc-register-card">
              <div className="calc-card-header">
                <div className="calc-step-num">3</div>
                <div>
                  <h3 className="calc-card-title">Konfirmasi & Data Pemesan</h3>
                  <p className="calc-card-sub">
                    Isi kontak resmi Anda. Kredensial login & subdomain akan diprovisi oleh tim Super Admin dan dikirimkan via WhatsApp & Email.
                  </p>
                </div>
              </div>

              {/* Informational Provisioning Notice */}
              <div style={{
                margin: '16px 0 24px',
                padding: '14px 18px',
                background: 'rgba(59, 130, 246, 0.08)',
                border: '1px solid rgba(59, 130, 246, 0.25)',
                borderRadius: 'var(--radius-md)',
                display: 'flex',
                gap: '12px',
                alignItems: 'flex-start'
              }}>
                <FiShield size={20} style={{ color: '#3b82f6', flexShrink: 0, marginTop: '2px' }} />
                <div style={{ fontSize: '13px', color: 'var(--text-secondary)', lineHeight: '1.5' }}>
                  <strong style={{ color: '#60a5fa', display: 'block', marginBottom: '2px' }}>
                    Alur Provisi Kredensial Manual:
                  </strong>
                  Anda tidak perlu membuat password atau subdomain sekarang. Setelah pembayaran dikonfirmasi,
                  <strong> Super Admin</strong> akan menyetujui, menetapkan subdomain unik Anda, dan mengirimkan
                  <strong> username & kata sandi sementara</strong> langsung ke WhatsApp dan Email resmi Anda.
                </div>
              </div>

              <form onSubmit={handleFormSubmit} className="calc-form">
                <div className="calc-form-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))' }}>
                  <div className="calc-field-group">
                    <label className="calc-field-label">Nama Lengkap</label>
                    <div className="calc-input-icon-wrap">
                      <FiUser size={16} className="icon" />
                      <input
                        type="text"
                        className="calc-text-input"
                        placeholder="Contoh: Aulia Rahma"
                        value={contactName}
                        onChange={(e) => setContactName(e.target.value)}
                        required
                      />
                    </div>
                  </div>

                  <div className="calc-field-group">
                    <label className="calc-field-label">Nama Event Organizer / Bisnis</label>
                    <div className="calc-input-icon-wrap">
                      <FiUser size={16} className="icon" />
                      <input
                        type="text"
                        className="calc-text-input"
                        placeholder="Contoh: Budi Entertainment Group"
                        value={businessName}
                        onChange={(e) => setBusinessName(e.target.value)}
                        required
                      />
                    </div>
                  </div>

                  <div className="calc-field-group">
                    <label className="calc-field-label">Email Penanggung Jawab</label>
                    <div className="calc-input-icon-wrap">
                      <FiMail size={16} className="icon" />
                      <input
                        type="email"
                        className="calc-text-input"
                        placeholder="budi@eventorganizer.id"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        required
                      />
                    </div>
                  </div>

                  <div className="calc-field-group" style={{ gridColumn: '1 / -1' }}>
                    <label className="calc-field-label">Nomor WhatsApp Aktif (Untuk Pengiriman Akun)</label>
                    <div className="calc-input-icon-wrap">
                      <FiPhone size={16} className="icon" />
                      <input
                        type="tel"
                        className="calc-text-input"
                        placeholder="Contoh: 081234567890 (Kredensial dikirim ke nomor ini)"
                        value={whatsappNumber}
                        onChange={(e) => setWhatsappNumber(e.target.value)}
                        required
                      />
                    </div>
                    <span style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '4px', display: 'block' }}>
                      * Pastikan nomor WhatsApp aktif untuk menerima URL portal login & kredensial.
                    </span>
                  </div>
                </div>

                {formError && <p className="calc-error-msg" style={{ marginTop: 12 }}>{formError}</p>}

                <button type="submit" className="btn-primary calc-submit-btn" disabled={isSubmitting} style={{ marginTop: '20px' }}>
                  {isSubmitting ? (
                    'Mencatat Pesanan & Menghubungi Admin...'
                  ) : (
                    <>KIRIM PESANAN & BAYAR {formatCurrency(getTotalCost())} <FiArrowRight size={18} /></>
                  )}
                </button>
              </form>

              <div className="calc-guarantee-note">
                <FiClock size={14} />
                <span>Verifikasi cepat oleh Super Admin. Kredensial dikirimkan maksimal dalam hitungan menit.</span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Success Onboarding Modal */}
      {showSuccessModal && (
        <div className="calc-modal-overlay" onClick={() => setShowSuccessModal(false)}>
          <div className="calc-modal glass-card-strong animate-fadeInUp" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '540px' }}>
            <button className="calc-modal-close" onClick={() => setShowSuccessModal(false)}>✕</button>

            <div className="calc-modal-icon">
              <FiCheckCircle size={36} />
            </div>

            <h3 className="calc-modal-title">Pesanan Berhasil Dicatat! 🎉</h3>
            <p className="calc-modal-sub">
              Terima kasih, <strong>{businessName || 'Event Organizer'}</strong>! Data onboarding Anda telah tersimpan di sistem L'OrdalTre.in.
            </p>

            <div style={{
              margin: '16px 0',
              padding: '12px 16px',
              borderRadius: 'var(--radius-md)',
              background: 'rgba(234, 179, 8, 0.12)',
              border: '1px solid rgba(234, 179, 8, 0.3)',
              textAlign: 'left',
              fontSize: '13px'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#eab308', fontWeight: 'bold', marginBottom: '6px' }}>
                <FiClock size={16} /> STATUS: MENUNGGU PROVISI SUPER ADMIN
              </div>
              <p style={{ color: 'var(--text-secondary)', margin: 0, lineHeight: 1.5 }}>
                Super Admin akan memeriksa pendaftaran dan menerbitkan <strong>username @ordaldalam.in</strong> serta <strong>password sementara</strong> Anda.
                Detail lengkap akan dikirimkan otomatis ke email: <strong>{email}</strong> dan nomor WhatsApp: <strong>{whatsappNumber}</strong>.
              </p>
            </div>

            <div className="calc-modal-summary-box">
              <div className="row">
                <span>Paket Langganan:</span>
                <strong>{selectedPackage?.name} ({selectedPackage?.subtitle})</strong>
              </div>
              <div className="row">
                <span>Durasi Aktif:</span>
                <strong>{formatDateStr(startDate)} — {formatDateStr(endDate)} ({durationMonths} Bulan)</strong>
              </div>
              <div className="row">
                <span>Maksimal Event:</span>
                <strong>{selectedPackage?.maxEvents} Event Aktif</strong>
              </div>
              <div className="row total">
                <span>Total Biaya / Deposit:</span>
                <strong>{formatCurrency(getTotalCost())}</strong>
              </div>
            </div>

            <div className="calc-modal-actions">
              <button
                type="button"
                className="calc-modal-home-btn"
                onClick={() => {
                  setShowSuccessModal(false);
                  setStep(1);
                  setContactName('');
                  setBusinessName('');
                  setEmail('');
                  setWhatsappNumber('');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
              >
                Kembali ke Beranda
              </button>
              <button
                type="button"
                className="btn-primary calc-modal-login-btn"
                onClick={() => {
                  setShowSuccessModal(false);
                  navigate('/login');
                }}
              >
                Masuk ke Login <FiArrowRight size={16} />
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
