/**
 * emailService.js
 * Modular Nodemailer email service for L'Ordaltree.in
 *
 * Environment variables required (.env):
 *   SMTP_HOST    - e.g. smtp.gmail.com
 *   SMTP_PORT    - e.g. 465 (SSL) or 587 (TLS)
 *   SMTP_SECURE  - true for port 465 (SSL), false for 587 (STARTTLS)
 *   SMTP_USER    - Gmail address e.g. you@gmail.com
 *   SMTP_PASS    - Gmail App Password (NOT your real password)
 *   SMTP_FROM    - Display name + address e.g. "L'Ordaltree.in" <you@gmail.com>
 */

const nodemailer = require('nodemailer');
const QRCode = require('qrcode');

// ─────────────────────────────────────────────────────────────
// Transporter factory — reads from .env, no hardcoded secrets
// ─────────────────────────────────────────────────────────────
const createTransporter = () => {
  const host = process.env.SMTP_HOST || 'smtp.gmail.com';
  const port = parseInt(process.env.SMTP_PORT || '465', 10);
  const secure = process.env.SMTP_SECURE !== undefined
    ? process.env.SMTP_SECURE === 'true'
    : port === 465;

  return nodemailer.createTransport({
    host,
    port,
    secure,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
    tls: {
      // Allow self-signed certs for local dev only
      rejectUnauthorized: process.env.NODE_ENV === 'production',
    },
  });
};

// Singleton transporter – re-created if called for the first time
let _transporter = null;
const getTransporter = () => {
  if (!_transporter) _transporter = createTransporter();
  return _transporter;
};

// ─────────────────────────────────────────────────────────────
// Helper: who does the email come from?
// ─────────────────────────────────────────────────────────────
const fromAddress = () =>
  process.env.SMTP_FROM ||
  `"L'Ordaltree.in" <${process.env.SMTP_USER}>`;

// ─────────────────────────────────────────────────────────────
// HTML-based 1D Barcode Generator (Zero-dependency, pure HTML/CSS)
// Renders instantly in every email client without being blocked as a PNG!
// ─────────────────────────────────────────────────────────────
const generateBarcodeHtml = (code) => {
  const codeStr = String(code || 'ORDAL1').trim().toUpperCase();
  const patterns = {
    '0': [1, 1, 2, 2, 1, 1], '1': [2, 1, 1, 1, 2, 1], '2': [1, 2, 1, 1, 2, 1], '3': [2, 2, 1, 1, 1, 1],
    '4': [1, 1, 2, 1, 2, 1], '5': [2, 1, 2, 1, 1, 1], '6': [1, 2, 2, 1, 1, 1], '7': [1, 1, 1, 2, 2, 1],
    '8': [2, 1, 1, 2, 1, 1], '9': [1, 2, 1, 2, 1, 1], 'A': [2, 1, 1, 1, 1, 2], 'B': [1, 2, 1, 1, 1, 2],
    'C': [2, 2, 1, 1, 1, 1], 'D': [1, 1, 2, 1, 1, 2], 'E': [2, 1, 2, 1, 1, 1], 'F': [1, 2, 2, 1, 1, 1],
    'G': [1, 1, 1, 2, 1, 2], 'H': [2, 1, 1, 2, 1, 1], 'I': [1, 2, 1, 2, 1, 1], 'J': [1, 1, 2, 2, 1, 1],
    'K': [2, 1, 1, 1, 2, 1], 'L': [1, 2, 1, 1, 2, 1], 'M': [2, 2, 1, 1, 1, 2], 'N': [1, 1, 2, 1, 2, 1],
    'P': [2, 1, 2, 1, 1, 1], 'Q': [1, 2, 2, 1, 1, 1], 'R': [1, 1, 1, 2, 2, 1], 'S': [2, 1, 1, 2, 1, 1],
    'T': [1, 2, 1, 2, 1, 1], 'U': [2, 2, 1, 1, 1, 1], 'V': [1, 1, 2, 2, 1, 1], 'W': [2, 1, 1, 1, 2, 2],
    'X': [1, 2, 1, 1, 2, 2], 'Y': [2, 2, 1, 1, 2, 1], 'Z': [1, 1, 2, 2, 2, 1], '-': [1, 2, 1, 1, 1, 2]
  };

  const defaultPat = [1, 2, 1, 2, 1, 1];
  let widths = [2, 1, 1, 2]; // Start guard
  for (let i = 0; i < codeStr.length; i++) {
    const ch = codeStr[i];
    const pat = patterns[ch] || defaultPat;
    widths.push(...pat);
    widths.push(1); // Inter-character gap
  }
  widths.push(2, 1, 1, 2, 2); // Stop guard

  let isBar = true;
  let spans = '';
  for (const w of widths) {
    const bg = isBar ? '#0f172a' : '#ffffff';
    spans += `<span style="display:inline-block;width:${w * 2}px;height:44px;background-color:${bg};margin:0;padding:0;vertical-align:middle;"></span>`;
    isBar = !isBar;
  }

  return `<div style="display:inline-block;padding:12px 14px;background-color:#ffffff;border-radius:8px;line-height:0;font-size:0;white-space:nowrap;box-shadow:0 3px 10px rgba(0,0,0,0.12);max-width:100%;overflow-x:auto;">${spans}</div>`;
};

// ─────────────────────────────────────────────────────────────
// sendTicketEmail — called after order status becomes PAID
// ─────────────────────────────────────────────────────────────
const sendTicketEmail = async ({
  toEmail,
  buyerName,
  eventName,
  tierName,
  shortCode,
  eventDate,
  venueName,
}) => {
  if (!process.env.SMTP_USER || !process.env.SMTP_PASS) {
    console.warn('[emailService] SMTP_USER / SMTP_PASS not set – email skipped.');
    return false;
  }

  try {
    const cleanCode = String(shortCode || '').trim().toUpperCase();

    // Generate QR code buffer for inline CID attachment (no broken data-URI in Gmail)
    const qrBuffer = await QRCode.toBuffer(cleanCode, {
      width: 260,
      margin: 2,
      color: { dark: '#0a192f', light: '#ffffff' },
    });

    const barcodeHtml = generateBarcodeHtml(cleanCode);

    const html = buildTicketHtml({
      buyerName,
      eventName,
      tierName,
      shortCode: cleanCode,
      barcodeHtml,
      eventDate,
      venueName,
      toEmail,
    });

    const info = await getTransporter().sendMail({
      from: fromAddress(),
      to: toEmail,
      subject: `🎟️ E-Ticket Resmi: ${eventName} – L'Ordaltree.in`,
      html,
      attachments: [
        {
          filename: `ticket-qr-${cleanCode}.png`,
          content: qrBuffer,
          cid: 'ticket_qr_code',
          contentType: 'image/png',
        },
      ],
    });

    console.log(`[emailService] Ticket email sent to ${toEmail} — messageId: ${info.messageId}`);
    return true;
  } catch (err) {
    console.error('[emailService] sendTicketEmail error:', err.message);
    return false;
  }
};

// ─────────────────────────────────────────────────────────────
// testEmail — call this from test_email.js to verify SMTP setup
// ─────────────────────────────────────────────────────────────
const testEmail = async (toEmail) => {
  if (!process.env.SMTP_USER || !process.env.SMTP_PASS) {
    throw new Error('SMTP_USER and SMTP_PASS must be set in .env before testing.');
  }

  console.log(`[emailService] Sending test email to ${toEmail}…`);
  const info = await getTransporter().sendMail({
    from: fromAddress(),
    to: toEmail,
    subject: `✅ Test Email – L'Ordaltree.in SMTP OK`,
    html: `
      <div style="font-family:sans-serif;padding:30px;background:#0b1528;color:#f1f5f9;border-radius:12px;max-width:480px;margin:auto;border:1px solid #1e3a66;">
        <h2 style="color:#38bdf8;margin-top:0;">✅ SMTP Berhasil!</h2>
        <p>Konfigurasi Gmail SMTP untuk <strong>L'Ordaltree.in</strong> berjalan dengan baik.</p>
        <p style="color:#94a3b8;font-size:13px">Dikirim pada: ${new Date().toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })} WIB</p>
      </div>`,
  });

  console.log(`[emailService] Test email sent — messageId: ${info.messageId}`);
  return info;
};

// ─────────────────────────────────────────────────────────────
// buildTicketHtml — Luxury Navy Blue Theme & Mobile-Responsive
// ─────────────────────────────────────────────────────────────
const buildTicketHtml = ({
  buyerName,
  eventName,
  tierName,
  shortCode,
  barcodeHtml,
  eventDate,
  venueName,
  toEmail,
}) => {
  const formattedDate = eventDate
    ? new Date(eventDate).toLocaleDateString('id-ID', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      })
    : 'Sesuai Jadwal Resmi Acara';

  const displayName = buyerName || 'Pelanggan Setia';
  const displayEvent = eventName || 'Acara Spesial';
  const displayTier = tierName || 'General Admission';
  const displayVenue = venueName || 'Venue Resmi Acara';

  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="X-UA-Compatible" content="IE=edge">
  <title>E-Ticket Resmi – ${displayEvent}</title>
  <style type="text/css">
    body, table, td, a { -webkit-text-size-adjust: 100%; -ms-text-size-adjust: 100%; }
    table, td { mso-table-lspace: 0pt; mso-table-rspace: 0pt; }
    img { -ms-interpolation-mode: bicubic; border: 0; outline: none; text-decoration: none; }
    body { margin: 0; padding: 0; width: 100% !important; background-color: #070d19; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; }
    @media only screen and (max-width: 600px) {
      .et-wrapper { padding: 12px 8px !important; }
      .et-card { border-radius: 16px !important; }
      .et-header { padding: 24px 18px 20px !important; }
      .et-body { padding: 20px 16px !important; }
      .et-title { font-size: 20px !important; line-height: 1.3 !important; }
      .et-code { font-size: 24px !important; letter-spacing: 4px !important; }
      .et-grid-td { display: block !important; width: 100% !important; box-sizing: border-box; }
      .et-qr-img { width: 160px !important; height: 160px !important; }
    }
  </style>
</head>
<body style="margin:0;padding:0;background-color:#070d19;color:#e2e8f0;">

  <!-- Outer wrapper with deep navy gradient -->
  <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" class="et-wrapper"
    style="background: linear-gradient(180deg, #070d19 0%, #0b1528 100%); background-color: #070d19; padding: 36px 12px;">
    <tr>
      <td align="center">

        <!-- Main Card Container -->
        <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" class="et-card"
          style="max-width: 580px; width: 100%; background: #0f1f38; border: 1px solid #1e3a66; border-radius: 22px; overflow: hidden; box-shadow: 0 25px 60px rgba(0,0,0,0.55);">

          <!-- ── HEADER BANNER (L'Ordaltree.in) ── -->
          <tr>
            <td class="et-header" style="background: linear-gradient(135deg, #0a192f 0%, #1e3a8a 60%, #172554 100%); background-color: #0a192f; border-bottom: 2px solid #38bdf8; padding: 28px 28px 24px;">
              <!-- Brand row -->
              <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0">
                <tr>
                  <td align="left" style="vertical-align: middle;">
                    <div style="font-size: 24px; font-weight: 900; letter-spacing: -0.5px; color: #ffffff; text-transform: uppercase;">
                      L'Ordaltree<span style="color: #38bdf8;">.in</span>
                    </div>
                    <div style="font-size: 11px; font-weight: 600; letter-spacing: 2px; color: #94a3b8; text-transform: uppercase; margin-top: 3px;">
                      Sistem Reservasi E-Tiket Resmi
                    </div>
                  </td>
                  <td align="right" style="vertical-align: middle;">
                    <span style="display: inline-block; background: rgba(56, 189, 248, 0.15); border: 1px solid #38bdf8; color: #38bdf8; font-size: 10px; font-weight: 700; letter-spacing: 1px; padding: 5px 12px; border-radius: 999px; text-transform: uppercase;">
                      ✓ TERKONFIRMASI
                    </span>
                  </td>
                </tr>
              </table>

              <!-- Event Title on Banner -->
              <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="margin-top: 20px;">
                <tr>
                  <td align="center" style="padding-top: 6px;">
                    <span style="display: inline-block; background: #fbbf24; color: #0b132b; font-size: 11px; font-weight: 800; letter-spacing: 1.5px; padding: 4px 14px; border-radius: 6px; text-transform: uppercase; margin-bottom: 10px;">
                      ${displayTier}
                    </span>
                    <h1 class="et-title" style="margin: 0; font-size: 24px; font-weight: 800; color: #ffffff; line-height: 1.35; letter-spacing: -0.3px; text-shadow: 0 2px 8px rgba(0,0,0,0.4);">
                      ${displayEvent}
                    </h1>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- ── BODY CONTENT ── -->
          <tr>
            <td class="et-body" style="padding: 28px 26px 16px;">
              <!-- Greeting -->
              <h2 style="margin: 0 0 8px; font-size: 18px; font-weight: 700; color: #ffffff;">
                Halo, ${displayName}! 👋
              </h2>
              <p style="margin: 0 0 24px; font-size: 14px; line-height: 1.7; color: #94a3b8;">
                Pembayaran Anda telah berhasil diverifikasi oleh sistem <strong style="color: #e2e8f0;">L'Ordaltree.in</strong>. E-Ticket resmi Anda telah terbit dan siap digunakan. Simpan email ini dan tunjukkan barcode / kode tiket di bawah kepada petugas di pintu masuk (gate) saat hari acara.
              </p>

              <!-- ── EVENT DETAILS SUMMARY TABLE ── -->
              <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0"
                style="background: #132238; border: 1px solid #1e3a66; border-radius: 14px; overflow: hidden; margin-bottom: 24px;">
                <tr>
                  <td style="padding: 14px 18px; border-bottom: 1px solid #1e3a66; background: rgba(56, 189, 248, 0.04);">
                    <span style="font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 1.2px; color: #38bdf8;">
                      📋 Rincian Acara & Tiket
                    </span>
                  </td>
                </tr>
                <tr>
                  <td style="padding: 16px 18px;">
                    <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0">
                      <tr>
                        <td class="et-grid-td" style="padding-bottom: 12px; vertical-align: top;" width="50%">
                          <div style="font-size: 11px; text-transform: uppercase; color: #64748b; letter-spacing: 0.8px; margin-bottom: 3px;">Kategori Tiket</div>
                          <div style="font-size: 14px; font-weight: 700; color: #f1f5f9;">${displayTier}</div>
                        </td>
                        <td class="et-grid-td" style="padding-bottom: 12px; vertical-align: top;" width="50%">
                          <div style="font-size: 11px; text-transform: uppercase; color: #64748b; letter-spacing: 0.8px; margin-bottom: 3px;">Nama Pemegang</div>
                          <div style="font-size: 14px; font-weight: 700; color: #f1f5f9;">${displayName}</div>
                        </td>
                      </tr>
                      <tr>
                        <td class="et-grid-td" style="padding-bottom: 12px; vertical-align: top;" width="50%">
                          <div style="font-size: 11px; text-transform: uppercase; color: #64748b; letter-spacing: 0.8px; margin-bottom: 3px;">Tanggal & Waktu</div>
                          <div style="font-size: 13px; font-weight: 600; color: #cbd5e1;">${formattedDate}</div>
                        </td>
                        <td class="et-grid-td" style="padding-bottom: 12px; vertical-align: top;" width="50%">
                          <div style="font-size: 11px; text-transform: uppercase; color: #64748b; letter-spacing: 0.8px; margin-bottom: 3px;">Lokasi / Venue</div>
                          <div style="font-size: 13px; font-weight: 600; color: #cbd5e1;">${displayVenue}</div>
                        </td>
                      </tr>
                      ${toEmail ? `
                      <tr>
                        <td colspan="2" style="vertical-align: top;">
                          <div style="font-size: 11px; text-transform: uppercase; color: #64748b; letter-spacing: 0.8px; margin-bottom: 3px;">Email Terdaftar</div>
                          <div style="font-size: 13px; font-weight: 500; color: #94a3b8;">${toEmail}</div>
                        </td>
                      </tr>` : ''}
                    </table>
                  </td>
                </tr>
              </table>

              <!-- ── TICKET PASS STUB: BARCODE & SHORT CODE ── -->
              <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0"
                style="background: #112240; border: 1.5px dashed #23487f; border-radius: 18px; overflow: hidden; margin-bottom: 24px;">

                <!-- Stub header -->
                <tr>
                  <td align="center" style="padding: 16px 20px 10px; background: rgba(10, 25, 47, 0.6); border-bottom: 1px solid #1e3a66;">
                    <span style="font-size: 12px; font-weight: 800; color: #38bdf8; text-transform: uppercase; letter-spacing: 1.5px;">
                      🎟️ BARCODE & KODE TIKET RESMI
                    </span>
                    <p style="margin: 4px 0 0; font-size: 12px; color: #94a3b8;">
                      Tunjukkan tampilan ini ke petugas scanner saat memasuki venue
                    </p>
                  </td>
                </tr>

                <!-- Visual 1D Barcode (HTML rendered — not a PNG file) -->
                <tr>
                  <td align="center" style="padding: 24px 16px 14px;">
                    <div style="margin: 0 auto; text-align: center;">
                      ${barcodeHtml}
                    </div>

                    <!-- Short Code Display -->
                    <div style="margin-top: 16px;">
                      <div style="font-size: 11px; font-weight: 700; color: #94a3b8; text-transform: uppercase; letter-spacing: 1.5px; margin-bottom: 6px;">
                        KODE TIKET RESMI:
                      </div>
                      <div class="et-code" style="display: inline-block; background: #070d19; border: 1.5px solid #38bdf8; border-radius: 10px; padding: 10px 22px; font-family: 'Courier New', Courier, monospace; font-size: 28px; font-weight: 900; color: #38bdf8; letter-spacing: 5px;">
                        ${shortCode}
                      </div>
                      <p style="margin: 8px 0 0; font-size: 12px; color: #64748b;">
                        Kode pendek ini dapat diinput langsung oleh petugas jika scan otomatis berhalangan.
                      </p>
                    </div>
                  </td>
                </tr>

                <!-- Divider -->
                <tr>
                  <td style="padding: 0 20px;">
                    <div style="border-top: 1px dashed #1e3a66; height: 1px;"></div>
                  </td>
                </tr>

                <!-- 2D QR Code Section (CID embedded for instant display) -->
                <tr>
                  <td align="center" style="padding: 20px 20px 24px;">
                    <div style="font-size: 12px; font-weight: 600; color: #cbd5e1; margin-bottom: 12px;">
                      Atau Pindai QR Code Berikut di Gate:
                    </div>
                    <div style="display: inline-block; background: #ffffff; padding: 12px; border-radius: 14px; box-shadow: 0 8px 24px rgba(0,0,0,0.35);">
                      <img src="cid:ticket_qr_code" alt="QR Code Tiket Resmi"
                           width="180" height="180" class="et-qr-img"
                           style="display: block; width: 180px; height: 180px; border-radius: 6px;" />
                    </div>
                    <div style="margin-top: 10px; font-family: 'Courier New', monospace; font-size: 13px; font-weight: 700; color: #38bdf8; letter-spacing: 2px;">
                      ${shortCode}
                    </div>
                  </td>
                </tr>
              </table>

              <!-- ── ANTI-FRAUD & USAGE INSTRUCTIONS ── -->
              <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0"
                style="background: rgba(245, 158, 11, 0.08); border: 1px solid rgba(245, 158, 11, 0.35); border-radius: 14px; margin-bottom: 16px;">
                <tr>
                  <td style="padding: 16px 18px;">
                    <div style="font-size: 13px; font-weight: 800; color: #fbbf24; margin-bottom: 8px;">
                      🛡️ PENTING & KEAMANAN TIKET:
                    </div>
                    <ul style="margin: 0; padding-left: 18px; font-size: 12px; line-height: 1.7; color: #cbd5e1;">
                      <li><strong>Single-Scan:</strong> Tiket hanya berlaku untuk <strong>1 (satu) kali</strong> pemindaian di pintu masuk. Tiket yang telah di-scan langsung berubah status menjadi hangus/digunakan.</li>
                      <li><strong>Jangan Bagikan:</strong> Harap tidak membagikan foto barcode atau kode tiket ini kepada siapapun maupun mengunggahnya ke media sosial guna mencegah duplikasi.</li>
                      <li><strong>Kecerahan Layar:</strong> Naikkan tingkat kecerahan layar ponsel Anda saat memperlihatkan barcode kepada petugas gate.</li>
                    </ul>
                  </td>
                </tr>
              </table>

            </td>
          </tr>

          <!-- ── FOOTER ── -->
          <tr>
            <td style="background: #091322; padding: 22px 26px; border-top: 1px solid #1e3a66; text-align: center;">
              <p style="margin: 0 0 6px; font-size: 12px; color: #64748b; line-height: 1.6;">
                Email ini diterbitkan otomatis oleh sistem resmi <strong style="color: #94a3b8;">L'Ordaltree.in</strong> sebagai bukti pembelian sah.
              </p>
              <p style="margin: 0; font-size: 11px; color: #475569;">
                &copy; ${new Date().getFullYear()} L'Ordaltree.in &bull; Hak Cipta Dilindungi Undang-Undang.
              </p>
            </td>
          </tr>

        </table>
        <!-- /Main Card Container -->

      </td>
    </tr>
  </table>

</body>
</html>`;
};

// ─────────────────────────────────────────────────────────────
// sendApprovalEmail — EO registration approval (username + temp password)
// Returns true on sent, false when SMTP unconfigured/failed (caller records status).
// ─────────────────────────────────────────────────────────────
const sendApprovalEmail = async ({
  toEmail,
  contactName,
  eoName,
  username,
  tempPassword,
}) => {
  if (!process.env.SMTP_USER || !process.env.SMTP_PASS) {
    console.warn('[emailService] SMTP_USER / SMTP_PASS not set – approval email skipped.');
    return false;
  }
  if (!toEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(toEmail)) {
    console.warn('[emailService] Invalid recipient email – approval email skipped.');
    return false;
  }

  try {
    const safe = (s) => String(s || '').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const info = await getTransporter().sendMail({
      from: fromAddress(),
      to: toEmail,
      subject: `🎉 Akun EO Anda Telah Disetujui – L'Ordaltree.in`,
      html: `
        <div style="font-family:sans-serif;padding:32px;background:#0b1528;color:#f1f5f9;border-radius:14px;max-width:540px;margin:auto;border:1px solid #1e3a66;">
          <h2 style="color:#38bdf8;margin-top:0;">🎉 Selamat! Pendaftaran EO Disetujui</h2>
          <p>Halo <strong>${safe(contactName)}</strong> (${safe(eoName)}),</p>
          <p>Permohonan akun Event Organizer Anda di <strong>L'Ordaltree.in</strong> telah disetujui oleh Super Admin. Berikut kredensial login sementara Anda:</p>
          <div style="background:#132238;border:1px solid #1e3a66;border-radius:10px;padding:16px 20px;margin:20px 0;">
            <p style="margin:0 0 8px;"><strong>Username:</strong> <code style="color:#fbbf24;font-size:15px;">${safe(username)}</code></p>
            <p style="margin:0;"><strong>Password Sementara:</strong> <code style="color:#38bdf8;font-size:15px;">${safe(tempPassword)}</code></p>
          </div>
          <p style="color:#94a3b8;font-size:13px;">Silakan login ke dashboard dan segera ubah password Anda di menu Pengaturan Akun demi keamanan.</p>
          <hr style="border:none;border-top:1px solid #1e3a66;margin:24px 0;">
          <p style="color:#64748b;font-size:12px;margin:0;">&copy; ${new Date().getFullYear()} L'Ordaltree.in — All rights reserved.</p>
        </div>`,
    });

    console.log(`[emailService] Approval email sent to ${toEmail} — messageId: ${info.messageId}`);
    return true;
  } catch (err) {
    console.error('[emailService] sendApprovalEmail error:', err.message);
    return false;
  }
};

module.exports = {
  sendTicketEmail,
  sendApprovalEmail,
  testEmail,
  buildTicketHtml,
  generateBarcodeHtml,
};
