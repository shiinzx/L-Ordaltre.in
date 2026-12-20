const pool = require('../config/db');

const formatRp = (num) => {
  const n = Number(num || 0);
  if (n === 0) return 'GRATIS';
  return 'Rp ' + n.toLocaleString('id-ID');
};

const formatDateId = (dt) => {
  if (!dt) return 'Segera diumumkan';
  return new Date(dt).toLocaleDateString('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
};

const formatTimeId = (dt) => {
  if (!dt) return '';
  return new Date(dt).toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Jakarta',
  }) + ' WIB';
};

/**
 * Fetch rich live context from MySQL:
 * - Current event details + full ticket tiers + transport/community links
 * - All active events on platform + their ticket tiers & live status
 */
const loadLiveContext = async ({ page, eventId }) => {
  const ctx = {
    event: null,
    tiers: [],
    activeEvents: [],
    tiersByEvent: {},
  };

  try {
    if (eventId) {
      const [evRows] = await pool.query(
        `SELECT e.event_id, e.event_name, e.category, e.event_date, e.event_end_date, e.venue_name, e.description,
                e.maps_url, e.whatsapp_group_url, e.gojek_url, e.grab_url, e.social_media,
                e.is_active, t.name AS organizer_name, t.domain_name
         FROM event e
         LEFT JOIN tenant t ON e.tenant_id = t.tenant_id
         WHERE e.event_id = ? LIMIT 1`,
        [eventId]
      );
      if (evRows.length > 0) {
        ctx.event = evRows[0];
        const [tierRows] = await pool.query(
          `SELECT tier_name, price, total_quota, available_quota, max_purchase_limit, start_sales_date, end_sales_date
           FROM ticket_tier WHERE event_id = ? ORDER BY price ASC`,
          [eventId]
        );
        ctx.tiers = tierRows;
      }
    }

    // Always load active events catalog so AI can cross-recommend or answer general queries
    const [evList] = await pool.query(
      `SELECT e.event_id, e.event_name, e.category, e.event_date, e.event_end_date, e.venue_name, e.description,
              t.name AS organizer_name, t.domain_name,
              MIN(tt.price) AS min_price, MAX(tt.price) AS max_price,
              SUM(tt.available_quota) AS total_quota
       FROM event e
       LEFT JOIN tenant t ON e.tenant_id = t.tenant_id
       LEFT JOIN ticket_tier tt ON e.event_id = tt.event_id
       WHERE e.is_active = 1
       GROUP BY e.event_id
       ORDER BY e.event_date DESC
       LIMIT 10`
    );
    ctx.activeEvents = evList;

    if (evList.length > 0) {
      const ids = evList.map((e) => e.event_id);
      const [allTiers] = await pool.query(
        `SELECT event_id, tier_name, price, available_quota, max_purchase_limit
         FROM ticket_tier WHERE event_id IN (?) ORDER BY price ASC`,
        [ids]
      );
      for (const tr of allTiers) {
        if (!ctx.tiersByEvent[tr.event_id]) ctx.tiersByEvent[tr.event_id] = [];
        ctx.tiersByEvent[tr.event_id].push(tr);
      }
    }
  } catch (err) {
    console.warn('[chatbotController] DB context warning:', err.message);
  }

  return ctx;
};

/**
 * Call official Google Gemini API (gemini-3.5-flash-lite) if GEMINI_API_KEY is configured
 */
const askGemini = async ({ message, history = [], systemPrompt }) => {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) return null;

  const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const contents = [];
  const recent = Array.isArray(history) ? history.slice(-12) : [];
  for (const h of recent) {
    if (!h?.text) continue;
    contents.push({
      role: h.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: String(h.text).slice(0, 1500) }],
    });
  }
  contents.push({
    role: 'user',
    parts: [{ text: String(message).slice(0, 2000) }],
  });

  const resp = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      system_instruction: { parts: [{ text: systemPrompt }] },
      contents,
      generationConfig: {
        temperature: 0.6,
        topP: 0.9,
        maxOutputTokens: 750,
      },
    }),
  });

  if (!resp.ok) {
    const errText = await resp.text().catch(() => '');
    throw new Error(`Gemini HTTP ${resp.status}: ${errText.slice(0, 180)}`);
  }

  const data = await resp.json();
  const parts = data?.candidates?.[0]?.content?.parts || [];
  const reply = parts.map((p) => p.text || '').join('').trim();
  return reply || null;
};

/**
 * Smart built-in Indonesian assistant (fallback if Gemini API is temporarily unreachable)
 */
const buildFallbackReply = (message, ctx) => {
  const q = String(message || '').toLowerCase();

  if (/^(halo|hai|hi|hello|p|permisi|selamat\s+(pagi|siang|sore|malam))/.test(q.trim())) {
    if (ctx.event) {
      return `Halo! Saya **Ordal AI**, asisten pintar untuk **${ctx.event.event_name}**. Mau tanya harga & sisa kuota tiket, rute lokasi, cara bayar Midtrans, atau E-Ticket? Langsung tanyakan saja!`;
    }
    return `Halo! Saya **Ordal AI**, asisten pintar **L'OrdalTre.in**. Mau cari rekomendasi event, hitung estimasi tiket, tanya paket sewa EO, atau butuh bantuan pembayaran? Tanyakan apa saja!`;
  }

  if (ctx.event && /(harga|tiket|kuota|tier|vip|presale|reguler|berapa|sisa|masih ada)/.test(q)) {
    const isEnded = ctx.event.event_date && new Date(ctx.event.event_date).getTime() < Date.now();
    if (isEnded) {
      return `Untuk **${ctx.event.event_name}**, jadwal acara sudah selesai (${formatDateId(ctx.event.event_date)}), jadi penjualan tiket sudah ditutup otomatis oleh sistem.`;
    }
    if (ctx.tiers.length === 0) {
      return `Event **${ctx.event.event_name}** belum memiliki kategori tiket aktif saat ini.`;
    }
    const list = ctx.tiers
      .map((t) => `• **${t.tier_name}**: ${formatRp(t.price)} (Sisa ${t.available_quota ?? 0} kuota · Maks. ${t.max_purchase_limit || 5}/transaksi)`)
      .join('\n');
    return `Berikut daftar tiket resmi **${ctx.event.event_name}**:\n\n${list}\n\nPilih tier di halaman ini, login pakai Google, lalu lanjut pembayaran via Midtrans ya!`;
  }

  if (ctx.event && /(jadwal|tanggal|kapan|jam|lokasi|venue|dimana|di mana|alamat|tempat|rute|grab|gojek)/.test(q)) {
    return `Detail **${ctx.event.event_name}** (oleh **${ctx.event.organizer_name || 'EO Resmi'}**):\n• **Tanggal:** ${formatDateId(ctx.event.event_date)} (${formatTimeId(ctx.event.event_date)})\n• **Venue:** ${ctx.event.venue_name || 'Sesuai info penyelenggara'}\n• **Kategori:** ${ctx.event.category || 'Event'}`;
  }

  if (/(bayar|pembayaran|midtrans|qris|va|virtual account|gopay|cara beli|beli tiket|checkout|nik)/.test(q)) {
    return `Langkah beli tiket di **L'OrdalTre.in**:\n1. Pilih kategori & jumlah tiket.\n2. Klik **Login Sekarang** pakai akun **Google**, lalu lengkapi biodata (Nama, Email, WA, & 16 digit NIK anti-calo).\n3. Klik **Lanjut Pembayaran** → pilih metode di **Midtrans** (QRIS, Virtual Account, E-Wallet, atau Kartu).\n4. Setelah lunas, **E-Ticket QR Code** otomatis terbit & terkirim ke email kamu.`;
  }

  if (/(e-ticket|eticket|qr|barcode|email|belum masuk|spam|check-in|scan|gate)/.test(q)) {
    return `Setelah pembayaran lunas, **E-Ticket resmi ber-QR Code** langsung muncul di layar dan dikirim otomatis ke email kamu.\n• Belum lihat emailnya? Cek folder **Spam / Promosi**.\n• Saat hari-H, naikkan kecerahan layar HP lalu tunjukkan QR ke petugas gate.`;
  }

  if (/(refund|kembali|batal|cancel|uang kembali|tukar)/.test(q)) {
    return `Pembayaran tiket yang sudah berhasil bersifat **non-refundable** (tidak dapat dikembalikan) kecuali ada kebijakan khusus dari Event Organizer penyelenggara. Pastikan jadwal & data diri sudah benar sebelum checkout ya!`;
  }

  if (/(paket|sewa|harga eo|langganan|daftar eo|buat event|jadi eo|deposit|subdomain)/.test(q)) {
    return `Tersedia 3 paket sewa untuk **Event Organizer** di **L'OrdalTre.in**:\n• **Paket 1 (Standard):** Rp 0/bulan, fee Rp 2.000/tiket (potong dari deposit awal min. Rp 100.000), maks. 2 event aktif.\n• **Paket 2 (Pro):** Rp 5.000.000/bulan flat, **Rp 0 fee tiket**, maks. 6 event aktif, subdomain & custom domain.\n• **Paket 3 (Enterprise):** **Rp 0 fee tiket**, maks. 10 event aktif, multi-staff scanner & dukungan prioritas.`;
  }

  if (/(event apa|acara apa|ada event|jadwal event|daftar event|konser|festival)/.test(q)) {
    if (ctx.activeEvents.length === 0) {
      return `Saat ini belum ada event aktif yang dipublikasikan. Pantau terus bagian **Jelajahi Event** di beranda ya!`;
    }
    const items = ctx.activeEvents
      .slice(0, 6)
      .map((e) => `• **${e.event_name}** (${e.category || 'Event'}) — ${e.venue_name || 'Venue'} · ${formatDateId(e.event_date)} · Mulai ${formatRp(e.min_price)}`)
      .join('\n');
    return `Berikut event yang terdaftar di **L'OrdalTre.in**:\n\n${items}\n\nKlik kartu tiket di bagian **Jelajahi Event** untuk melihat detail lengkapnya!`;
  }

  return `Saya **Ordal AI**, asisten pintar **L'OrdalTre.in**! Coba tanyakan seputar daftar event, harga & sisa kuota tiket, perhitungan total bayar, paket sewa EO, atau kendala pembayaran & E-Ticket.`;
};

// POST /api/public/chat
const handlePublicChat = async (req, res) => {
  try {
    const { message, history = [], context = {} } = req.body || {};
    if (!message || !String(message).trim()) {
      return res.status(400).json({ success: false, message: 'Pesan tidak boleh kosong' });
    }

    const page = context.page || 'landing';
    const eventId = context.eventId || null;
    const ctx = await loadLiveContext({ page, eventId });
    const nowMs = Date.now();
    const todayStr = `${formatDateId(new Date(nowMs))}, ${formatTimeId(new Date(nowMs))}`;

    // Format current event detail (if viewing a specific event page)
    let currentEventBlock = 'Pengguna sedang berada di halaman utama (Landing Page).';
    if (ctx.event) {
      const endRef = ctx.event.event_end_date || ctx.event.event_date;
      const isEnded = endRef && new Date(endRef).getTime() < nowMs;
      const endScheduleStr = ctx.event.event_end_date
        ? ` s/d ${formatDateId(ctx.event.event_end_date)} (${formatTimeId(ctx.event.event_end_date)})`
        : '';
      const tierSummary = ctx.tiers.length
        ? ctx.tiers
            .map(
              (t) =>
                `  - ${t.tier_name}: ${formatRp(t.price)} (Sisa ${t.available_quota ?? 0}/${t.total_quota ?? '?'} kuota, maks ${t.max_purchase_limit || 5}/transaksi)`
            )
            .join('\n')
        : '  - Belum ada kategori tiket.';
      const facilities = [
        ctx.event.maps_url ? 'Google Maps tersedia' : null,
        ctx.event.gojek_url ? 'Link rute Gojek tersedia' : null,
        ctx.event.grab_url ? 'Link rute Grab tersedia' : null,
        ctx.event.whatsapp_group_url ? 'Grup WhatsApp komunitas acara tersedia' : null,
      ].filter(Boolean);

      currentEventBlock = [
        `Pengguna sedang membuka halaman pembelian tiket event:`,
        `- Nama Event: ${ctx.event.event_name}`,
        `- Penyelenggara (EO): ${ctx.event.organizer_name || 'EO Resmi'}`,
        `- Kategori: ${ctx.event.category || 'Event'}`,
        `- Jadwal: ${formatDateId(ctx.event.event_date)} (${formatTimeId(ctx.event.event_date)})${endScheduleStr}`,
        `- Status Penjualan: ${isEnded ? 'SUDAH SELESAI / DITUTUP (waktu acara telah lewat)' : 'AKTIF / TERBUKA'}`,
        `- Venue: ${ctx.event.venue_name || '-'}`,
        `- Deskripsi: ${(ctx.event.description || 'Tidak ada deskripsi tambahan').slice(0, 400)}`,
        `- Fasilitas di halaman: ${facilities.length ? facilities.join(', ') : 'Info dasar event'}`,
        `- Daftar Tier Tiket:\n${tierSummary}`,
      ].join('\n');
    }

    // Format all active events catalog with tiers so AI can answer detailed cross-event questions
    const catalogBlock = ctx.activeEvents.length
      ? ctx.activeEvents
          .map((e) => {
            const eEndRef = e.event_end_date || e.event_date;
            const isEnded = eEndRef && new Date(eEndRef).getTime() < nowMs;
            const tiers = ctx.tiersByEvent[e.event_id] || [];
            const tierStr = tiers.length
              ? tiers.map((t) => `${t.tier_name} ${formatRp(t.price)} (sisa ${t.available_quota})`).join(', ')
              : `mulai ${formatRp(e.min_price)}`;
            return `- ${e.event_name} [${e.category || 'Event'}] oleh ${e.organizer_name || 'EO'} | Status: ${isEnded ? 'Selesai' : 'Aktif'} | ${formatDateId(e.event_date)} di ${e.venue_name || '-'} | Tiket: ${tierStr}`;
          })
          .join('\n')
      : '- Belum ada event aktif yang dipublikasikan di database.';

    const systemPrompt = [
      `Kamu adalah "Ordal AI", asisten virtual cerdas, ramah, proaktif, dan modern milik platform SaaS Event & Ticketing "L'OrdalTre.in" (Indonesia).`,
      `Waktu saat ini: ${todayStr}.`,
      ``,
      `GAYA KOMUNIKASI:`,
      `- Jawab dalam Bahasa Indonesia yang natural, hangat, cerdas, jelas, dan langsung ke inti (tidak kaku seperti robot, tidak bertele-tele).`,
      `- Gunakan format rapi: **tebal** untuk poin penting, daftar bullet (•) atau langkah bernomor (1, 2, 3) agar mudah dibaca di layar HP maupun desktop.`,
      `- Jika user bertanya perhitungan harga (misal "beli 3 tiket VIP berapa?"), HITUNGKAN secara akurat berdasarkan data tier di bawah.`,
      `- Jika user bingung memilih event atau paket EO, bantu bandingkan dan beri rekomendasi yang relevan.`,
      `- Jika status event sudah SELESAI/lewat dari waktu saat ini, sampaikan dengan jujur bahwa penjualan tiket event tersebut sudah ditutup.`,
      `- JANGAN PERNAH mengarang nama event, harga, atau kuota yang tidak ada di data live di bawah.`,
      ``,
      `PENGETAHUAN LENGKAP PLATFORM L'ORDALTRE.IN:`,
      `1. Alur Pembelian Tiket Pembeli:`,
      `   • Pilih event → klik kartu untuk melihat detail acara → klik Beli Tiket Sekarang.`,
      `   • Pilih kategori (tier) & jumlah tiket → Login 1-klik pakai akun Google → lengkapi biodata (Nama sesuai KTP, Email, WhatsApp aktif, dan 16 digit NIK untuk mencegah calo).`,
      `   • Bayar aman via Midtrans (mendukung QRIS, Virtual Account Bank, E-Wallet GoPay/OVO/Dana/ShopeePay, & Kartu).`,
      `   • Setelah lunas, E-Ticket resmi ber-QR Code otomatis muncul di layar & terkirim ke email pembeli.`,
      `   • Tersedia fitur Waiting List / Antrean otomatis jika traffic halaman sedang sangat ramai.`,
      `2. Kebijakan & Troubleshooting:`,
      `   • Pembayaran yang sudah berhasil bersifat non-refundable kecuali dinyatakan lain oleh EO penyelenggara.`,
      `   • Jika E-Ticket belum terlihat di Inbox, sarankan cek folder Spam/Promosi atau klik "Cek Ulang Status" di halaman konfirmasi pembayaran.`,
      `   • 1 QR Code hanya valid untuk 1x check-in di gate (dipindai pakai aplikasi Mobile Staff Scanner resmi L'OrdalTre.in).`,
      `3. Paket Sewa SaaS untuk Event Organizer (EO):`,
      `   • Paket 1 (Standard): Rp 0/bulan, fee Rp 2.000/tiket (dipotong dari deposit awal min. Rp 100.000), maks. 2 event aktif.`,
      `   • Paket 2 (Pro): Rp 5.000.000/bulan flat, Rp 0 fee tiket, maks. 6 event aktif, gratis subdomain & dukungan custom domain.`,
      `   • Paket 3 (Enterprise): Rp 0 fee tiket, maks. 10 event aktif, multi-staff scanner, dukungan prioritas.`,
      `   • Fitur EO: Dashboard manajemen event & kuota realtime, kustomisasi warna tema gradasi portal tiket sendiri, analitik penjualan, serta aplikasi Mobile Staff Scanner (login pakai App Access Key dari dashboard EO).`,
      `   • Cara daftar EO: pilih paket & durasi sewa di bagian Pricing beranda → isi form pendaftaran → tunggu verifikasi Super Admin → akun & kredensial dikirim otomatis ke email EO.`,
      `4. Bantuan Lanjutan: Untuk kendala transaksi spesifik (butuh cek manual Order ID / refund khusus EO), arahkan user menghubungi admin lewat tombol WhatsApp di pojok kanan bawah.`,
      ``,
      `KONTEKS HALAMAN SAAT INI (page="${page}"):`,
      currentEventBlock,
      ``,
      `KATALOG EVENT LIVE DI DATABASE:`,
      catalogBlock,
    ].join('\n');

    let reply = null;
    let engine = 'LOCAL_SMART';

    if ((process.env.GEMINI_API_KEY || '').trim()) {
      try {
        reply = await askGemini({ message, history, systemPrompt });
        if (reply) engine = 'GEMINI_AI';
      } catch (gemErr) {
        console.warn('[Ordal AI] Gemini fallback triggered:', gemErr.message);
      }
    }

    if (!reply) {
      reply = buildFallbackReply(message, ctx);
    }

    return res.json({
      success: true,
      data: {
        reply,
        engine,
      },
    });
  } catch (error) {
    console.error('Public chat error:', error);
    return res.status(500).json({
      success: false,
      message: 'Maaf, asisten sedang sibuk. Coba lagi sebentar ya.',
    });
  }
};

module.exports = { handlePublicChat };
