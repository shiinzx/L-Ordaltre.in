/**
 * test_email.js
 * Jalankan: node test_email.js <email_tujuan>
 *
 * Contoh:
 *   node test_email.js kamu@gmail.com
 *
 * Pastikan .env sudah diisi:
 *   SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER, SMTP_PASS
 */

require('dotenv').config();
const { testEmail, sendTicketEmail } = require('./src/services/emailService');

const target = process.argv[2];

if (!target) {
  console.error('Usage: node test_email.js <email_tujuan>');
  process.exit(1);
}

(async () => {
  console.log('\n==============================');
  console.log(' L\'OrdalTre.in — Email Tester');
  console.log('==============================');
  console.log(`SMTP Host  : ${process.env.SMTP_HOST}`);
  console.log(`SMTP Port  : ${process.env.SMTP_PORT}`);
  console.log(`SMTP User  : ${process.env.SMTP_USER}`);
  console.log(`From       : ${process.env.SMTP_FROM || `"L'OrdalTre.in" <${process.env.SMTP_USER}>`}`);
  console.log(`Target     : ${target}`);
  console.log('------------------------------\n');

  // 1. Plain connection test
  console.log('[1/2] Mengirim test email sederhana...');
  try {
    await testEmail(target);
    console.log('      ✅ Test email berhasil dikirim!\n');
  } catch (err) {
    console.error('      ❌ Test email GAGAL:', err.message);
    console.error('\nTips:');
    console.error('  - Pastikan SMTP_USER dan SMTP_PASS sudah diisi di .env');
    console.error('  - Gunakan Gmail App Password, bukan password akun Gmail biasa');
    console.error('  - Aktifkan 2FA di akun Gmail terlebih dahulu');
    console.error('  - Buat App Password di: https://myaccount.google.com/apppasswords\n');
    process.exit(1);
  }

  // 2. Full E-Ticket email test
  console.log('[2/2] Mengirim contoh E-Ticket email...');
  const ok = await sendTicketEmail({
    toEmail: target,
    buyerName: 'Andi Pratama (Test)',
    eventName: 'Jakarta Indie Music Fest 2026 [DEMO]',
    tierName: 'VIP All Access',
    shortCode: 'K8M2P9',
    eventDate: '2026-10-15T19:00:00',
    venueName: 'Stadion Madya GBK Jakarta',
  });

  if (ok) {
    console.log('      ✅ E-Ticket email berhasil dikirim!\n');
    console.log('✔  Semua test email berhasil. SMTP siap digunakan untuk E-Ticket.');
  } else {
    console.error('      ❌ E-Ticket email GAGAL. Cek log di atas.');
    process.exit(1);
  }
})();
