import { useState, useRef, useEffect } from 'react';
import { FiArrowUp, FiX, FiRefreshCw, FiChevronDown } from 'react-icons/fi';
import api from '../services/api';
import './AiChatWidget.css';

// Clean inline + list markdown formatter (**bold**, *italic*, bullet & numbered lines)
function FormattedText({ text }) {
  const lines = String(text || '').split('\n');

  const renderInline = (str) => {
    const tokens = str.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g);
    return tokens.map((tok, i) => {
      if (tok.startsWith('**') && tok.endsWith('**') && tok.length > 4) {
        return <strong key={i}>{tok.slice(2, -2)}</strong>;
      }
      if (tok.startsWith('*') && tok.endsWith('*') && tok.length > 2) {
        return <em key={i}>{tok.slice(1, -1)}</em>;
      }
      return <span key={i}>{tok}</span>;
    });
  };

  return (
    <div className="aic-rich">
      {lines.map((rawLine, idx) => {
        const trimmed = rawLine.trim();
        if (!trimmed) {
          return <div key={idx} className="aic-spacer" />;
        }
        if (/^---+$/.test(trimmed)) {
          return <hr key={idx} className="aic-divider" />;
        }
        const headingMatch = trimmed.match(/^#{1,4}\s+(.*)$/);
        if (headingMatch) {
          return (
            <div key={idx} className="aic-heading">
              {renderInline(headingMatch[1])}
            </div>
          );
        }
        const bulletMatch = trimmed.match(/^(?:•|-|\*)\s+(.*)$/);
        if (bulletMatch) {
          return (
            <div key={idx} className="aic-bullet-row">
              <span className="aic-bullet-dot" aria-hidden="true" />
              <span>{renderInline(bulletMatch[1])}</span>
            </div>
          );
        }
        const numMatch = trimmed.match(/^(\d+)\.\s+(.*)$/);
        if (numMatch) {
          return (
            <div key={idx} className="aic-num-row">
              <span className="aic-num-badge">{numMatch[1]}</span>
              <span>{renderInline(numMatch[2])}</span>
            </div>
          );
        }
        return (
          <p key={idx} className="aic-para">
            {renderInline(rawLine)}
          </p>
        );
      })}
    </div>
  );
}

// Minimal crisp 4-point star vector for the Ordal AI Orb
function AiSparkIcon({ size = 14 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M12 2L14.4 9.6L22 12L14.4 14.4L12 22L9.6 14.4L2 12L9.6 9.6L12 2Z"
        fill="currentColor"
      />
    </svg>
  );
}

export default function AiChatWidget({
  page = 'landing',
  eventId = null,
  eventName = null,
  tenantName = null,
}) {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [engineTag, setEngineTag] = useState('Gemini AI');
  const bodyRef = useRef(null);
  const sheetInputRef = useRef(null);

  const welcomeText =
    page === 'event' && eventName
      ? `Halo! Saya **Ordal AI**, asisten pintar untuk **${eventName}**. Tanyakan harga & sisa kuota tiket, hitung total bayar, rute lokasi, atau cara bayar Midtrans.`
      : `Halo! Saya **Ordal AI**, asisten pintar **L'OrdalTre.in**. Mau cari event seru, hitung estimasi tiket, tanya paket sewa EO, atau butuh bantuan? Tanyakan apa saja!`;

  const [messages, setMessages] = useState([
    { id: 'welcome', role: 'assistant', text: welcomeText },
  ]);

  useEffect(() => {
    setMessages([{ id: `welcome-${eventId || page}`, role: 'assistant', text: welcomeText }]);
  }, [eventId, eventName, page, welcomeText]);

  useEffect(() => {
    if (bodyRef.current) {
      bodyRef.current.scrollTop = bodyRef.current.scrollHeight;
    }
  }, [messages, sending, open]);

  useEffect(() => {
    if (open) {
      const timer = setTimeout(() => sheetInputRef.current?.focus(), 160);
      return () => clearTimeout(timer);
    }
  }, [open]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && open) setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  const quickPrompts =
    page === 'event'
      ? [
          'Harga & sisa kuota tiket?',
          'Jadwal & lokasi acara?',
          'Cara bayar Midtrans & E-Ticket?',
          'Apakah tiket bisa refund?',
        ]
      : [
          'Event apa yang lagi aktif?',
          'Bandingkan paket sewa EO',
          'Cara beli tiket & bayar QRIS?',
          'E-Ticket dikirim ke mana?',
        ];

  const sendMessage = async (textOverride) => {
    const raw = (textOverride ?? input).trim();
    if (!raw || sending) return;

    if (!open) setOpen(true);

    const userMsg = { id: `u-${Date.now()}`, role: 'user', text: raw };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    if (!textOverride) setInput('');
    setSending(true);

    try {
      const res = await api.post('/public/chat', {
        message: raw,
        history: nextHistory.slice(-12).map((m) => ({ role: m.role, text: m.text })),
        context: { page, eventId, eventName, tenantName },
      });
      const replyText =
        res.data?.data?.reply ||
        'Maaf, saya belum bisa memproses pesan itu. Coba tanyakan dengan kalimat lain ya!';
      if (res.data?.data?.engine === 'GEMINI_AI') {
        setEngineTag('Gemini AI');
      }
      setMessages((prev) => [
        ...prev,
        { id: `a-${Date.now()}`, role: 'assistant', text: replyText },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: 'assistant',
          text: 'Koneksi ke server asisten sedang terganggu. Silakan coba lagi sebentar atau hubungi admin via WhatsApp.',
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  const handleReset = () => {
    setMessages([{ id: `welcome-${Date.now()}`, role: 'assistant', text: welcomeText }]);
  };

  return (
    <div className={`aic-dock-root ${open ? 'is-expanded' : ''}`}>
      {/* Subtle backdrop blur tap-to-close on mobile when open */}
      {open && (
        <div
          className="aic-backdrop"
          onClick={() => setOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Expanded Bottom-Center Spatial Glass AI Sheet */}
      {open && (
        <div className="aic-sheet" role="dialog" aria-label="Ordal AI Assistant">
          {/* Translucent Frosted Header */}
          <div className="aic-sheet-head">
            <div className="aic-sheet-brand">
              <div className="aic-orb aic-orb-sm">
                <AiSparkIcon size={14} />
              </div>
              <div className="aic-sheet-title">
                <div className="aic-title-row">
                  <strong>Ordal AI</strong>
                  <span className="aic-model-pill">
                    <i className="aic-live-dot" />
                    {engineTag}
                  </span>
                </div>
                <span className="aic-sheet-sub">
                  {page === 'event' && eventName
                    ? `Konteks aktif · ${eventName}`
                    : 'Asisten pintar L\u2019OrdalTre.in'}
                </span>
              </div>
            </div>

            <div className="aic-sheet-actions">
              <button
                type="button"
                className="aic-glass-icon"
                onClick={handleReset}
                title="Mulai obrolan baru"
                aria-label="Reset chat"
              >
                <FiRefreshCw size={14} />
              </button>
              <button
                type="button"
                className="aic-glass-icon"
                onClick={() => setOpen(false)}
                title="Tutup"
                aria-label="Tutup chat"
              >
                <FiChevronDown size={17} />
              </button>
            </div>
          </div>

          {/* Messages Stream */}
          <div className="aic-sheet-body" ref={bodyRef}>
            {messages.map((m) => (
              <div key={m.id} className={`aic-msg ${m.role === 'user' ? 'is-user' : 'is-bot'}`}>
                {m.role === 'assistant' && (
                  <div className="aic-msg-orb" aria-hidden="true">
                    <AiSparkIcon size={11} />
                  </div>
                )}
                <div className="aic-bubble">
                  <FormattedText text={m.text} />
                </div>
              </div>
            ))}

            {sending && (
              <div className="aic-msg is-bot">
                <div className="aic-msg-orb is-thinking" aria-hidden="true">
                  <AiSparkIcon size={11} />
                </div>
                <div className="aic-bubble aic-typing" aria-label="Ordal AI sedang berpikir">
                  <span />
                  <span />
                  <span />
                </div>
              </div>
            )}

            {messages.length <= 2 && !sending && (
              <div className="aic-quick-section">
                <span className="aic-quick-label">Saran pertanyaan cepat</span>
                <div className="aic-quick-wrap">
                  {quickPrompts.map((q) => (
                    <button
                      key={q}
                      type="button"
                      className="aic-quick-pill"
                      onClick={() => sendMessage(q)}
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Floating Glass Composer inside Sheet */}
          <form
            className="aic-composer"
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage();
            }}
          >
            <input
              ref={sheetInputRef}
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={
                page === 'event' && eventName
                  ? `Tanya soal ${eventName}...`
                  : 'Tanya Ordal AI apa saja...'
              }
              disabled={sending}
            />
            <button
              type="submit"
              className="aic-send-btn"
              disabled={!input.trim() || sending}
              aria-label="Kirim pesan"
            >
              <FiArrowUp size={17} />
            </button>
          </form>
        </div>
      )}

      {/* Closed State: Sleek Bottom-Center Spatial Glass AI Command Dock */}
      {!open && (
        <form
          className="aic-command-bar"
          onSubmit={(e) => {
            e.preventDefault();
            if (input.trim()) {
              sendMessage();
            } else {
              setOpen(true);
            }
          }}
        >
          <button
            type="button"
            className="aic-orb aic-orb-dock"
            onClick={() => setOpen(true)}
            aria-label="Buka Ordal AI"
          >
            <AiSparkIcon size={15} />
          </button>

          <input
            type="text"
            className="aic-dock-input"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onClick={() => {
              if (!input.trim()) setOpen(true);
            }}
            placeholder={
              page === 'event' && eventName
                ? `Tanya AI soal ${eventName}...`
                : 'Tanya Ordal AI apa saja...'
            }
            aria-label="Tanya Ordal AI"
          />

          <button
            type="submit"
            className="aic-dock-submit"
            aria-label={input.trim() ? 'Kirim ke Ordal AI' : 'Buka Ordal AI'}
          >
            <FiArrowUp size={16} />
          </button>
        </form>
      )}
    </div>
  );
}
