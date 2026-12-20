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
    subject: `Test Email – L'OrdalTre.in SMTP Aktif`,
    html: `
      <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;padding:32px 16px;background:linear-gradient(145deg,#dceef1 0%,#eef4f6 48%,#f6ebdf 100%);background-color:#eef4f6;">
        <div style="max-width:500px;margin:0 auto;background:#ffffff;border:1px solid #d5e6ea;border-radius:22px;overflow:hidden;box-shadow:0 16px 40px rgba(15,34,45,0.08);">
          <div style="background:linear-gradient(135deg,#5eadb6 0%,#3d8a93 100%);padding:22px 26px;color:#ffffff;">
            <div style="font-size:18px;font-weight:800;letter-spacing:-0.3px;">L'OrdalTre.in</div>
            <div style="font-size:11px;opacity:0.9;letter-spacing:1.4px;text-transform:uppercase;margin-top:3px;">Konfigurasi SMTP</div>
          </div>
          <div style="padding:26px;color:#162430;">
            <h2 style="color:#3d8a93;margin:0 0 10px;font-size:19px;">SMTP Berhasil Terhubung</h2>
            <p style="margin:0 0 12px;font-size:14px;line-height:1.6;color:#475569;">Konfigurasi Gmail SMTP untuk <strong>L'OrdalTre.in</strong> berjalan dengan baik dan siap mengirimkan e-ticket serta notifikasi resmi.</p>
            <p style="color:#64748b;font-size:12px;margin:0;">Dikirim pada: ${new Date().toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })} WIB</p>
          </div>
        </div>
      </div>`,
  });

  console.log(`[emailService] Test email sent — messageId: ${info.messageId}`);
  return info;
};

// ─────────────────────────────────────────────────────────────
// buildTicketHtml — Cool Teal + Warm Peach Glass Theme (Mobile-Responsive)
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
    body { margin: 0; padding: 0; width: 100% !important; background-color: #eef4f6; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; }
    @media only screen and (max-width: 600px) {
      .et-wrapper { padding: 14px 8px !important; }
      .et-card { border-radius: 18px !important; }
      .et-header { padding: 24px 18px 20px !important; }
      .et-body { padding: 20px 16px !important; }
      .et-title { font-size: 20px !important; line-height: 1.3 !important; }
      .et-code { font-size: 24px !important; letter-spacing: 4px !important; }
      .et-grid-td { display: block !important; width: 100% !important; box-sizing: border-box; }
      .et-qr-img { width: 160px !important; height: 160px !important; }
    }
  </style>
</head>
<body style="margin:0;padding:0;background-color:#eef4f6;color:#162430;">

  <!-- Outer wrapper with Cool Teal + Warm Peach gradient -->
  <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" class="et-wrapper"
    style="background: linear-gradient(145deg, #dceef1 0%, #eef4f6 48%, #f6ebdf 100%); background-color: #eef4f6; padding: 36px 12px;">
    <tr>
      <td align="center">

        <!-- Main Card Container -->
        <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" class="et-card"
          style="max-width: 580px; width: 100%; background: #ffffff; border: 1px solid #d5e6ea; border-radius: 24px; overflow: hidden; box-shadow: 0 20px 54px rgba(15, 34, 45, 0.1);">

          <!-- ── HEADER BANNER (Cool Teal Brand Gradient) ── -->
          <tr>
            <td class="et-header" style="background: linear-gradient(135deg, #5eadb6 0%, #4a9aa3 50%, #3d8a93 100%); background-color: #3d8a93; padding: 28px 28px 24px;">
              <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0">
                <tr>
                  <td align="left" style="vertical-align: middle;">
                    <div style="font-size: 22px; font-weight: 900; letter-spacing: -0.4px; color: #ffffff;">
                      L'OrdalTre<span style="color: #f6ebdf;">.in</span>
                    </div>
                    <div style="font-size: 10.5px; font-weight: 600; letter-spacing: 1.8px; color: rgba(255,255,255,0.86); text-transform: uppercase; margin-top: 3px;">
                      Sistem Reservasi E-Ticket Resmi
                    </div>
                  </td>
                  <td align="right" style="vertical-align: middle;">
                    <span style="display: inline-block; background: rgba(255, 255, 255, 0.2); border: 1px solid rgba(255, 255, 255, 0.45); color: #ffffff; font-size: 10px; font-weight: 700; letter-spacing: 1px; padding: 5px 12px; border-radius: 999px; text-transform: uppercase;">
                      TERKONFIRMASI
                    </span>
                  </td>
                </tr>
              </table>

              <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="margin-top: 20px;">
                <tr>
                  <td align="center" style="padding-top: 4px;">
                    <span style="display: inline-block; background: #f6ebdf; color: #2b6770; font-size: 11px; font-weight: 800; letter-spacing: 1.4px; padding: 5px 14px; border-radius: 999px; text-transform: uppercase; margin-bottom: 10px;">
                      ${displayTier}
                    </span>
                    <h1 class="et-title" style="margin: 0; font-size: 24px; font-weight: 800; color: #ffffff; line-height: 1.32; letter-spacing: -0.3px;">
                      ${displayEvent}
                    </h1>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- ── BODY CONTENT ── -->
          <tr>
            <td class="et-body" style="padding: 28px 26px 18px;">
              <h2 style="margin: 0 0 8px; font-size: 18px; font-weight: 800; color: #162430;">
                Halo, ${displayName}
              </h2>
              <p style="margin: 0 0 22px; font-size: 14px; line-height: 1.65; color: #526575;">
                Pembayaran Anda telah berhasil diverifikasi oleh sistem <strong style="color: #162430;">L'OrdalTre.in</strong>. E-Ticket resmi Anda telah terbit dan siap digunakan. Tunjukkan barcode atau kode tiket di bawah kepada petugas di pintu masuk saat hari acara.
              </p>

              <!-- ── EVENT DETAILS SUMMARY TABLE ── -->
              <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0"
                style="background: #f4fafb; border: 1px solid #d7e9ec; border-radius: 16px; overflow: hidden; margin-bottom: 22px;">
                <tr>
                  <td style="padding: 12px 18px; border-bottom: 1px solid #d7e9ec; background: #eaf5f7;">
                    <span style="font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 1.2px; color: #3d8a93;">
                      Rincian Acara &amp; Tiket
                    </span>
                  </td>
                </tr>
                <tr>
                  <td style="padding: 16px 18px;">
                    <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0">
                      <tr>
                        <td class="et-grid-td" style="padding-bottom: 12px; vertical-align: top;" width="50%">
                          <div style="font-size: 10.5px; text-transform: uppercase; color: #64748b; letter-spacing: 0.8px; margin-bottom: 3px; font-weight: 700;">Kategori Tiket</div>
                          <div style="font-size: 14px; font-weight: 700; color: #162430;">${displayTier}</div>
                        </td>
                        <td class="et-grid-td" style="padding-bottom: 12px; vertical-align: top;" width="50%">
                          <div style="font-size: 10.5px; text-transform: uppercase; color: #64748b; letter-spacing: 0.8px; margin-bottom: 3px; font-weight: 700;">Nama Pemegang</div>
                          <div style="font-size: 14px; font-weight: 700; color: #162430;">${displayName}</div>
                        </td>
                      </tr>
                      <tr>
                        <td class="et-grid-td" style="padding-bottom: 12px; vertical-align: top;" width="50%">
                          <div style="font-size: 10.5px; text-transform: uppercase; color: #64748b; letter-spacing: 0.8px; margin-bottom: 3px; font-weight: 700;">Tanggal &amp; Waktu</div>
                          <div style="font-size: 13px; font-weight: 600; color: #334155;">${formattedDate}</div>
                        </td>
                        <td class="et-grid-td" style="padding-bottom: 12px; vertical-align: top;" width="50%">
                          <div style="font-size: 10.5px; text-transform: uppercase; color: #64748b; letter-spacing: 0.8px; margin-bottom: 3px; font-weight: 700;">Lokasi / Venue</div>
                          <div style="font-size: 13px; font-weight: 600; color: #334155;">${displayVenue}</div>
                        </td>
                      </tr>
                      ${toEmail ? `
                      <tr>
                        <td colspan="2" style="vertical-align: top;">
                          <div style="font-size: 10.5px; text-transform: uppercase; color: #64748b; letter-spacing: 0.8px; margin-bottom: 3px; font-weight: 700;">Email Terdaftar</div>
                          <div style="font-size: 13px; font-weight: 500; color: #526575;">${toEmail}</div>
                        </td>
                      </tr>` : ''}
                    </table>
                  </td>
                </tr>
              </table>

              <!-- ── TICKET PASS STUB: BARCODE & SHORT CODE ── -->
              <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0"
                style="background: #f7fbfc; border: 1.5px dashed #5eadb6; border-radius: 18px; overflow: hidden; margin-bottom: 22px;">
                <tr>
                  <td align="center" style="padding: 15px 20px 10px; background: #edf6f8; border-bottom: 1px solid #d7e9ec;">
                    <span style="font-size: 11.5px; font-weight: 800; color: #3d8a93; text-transform: uppercase; letter-spacing: 1.4px;">
                      BARCODE &amp; KODE TIKET RESMI
                    </span>
                    <p style="margin: 4px 0 0; font-size: 12px; color: #526575;">
                      Tunjukkan tampilan ini ke petugas scanner saat memasuki venue
                    </p>
                  </td>
                </tr>

                <tr>
                  <td align="center" style="padding: 22px 16px 14px;">
                    <div style="margin: 0 auto; text-align: center;">
                      ${barcodeHtml}
                    </div>

                    <div style="margin-top: 16px;">
                      <div style="font-size: 10.5px; font-weight: 700; color: #64748b; text-transform: uppercase; letter-spacing: 1.4px; margin-bottom: 6px;">
                        KODE TIKET RESMI
                      </div>
                      <div class="et-code" style="display: inline-block; background: #ffffff; border: 1.5px solid #5eadb6; border-radius: 12px; padding: 10px 22px; font-family: 'Courier New', Courier, monospace; font-size: 26px; font-weight: 900; color: #3d8a93; letter-spacing: 5px;">
                        ${shortCode}
                      </div>
                      <p style="margin: 8px 0 0; font-size: 12px; color: #64748b;">
                        Kode pendek ini dapat diinput langsung oleh petugas jika scan otomatis berhalangan.
                      </p>
                    </div>
                  </td>
                </tr>

                <tr>
                  <td style="padding: 0 20px;">
                    <div style="border-top: 1px dashed #b8d8dd; height: 1px;"></div>
                  </td>
                </tr>

                <tr>
                  <td align="center" style="padding: 20px 20px 24px;">
                    <div style="font-size: 12px; font-weight: 600; color: #475569; margin-bottom: 12px;">
                      Atau Pindai QR Code Berikut di Gate:
                    </div>
                    <div style="display: inline-block; background: #ffffff; padding: 12px; border-radius: 16px; border: 1px solid #d7e9ec; box-shadow: 0 8px 24px rgba(15, 34, 45, 0.08);">
                      <img src="cid:ticket_qr_code" alt="QR Code Tiket Resmi"
                           width="180" height="180" class="et-qr-img"
                           style="display: block; width: 180px; height: 180px; border-radius: 6px;" />
                    </div>
                    <div style="margin-top: 10px; font-family: 'Courier New', monospace; font-size: 13px; font-weight: 700; color: #3d8a93; letter-spacing: 2px;">
                      ${shortCode}
                    </div>
                  </td>
                </tr>
              </table>

              <!-- ── SECURITY NOTICE (Warm Peach Accent) ── -->
              <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0"
                style="background: #fdf6ee; border: 1px solid #f2bd86; border-radius: 14px; margin-bottom: 14px;">
                <tr>
                  <td style="padding: 15px 18px;">
                    <div style="font-size: 12px; font-weight: 800; color: #9a5b13; text-transform: uppercase; letter-spacing: 0.8px; margin-bottom: 8px;">
                      Penting &amp; Keamanan Tiket
                    </div>
                    <ul style="margin: 0; padding-left: 18px; font-size: 12.5px; line-height: 1.65; color: #526575;">
                      <li><strong>Single-Scan:</strong> Tiket hanya berlaku untuk <strong>1 kali</strong> pemindaian di pintu masuk.</li>
                      <li><strong>Jangan Bagikan:</strong> Hindari membagikan foto barcode atau kode tiket ke media sosial untuk mencegah duplikasi.</li>
                      <li><strong>Kecerahan Layar:</strong> Naikkan kecerahan layar ponsel saat memindai di pintu masuk.</li>
                    </ul>
                  </td>
                </tr>
              </table>

            </td>
          </tr>

          <!-- ── FOOTER ── -->
          <tr>
            <td style="background: #f4fafb; padding: 20px 26px; border-top: 1px solid #e2eff2; text-align: center;">
              <p style="margin: 0 0 6px; font-size: 12px; color: #64748b; line-height: 1.55;">
                Email ini diterbitkan otomatis oleh sistem resmi <strong style="color: #3d8a93;">L'OrdalTre.in</strong> sebagai bukti pembelian sah.
              </p>
              <p style="margin: 0; font-size: 11px; color: #94a3b8;">
                &copy; ${new Date().getFullYear()} L'OrdalTre.in &bull; Hak Cipta Dilindungi Undang-Undang.
              </p>
            </td>
          </tr>

        </table>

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
    const portalUrl = process.env.FRONTEND_URL || 'http://localhost:5173';
    const info = await getTransporter().sendMail({
      from: fromAddress(),
      to: toEmail,
      subject: `Akun Event Organizer Anda Telah Disetujui – L'OrdalTre.in`,
      html: `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
</head>
<body style="margin:0;padding:0;background-color:#eef4f6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#162430;">
  <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0"
    style="background:linear-gradient(145deg,#dceef1 0%,#eef4f6 48%,#f6ebdf 100%);background-color:#eef4f6;padding:36px 14px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0"
          style="max-width:560px;width:100%;background:#ffffff;border:1px solid #d5e6ea;border-radius:24px;overflow:hidden;box-shadow:0 18px 48px rgba(15,34,45,0.09);">
          <!-- Cool Teal Header -->
          <tr>
            <td style="background:linear-gradient(135deg,#5eadb6 0%,#4a9aa3 50%,#3d8a93 100%);background-color:#3d8a93;padding:28px 28px 24px;">
              <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0">
                <tr>
                  <td align="left">
                    <div style="font-size:22px;font-weight:900;letter-spacing:-0.4px;color:#ffffff;">
                      L'OrdalTre<span style="color:#f6ebdf;">.in</span>
                    </div>
                    <div style="font-size:10.5px;font-weight:600;letter-spacing:1.8px;color:rgba(255,255,255,0.86);text-transform:uppercase;margin-top:3px;">
                      Portal Event Organizer Resmi
                    </div>
                  </td>
                  <td align="right">
                    <span style="display:inline-block;background:#f6ebdf;color:#2b6770;font-size:10.5px;font-weight:800;letter-spacing:1px;padding:5px 12px;border-radius:999px;text-transform:uppercase;">
                      DISETUJUI
                    </span>
                  </td>
                </tr>
              </table>
              <h1 style="margin:18px 0 0;font-size:22px;font-weight:800;color:#ffffff;line-height:1.3;">
                Selamat! Akun EO Anda Sudah Aktif
              </h1>
            </td>
          </tr>

          <!-- Body -->
          <tr>
            <td style="padding:28px 28px 24px;">
              <p style="margin:0 0 14px;font-size:15px;color:#162430;">
                Halo <strong>${safe(contactName)}</strong> (${safe(eoName)}),
              </p>
              <p style="margin:0 0 22px;font-size:14px;line-height:1.65;color:#526575;">
                Pendaftaran akun Event Organizer Anda di <strong>L'OrdalTre.in</strong> telah diverifikasi dan disetujui oleh Super Admin. Gunakan kredensial login resmi berikut untuk mengakses dashboard EO Anda:
              </p>

              <!-- Credential Card -->
              <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0"
                style="background:#f4fafb;border:1px solid #cde4e8;border-radius:16px;margin-bottom:22px;">
                <tr>
                  <td style="padding:18px 20px;">
                    <div style="font-size:10.5px;font-weight:800;letter-spacing:1.2px;text-transform:uppercase;color:#3d8a93;margin-bottom:12px;">
                      Kredensial Login Dashboard EO
                    </div>
                    <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0">
                      <tr>
                        <td style="padding:6px 0;font-size:13px;color:#64748b;width:42%;">Username</td>
                        <td style="padding:6px 0;font-size:14px;font-weight:800;color:#162430;font-family:'Courier New',Courier,monospace;">
                          ${safe(username)}
                        </td>
                      </tr>
                      <tr>
                        <td style="padding:6px 0;font-size:13px;color:#64748b;border-top:1px solid #e1eff1;">Password Sementara</td>
                        <td style="padding:6px 0;font-size:14px;font-weight:800;color:#3d8a93;font-family:'Courier New',Courier,monospace;border-top:1px solid #e1eff1;">
                          ${safe(tempPassword)}
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>

              <!-- CTA Button -->
              <div style="text-align:center;margin:0 0 22px;">
                <a href="${safe(portalUrl)}/login"
                   style="display:inline-block;background:linear-gradient(135deg,#5eadb6 0%,#3d8a93 100%);background-color:#3d8a93;color:#ffffff;text-decoration:none;font-size:14px;font-weight:700;padding:13px 28px;border-radius:999px;">
                  Masuk ke Dashboard EO &rarr;
                </a>
              </div>

              <!-- Security Tip (Warm Peach Accent) -->
              <div style="background:#fdf6ee;border:1px solid #f2bd86;border-radius:14px;padding:13px 16px;font-size:12.5px;line-height:1.6;color:#6b4c28;">
                <strong>Keamanan Akun:</strong> Demi keamanan, segera ubah password sementara Anda melalui menu <strong>Pengaturan Akun</strong> setelah berhasil masuk ke dashboard.
              </div>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background:#f4fafb;padding:18px 26px;border-top:1px solid #e2eff2;text-align:center;">
              <p style="margin:0;font-size:11.5px;color:#64748b;">
                &copy; ${new Date().getFullYear()} <strong style="color:#3d8a93;">L'OrdalTre.in</strong> &bull; Platform SaaS Ticketing &amp; Manajemen Event.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`,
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
