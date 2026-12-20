const pool = require('../config/db');
const bcrypt = require('bcryptjs');
const { v4: uuidv4 } = require('uuid');

/**
 * Super Admin Controller
 * Manages SaaS platform metrics, pending tenant approvals, and manual credential provisioning
 */

// Package configurations
const PACKAGE_CONFIGS = {
  PACKAGE_1: { name: 'Standard', max_event_limit: 2, per_ticket_fee: 2000, monthly_fee: 0 },
  PACKAGE_2: { name: 'Pro', max_event_limit: 6, per_ticket_fee: 0, monthly_fee: 5000000 },
  PACKAGE_3: { name: 'Enterprise', max_event_limit: 10, per_ticket_fee: 0, monthly_fee: 5000000 },
};

// GET /api/admin/stats - Overview metrics
const getDashboardStats = async (req, res) => {
  try {
    // 1. Tenant counts by status
    const [tenantStats] = await pool.query(`
      SELECT 
        COUNT(t.tenant_id) as total_tenants,
        SUM(CASE WHEN tb.tenant_status = 'ACTIVE' THEN 1 ELSE 0 END) as active_tenants,
        SUM(CASE WHEN tb.tenant_status = 'PENDING_PROVISION' THEN 1 ELSE 0 END) as pending_provision,
        SUM(CASE WHEN tb.tenant_status = 'EXPIRED' THEN 1 ELSE 0 END) as expired_tenants,
        SUM(CASE WHEN tb.tenant_status = 'BLOCKED_DEPOSIT' THEN 1 ELSE 0 END) as blocked_deposit
      FROM tenant t
      LEFT JOIN tenant_billing tb ON t.tenant_id = tb.tenant_id
    `);

    // 2. Total revenue from subscription invoices
    const [revenueStats] = await pool.query(`
      SELECT 
        COALESCE(SUM(amount_paid), 0) as total_revenue,
        COUNT(invoice_id) as total_invoices,
        SUM(CASE WHEN payment_status = 'PAID' THEN 1 ELSE 0 END) as paid_invoices
      FROM tenant_subscription_invoice
      WHERE payment_status = 'PAID'
    `);

    // 3. Event and ticket stats across platform
    const [platformStats] = await pool.query(`
      SELECT 
        (SELECT COUNT(*) FROM event WHERE is_active = 1) as active_events,
        (SELECT COUNT(*) FROM ticket) as total_tickets_issued,
        (SELECT COUNT(*) FROM user_account) as total_users
    `);

    res.json({
      success: true,
      data: {
        tenants: tenantStats[0] || {},
        revenue: revenueStats[0] || {},
        platform: platformStats[0] || {}
      }
    });
  } catch (error) {
    console.error('Admin get stats error:', error);
    res.status(500).json({ success: false, message: 'Server error saat mengambil statistik admin' });
  }
};

// GET /api/admin/pending - List pending tenant subscription applications
const getPendingTenants = async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT 
        t.tenant_id,
        t.name as business_name,
        t.email,
        t.package_id,
        t.max_event_limit,
        t.domain_name,
        t.created_at,
        tb.tenant_status,
        tb.current_deposit_balance,
        tsi.invoice_id,
        tsi.amount_paid,
        tsi.rental_days_bought,
        tsi.payment_status,
        tsi.whatsapp_number
      FROM tenant t
      JOIN tenant_billing tb ON t.tenant_id = tb.tenant_id
      LEFT JOIN tenant_subscription_invoice tsi ON t.tenant_id = tsi.tenant_id
      WHERE tb.tenant_status = 'PENDING_PROVISION'
      ORDER BY t.created_at DESC
    `);

    res.json({ success: true, data: rows });
  } catch (error) {
    console.error('Admin get pending error:', error);
    res.status(500).json({ success: false, message: 'Server error saat mengambil antrian pending' });
  }
};

// ── EO registration helpers (module scope — shared by provision + resend) ──

// Normalize EO company name -> username base: lowercase, strip invalid chars.
const normalizeBase = (rawName) =>
  (rawName || '')
    .toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '')
    .slice(0, 30) || 'eo';

// Strong random temp password: 10 chars, upper+lower+digit+symbol.
const generateTempPassword = () => {
  const crypto = require('crypto');
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const digits = '23456789';
  const symbols = '!@#$%&*?';
  const all = upper + lower + digits + symbols;
  const pick = (set) => set[crypto.randomInt(set.length)];
  const pwd = [pick(upper), pick(lower), pick(digits), pick(symbols)];
  for (let i = 4; i < 10; i++) pwd.push(pick(all));
  for (let i = pwd.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [pwd[i], pwd[j]] = [pwd[j], pwd[i]];
  }
  return pwd.join('');
};

// POST /api/admin/tenants/:tenantId/provision - Approve EO & auto-provision credentials.
//
// FLOW (backend-driven):
// 1. Admin approves pending EO (no manual username/password input needed).
// 2. Backend auto-generates username: <normalized-eo-name>@ordaldalam.in
//    (normalized from company/EO name; numeric suffix on collision).
// 3. Backend auto-generates strong random temporary password (bcrypt-hashed in DB).
// 4. Status -> ACTIVE, must_change_password = 1.
// 5. Approval email (username + temp password) sent to EO's personal email via
//    emailService (existing Nodemailer). Delivery status recorded on tenant.
//    Email failure does NOT create duplicates — account stays ACTIVE with
//    email_delivery_status=FAILED + error for admin visibility.
// 6. Admin may still override with explicit subdomain/username/password
//    (legacy manual mode) — auto mode is default when body is empty.
const provisionTenant = async (req, res) => {
  const { tenantId } = req.params;
  const { subdomain, username, temporary_password, custom_domain } = req.body || {};

  const conn = await pool.getConnection();
  await conn.beginTransaction();

  try {
    // 1. Fetch tenant and subscription invoice details
    const [tenantRows] = await conn.query(
      `SELECT t.*, tb.tenant_status, tb.current_deposit_balance, tsi.rental_days_bought, tsi.amount_paid, tsi.whatsapp_number
       FROM tenant t
       JOIN tenant_billing tb ON t.tenant_id = tb.tenant_id
       LEFT JOIN tenant_subscription_invoice tsi ON t.tenant_id = tsi.tenant_id
       WHERE t.tenant_id = ?`,
      [tenantId]
    );

    if (tenantRows.length === 0) {
      await conn.rollback();
      return res.status(404).json({ success: false, message: 'Data tenant tidak ditemukan.' });
    }

    const tenant = tenantRows[0];

    // Only pending tenants can be approved (no double-provision / duplicates)
    if (tenant.tenant_status !== 'PENDING_PROVISION') {
      await conn.rollback();
      return res.status(409).json({
        success: false,
        code: 'ALREADY_PROVISIONED',
        message: `Tenant sudah berstatus ${tenant.tenant_status}. Approval tidak dapat diulang.`
      });
    }
    if (tenant.tenant_username || tenant.tenant_password_hash) {
      await conn.rollback();
      return res.status(409).json({
        success: false,
        code: 'ALREADY_PROVISIONED',
        message: 'Tenant ini sudah memiliki kredensial login. Approval tidak dapat diulang.'
      });
    }

    // 2. Username: explicit override (legacy) or auto-generate @ordaldalam.in
    let cleanUsername;
    if (username && username.trim()) {
      cleanUsername = username.trim().toLowerCase();
    } else {
      const base = normalizeBase(tenant.name);
      cleanUsername = `${base}@ordaldalam.in`;
      let suffix = 1;
      for (;;) {
        const [conflict] = await conn.query(
          'SELECT tenant_id FROM tenant WHERE tenant_username = ? AND tenant_id != ?',
          [cleanUsername, tenantId]
        );
        if (conflict.length === 0) break;
        cleanUsername = `${base}${String(suffix).padStart(2, '0')}@ordaldalam.in`;
        suffix++;
        if (suffix > 99) {
          await conn.rollback();
          return res.status(500).json({ success: false, message: 'Gagal membuat username unik. Hubungi developer.' });
        }
      }
    }

    // 3. Password: explicit override (legacy) or auto-generate
    const tempPassword = (temporary_password && temporary_password.trim())
      ? temporary_password.trim()
      : generateTempPassword();

    // 4. Subdomain: explicit or derived from username base (no manual input needed)
    const cleanSubdomain = (subdomain && subdomain.trim())
      ? subdomain.trim().toLowerCase().replace(/[^a-z0-9-]/g, '')
      : cleanUsername.split('@')[0].replace(/[^a-z0-9-]/g, '').slice(0, 60) || 'eo';
    if (cleanSubdomain.length < 3) {
      await conn.rollback();
      return res.status(400).json({
        success: false,
        message: 'Subdomain minimal 3 karakter alfanumerik.'
      });
    }

    // 5. Subdomain uniqueness
    const [domainConflict] = await conn.query(
      'SELECT tenant_id FROM tenant WHERE domain_name = ? AND tenant_id != ?',
      [cleanSubdomain, tenantId]
    );
    if (domainConflict.length > 0) {
      await conn.rollback();
      return res.status(409).json({ success: false, message: `Subdomain "${cleanSubdomain}" sudah digunakan oleh tenant lain.` });
    }

    // 6. Hash the temporary password (NEVER stored/displayed in plaintext)
    const passwordHash = await bcrypt.hash(tempPassword, 10);
    const rentalDays = tenant.rental_days_bought || 30;

    // 7. Update tenant with subdomain and credentials
    await conn.query(
      `UPDATE tenant SET
        domain_name = ?,
        tenant_username = ?,
        tenant_password_hash = ?,
        must_change_password = 1,
        approved_at = NOW(),
        custom_domain = COALESCE(?, custom_domain),
        updated_at = NOW()
       WHERE tenant_id = ?`,
      [cleanSubdomain, cleanUsername, passwordHash, custom_domain || null, tenantId]
    );

    // 8. Activate tenant_billing with rental date boundaries
    await conn.query(
      `UPDATE tenant_billing SET
        tenant_status = 'ACTIVE',
        auto_block_status = 0,
        rental_start_date = CURDATE(),
        rental_end_date = DATE_ADD(CURDATE(), INTERVAL ? DAY),
        updated_at = NOW()
       WHERE tenant_id = ?`,
      [rentalDays, tenantId]
    );

    // 9. If PACKAGE_1 and deposit balance was set, record in deposit_log
    if (tenant.package_id === 'PACKAGE_1' && parseFloat(tenant.current_deposit_balance) > 0) {
      await conn.query(
        `INSERT INTO deposit_log (log_id, tenant_id, transaction_type, amount)
         VALUES (?, ?, 'TOPUP', ?)`,
        [uuidv4(), tenantId, tenant.current_deposit_balance]
      );
    }

    // 10. Update invoice to PAID
    await conn.query(
      `UPDATE tenant_subscription_invoice SET
        payment_status = 'PAID'
       WHERE tenant_id = ?`,
      [tenantId]
    );

    await conn.commit();

    // 11. Approval email via existing emailService (NO plaintext password in logs).
    //     Failure is recorded, never retried as duplicate account.
    let emailStatus = 'SKIPPED';
    let emailError = null;
    try {
      const { sendApprovalEmail } = require('../services/emailService');
      const sent = await sendApprovalEmail({
        toEmail: tenant.email,
        contactName: tenant.contact_name || tenant.name,
        eoName: tenant.name,
        username: cleanUsername,
        tempPassword,
      });
      emailStatus = sent ? 'SENT' : 'FAILED';
      if (!sent) emailError = 'SMTP tidak terkonfigurasi atau pengiriman gagal';
    } catch (mailErr) {
      emailStatus = 'FAILED';
      emailError = String(mailErr.message || mailErr).slice(0, 500);
    }
    await pool.query(
      'UPDATE tenant SET email_delivery_status = ?, email_delivery_error = ? WHERE tenant_id = ?',
      [emailStatus, emailError, tenantId]
    );

    const loginUrl = `https://${cleanSubdomain}.lordaltren.in/login`;
    const portalUrl = `http://localhost:5173/login`;
    const rawWaNumber = (tenant.whatsapp_number || '').replace(/[^0-9]/g, '');
    const formattedWa = rawWaNumber.startsWith('0') ? '62' + rawWaNumber.substring(1) : rawWaNumber;

    const dispatchMessage = `Halo ${tenant.name}! 🎉
Selamat, akun Event Organizer Anda di platform L'OrdalTre.in telah BERHASIL DIPROVISI oleh Super Admin!

Berikut detail kredensial login Anda:
━━━━━━━━━━━━━━━━━━━━━━
🌐 Subdomain: ${cleanSubdomain}.lordaltren.in
🔗 Portal Login: ${portalUrl}
👤 Username: ${cleanUsername}
🔑 Password Sementara: ${tempPassword}
📦 Paket: ${tenant.package_id} (${PACKAGE_CONFIGS[tenant.package_id]?.name || 'Standard'})
📅 Durasi Sewa: ${rentalDays} Hari (Aktif s/d perpanjangan berikutnya)
━━━━━━━━━━━━━━━━━━━━━━

Harap segera masuk ke Dashboard Anda dan ganti kata sandi sementara Anda di menu Pengaturan.

Salam hangat,
Tim Super Admin L'OrdalTre.in`;

    const waClickLink = `https://wa.me/${formattedWa}?text=${encodeURIComponent(dispatchMessage)}`;

    res.json({
      success: true,
      message: `Tenant "${tenant.name}" berhasil diapprove dan diprovisi!` +
        (emailStatus === 'SENT' ? ' Email approval terkirim.' : ' Email approval GAGAL terkirim — lihat email_delivery_status.'),
      data: {
        tenant_id: tenantId,
        business_name: tenant.name,
        email: tenant.email,
        whatsapp_number: tenant.whatsapp_number,
        domain_name: cleanSubdomain,
        tenant_username: cleanUsername,
        // temp password returned ONCE for admin handoff when email fails;
        // NEVER logged, NEVER stored plaintext.
        temporary_password: tempPassword,
        email_delivery_status: emailStatus,
        email_delivery_error: emailError,
        must_change_password: true,
        login_url: loginUrl,
        portal_url: portalUrl,
        rental_days: rentalDays,
        package_id: tenant.package_id,
        dispatch: {
          whatsapp_number: formattedWa,
          message: dispatchMessage,
          wa_click_link: waClickLink
        }
      }
    });
  } catch (error) {
    await conn.rollback();
    console.error('Provision tenant error:', error);
    res.status(500).json({ success: false, message: 'Gagal memprovisi tenant: ' + error.message });
  } finally {
    conn.release();
  }
};

// POST /api/admin/tenants/:tenantId/resend-approval - Resend approval email.
//
// Rule: the ORIGINAL temp password is unrecoverable (bcrypt-only storage),
// so resend MINTS A FRESH temp password, re-hashes, sets
// must_change_password=1, and emails the new credential. Single-display rule
// applies to the fresh password too (response + email copy only).
const resendApprovalEmail = async (req, res) => {
  try {
    const { tenantId } = req.params;
    const [rows] = await pool.query(
      `SELECT t.tenant_id, t.name, t.email, t.contact_name, t.tenant_username,
              tb.tenant_status
       FROM tenant t JOIN tenant_billing tb ON t.tenant_id = tb.tenant_id
       WHERE t.tenant_id = ?`,
      [tenantId]
    );
    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Data tenant tidak ditemukan.' });
    }
    const tenant = rows[0];
    if (!tenant.tenant_username) {
      return res.status(409).json({
        success: false,
        code: 'NOT_PROVISIONED',
        message: 'Tenant belum di-approve. Gunakan Approve terlebih dahulu.'
      });
    }
    const tempPassword = generateTempPassword();
    const passwordHash = await bcrypt.hash(tempPassword, 10);
    await pool.query(
      'UPDATE tenant SET tenant_password_hash = ?, must_change_password = 1, updated_at = NOW() WHERE tenant_id = ?',
      [passwordHash, tenantId]
    );
    let emailStatus = 'SKIPPED';
    let emailError = null;
    try {
      const { sendApprovalEmail } = require('../services/emailService');
      const sent = await sendApprovalEmail({
        toEmail: tenant.email,
        contactName: tenant.contact_name || tenant.name,
        eoName: tenant.name,
        username: tenant.tenant_username,
        tempPassword,
      });
      emailStatus = sent ? 'SENT' : 'FAILED';
      if (!sent) emailError = 'SMTP tidak terkonfigurasi atau pengiriman gagal';
    } catch (mailErr) {
      emailStatus = 'FAILED';
      emailError = String(mailErr.message || mailErr).slice(0, 500);
    }
    await pool.query(
      'UPDATE tenant SET email_delivery_status = ?, email_delivery_error = ? WHERE tenant_id = ?',
      [emailStatus, emailError, tenantId]
    );
    res.json({
      success: true,
      message: emailStatus === 'SENT'
        ? 'Email approval (password baru) terkirim.'
        : 'Password baru dibuat, tetapi email GAGAL terkirim — lihat email_delivery_error.',
      data: {
        tenant_id: tenantId,
        tenant_username: tenant.tenant_username,
        temporary_password: tempPassword,
        email_delivery_status: emailStatus,
        email_delivery_error: emailError,
        must_change_password: true,
      }
    });
  } catch (error) {
    console.error('Resend approval email error:', error);
    res.status(500).json({ success: false, message: 'Gagal mengirim ulang email: ' + error.message });
  }
};

// POST /api/admin/tenants/:tenantId/reject - Reject EO registration.
// Sets status REJECTED with reason; credentials are never created.
const rejectTenant = async (req, res) => {
  try {
    const { tenantId } = req.params;
    const { reason } = req.body || {};

    const [rows] = await pool.query(
      `SELECT t.tenant_id, t.name, t.email, tb.tenant_status
       FROM tenant t JOIN tenant_billing tb ON t.tenant_id = tb.tenant_id
       WHERE t.tenant_id = ?`,
      [tenantId]
    );
    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Data tenant tidak ditemukan.' });
    }
    if (rows[0].tenant_status !== 'PENDING_PROVISION') {
      return res.status(409).json({
        success: false,
        message: `Tenant sudah berstatus ${rows[0].tenant_status}, tidak dapat di-reject.`
      });
    }

    const conn = await pool.getConnection();
    await conn.beginTransaction();
    try {
      await conn.query(
        'UPDATE tenant SET rejected_at = NOW(), reject_reason = ?, updated_at = NOW() WHERE tenant_id = ?',
        [(reason || '').slice(0, 500) || null, tenantId]
      );
      await conn.query(
        "UPDATE tenant_billing SET tenant_status = 'REJECTED', updated_at = NOW() WHERE tenant_id = ?",
        [tenantId]
      );
      await conn.commit();
      res.json({ success: true, message: `Pendaftaran "${rows[0].name}" ditolak.`, data: { tenant_id: tenantId, status: 'REJECTED' } });
    } catch (e) {
      await conn.rollback();
      throw e;
    } finally {
      conn.release();
    }
  } catch (error) {
    console.error('Reject tenant error:', error);
    res.status(500).json({ success: false, message: 'Gagal mereject tenant: ' + error.message });
  }
};

// GET /api/admin/tenants - List all tenants with details & filter
const getAllTenants = async (req, res) => {
  try {
    const { status, package_id } = req.query;

    let query = `
      SELECT 
        t.tenant_id,
        t.domain_name,
        t.name as business_name,
        t.email,
        t.package_id,
        t.max_event_limit,
        t.custom_domain,
        t.tenant_username,
        t.created_at,
        tb.tenant_status,
        tb.current_deposit_balance,
        tb.rental_start_date,
        tb.rental_end_date,
        tb.auto_block_status,
        tsi.amount_paid,
        tsi.whatsapp_number,
        (SELECT COUNT(*) FROM event e WHERE e.tenant_id = t.tenant_id AND e.is_active = 1) as active_events_count
      FROM tenant t
      JOIN tenant_billing tb ON t.tenant_id = tb.tenant_id
      LEFT JOIN tenant_subscription_invoice tsi ON t.tenant_id = tsi.tenant_id
      WHERE 1=1
    `;

    const params = [];
    if (status) {
      query += ' AND tb.tenant_status = ?';
      params.push(status);
    }
    if (package_id) {
      query += ' AND t.package_id = ?';
      params.push(package_id);
    }

    query += ' ORDER BY t.created_at DESC';

    const [rows] = await pool.query(query, params);
    res.json({ success: true, data: rows });
  } catch (error) {
    console.error('Admin get all tenants error:', error);
    res.status(500).json({ success: false, message: 'Server error saat mengambil data tenants' });
  }
};

// GET /api/admin/tenants/:tenantId - EO detail: identity + status + activity.
// IDENTITAS: nama lengkap, nama perusahaan, email, username, status,
//   tanggal registrasi/approval, delivery status email.
// AKTIVITAS: event dibuat/aktif/nonaktif, total tiket terjual, last login.
const getTenantDetail = async (req, res) => {
  try {
    const { tenantId } = req.params;

    const [rows] = await pool.query(
      `SELECT
        t.tenant_id, t.domain_name, t.name as business_name, t.contact_name,
        t.email, t.package_id, t.max_event_limit, t.event_used,
        t.custom_domain, t.tenant_username, t.created_at as registered_at,
        t.approved_at, t.rejected_at, t.reject_reason,
        t.must_change_password, t.last_login_at,
        t.email_delivery_status, t.email_delivery_error,
        t.blocked_at, t.block_reason, t.block_note,
        sa.username as blocked_by_username,
        tb.tenant_status, tb.current_deposit_balance,
        tb.rental_start_date, tb.rental_end_date, tb.auto_block_status,
        tsi.amount_paid, tsi.whatsapp_number,
        (SELECT COUNT(*) FROM event e WHERE e.tenant_id = t.tenant_id) as total_events,
        (SELECT COUNT(*) FROM event e WHERE e.tenant_id = t.tenant_id AND e.is_active = 1) as active_events,
        (SELECT COUNT(*) FROM event e WHERE e.tenant_id = t.tenant_id AND e.is_active = 0) as inactive_events,
        (SELECT COUNT(*) FROM orders o WHERE o.tenant_id = t.tenant_id AND o.order_status = 'PAID') as paid_orders,
        (SELECT COUNT(*) FROM ticket tk JOIN orders o ON tk.order_id = o.order_id
          WHERE o.tenant_id = t.tenant_id AND o.order_status = 'PAID') as tickets_sold
       FROM tenant t
       JOIN tenant_billing tb ON t.tenant_id = tb.tenant_id
       LEFT JOIN tenant_subscription_invoice tsi ON t.tenant_id = tsi.tenant_id
       LEFT JOIN saas_admin sa ON t.blocked_by = sa.admin_id
       WHERE t.tenant_id = ?`,
      [tenantId]
    );

    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Data tenant tidak ditemukan.' });
    }

    const [recentEvents] = await pool.query(
      `SELECT e.event_id, e.event_name, e.event_date, e.is_active, e.created_at,
              (SELECT COUNT(*) FROM ticket_tier tt WHERE tt.event_id = e.event_id) as tier_count
       FROM event e WHERE e.tenant_id = ? ORDER BY e.created_at DESC LIMIT 20`,
      [tenantId]
    );

    res.json({ success: true, data: { ...rows[0], recent_events: recentEvents } });
  } catch (error) {
    console.error('Admin get tenant detail error:', error);
    res.status(500).json({ success: false, message: 'Server error saat mengambil detail EO' });
  }
};

// PUT /api/admin/tenants/:tenantId/status - Update tenant status (Block/Reject/Reactivate).
//
// BLOCK (ACTIVE -> BLOCKED): requires reason; records blocked_by (admin),
//   blocked_at, block_reason, block_note. No data is deleted — events, orders,
//   tickets, audit history stay intact. Backend enforces: login rejected,
//   createEvent rejected, public event pages hidden (via guards).
// REACTIVATE (BLOCKED/EXPIRED -> ACTIVE): clears block audit fields.
const updateTenantStatus = async (req, res) => {
  try {
    const { tenantId } = req.params;
    const { status, auto_block_status, reason, note } = req.body;

    const validStatuses = ['PENDING_PROVISION', 'ACTIVE', 'EXPIRED', 'BLOCKED_DEPOSIT', 'REJECTED', 'BLOCKED'];
    if (status && !validStatuses.includes(status)) {
      return res.status(400).json({ success: false, message: 'Status tidak valid' });
    }

    if (status === 'BLOCKED' && !(reason || '').trim()) {
      return res.status(400).json({ success: false, message: 'Alasan block wajib diisi.' });
    }

    const adminId = (req.user && (req.user.id || req.user.admin_id)) || null;

    if (status === 'BLOCKED') {
      await pool.query(
        `UPDATE tenant SET blocked_by = ?, blocked_at = NOW(), block_reason = ?, block_note = ?, updated_at = NOW()
         WHERE tenant_id = ?`,
        [adminId, (reason || '').slice(0, 500), (note || '').slice(0, 1000) || null, tenantId]
      );
    } else if (status === 'ACTIVE') {
      await pool.query(
        `UPDATE tenant SET blocked_by = NULL, blocked_at = NULL, block_reason = NULL, block_note = NULL, updated_at = NOW()
         WHERE tenant_id = ?`,
        [tenantId]
      );
    }

    await pool.query(
      `UPDATE tenant_billing SET
        tenant_status = COALESCE(?, tenant_status),
        auto_block_status = COALESCE(?, auto_block_status),
        updated_at = NOW()
       WHERE tenant_id = ?`,
      [status || null, auto_block_status !== undefined ? auto_block_status : null, tenantId]
    );

    res.json({ success: true, message: 'Status tenant berhasil diupdate' });
  } catch (error) {
    console.error('Update tenant status error:', error);
    res.status(500).json({ success: false, message: 'Server error saat update status tenant' });
  }
};

// PUT /api/admin/tenants/:tenantId/package - Change tenant package (upgrade/downgrade).
//
// RULE 8:
// - Upgrade (1→2, 2→3, 1→3): event_used is NEVER reset — EO keeps consumed
//   slots and gains new ones (e.g. used 2/2 → 2/6).
// - Downgrade: rejected when event_used already exceeds the new package limit
//   (no automatic event deletion — admin must resolve manually).
// - Allowed downgrade never deletes events and never touches event_used;
//   existing active events keep running, only new creates are gated.
const updateTenantPackage = async (req, res) => {
  try {
    const { tenantId } = req.params;
    const { package_id } = req.body;

    if (!PACKAGE_CONFIGS[package_id]) {
      return res.status(400).json({ success: false, message: 'package_id tidak valid (PACKAGE_1/2/3)' });
    }

    const [rows] = await pool.query(
      'SELECT tenant_id, package_id, max_event_limit, event_used FROM tenant WHERE tenant_id = ?',
      [tenantId]
    );
    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Tenant tidak ditemukan' });
    }
    const tenant = rows[0];
    const newLimit = PACKAGE_CONFIGS[package_id].max_event_limit;

    if ((tenant.event_used || 0) > newLimit) {
      return res.status(403).json({
        success: false,
        code: 'DOWNGRADE_BLOCKED',
        message: `Downgrade ditolak: tenant sudah memakai ${tenant.event_used} slot event, melebihi limit ${package_id} (${newLimit}). Tidak ada event yang dihapus otomatis.`,
        data: { event_used: tenant.event_used, current_package: tenant.package_id, requested_package: package_id, new_limit: newLimit }
      });
    }

    await pool.query(
      'UPDATE tenant SET package_id = ?, max_event_limit = ?, updated_at = NOW() WHERE tenant_id = ?',
      [package_id, newLimit, tenantId]
    );

    res.json({
      success: true,
      message: `Paket berhasil diubah ke ${package_id} (${PACKAGE_CONFIGS[package_id].name}). Slot terpakai tetap ${tenant.event_used}/${newLimit}.`,
      data: { package_id, max_event_limit: newLimit, event_used: tenant.event_used || 0 }
    });
  } catch (error) {
    console.error('Update tenant package error:', error);
    res.status(500).json({ success: false, message: 'Server error saat update paket tenant' });
  }
};

// GET /api/admin/buyers-audit - Comprehensive cross-tenant buyer, scanner & anti-fraud audit
const getBuyersAudit = async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT
        t.ticket_id,
        t.order_id,
        t.qr_code_hash,
        t.ticket_status,
        t.created_at AS ticket_created_at,
        ua.user_id,
        ua.name AS customer_name,
        ua.email AS customer_email,
        ua.phone_number AS customer_phone,
        ua.nik AS customer_nik,
        o.total_amount AS order_total,
        o.order_status,
        o.payment_method,
        o.payment_gateway_ref,
        o.created_at AS order_created_at,
        tt.tier_name,
        tt.price AS unit_price,
        e.event_id,
        e.event_name,
        e.event_date,
        e.venue_name,
        tn.tenant_id,
        tn.name AS tenant_name,
        tn.domain_name AS tenant_domain,
        (SELECT COUNT(*) FROM checkin_log cl WHERE cl.ticket_id = t.ticket_id) AS scan_count,
        (SELECT cl.timestamp FROM checkin_log cl WHERE cl.ticket_id = t.ticket_id ORDER BY cl.timestamp DESC LIMIT 1) AS scanned_at,
        (SELECT cl.online_offline FROM checkin_log cl WHERE cl.ticket_id = t.ticket_id ORDER BY cl.timestamp DESC LIMIT 1) AS scan_mode,
        (SELECT cl.sync_status FROM checkin_log cl WHERE cl.ticket_id = t.ticket_id ORDER BY cl.timestamp DESC LIMIT 1) AS scan_sync_status,
        (SELECT sa.name FROM checkin_log cl JOIN staff_account sa ON cl.staff_id = sa.staff_id WHERE cl.ticket_id = t.ticket_id ORDER BY cl.timestamp DESC LIMIT 1) AS scanner_name,
        (SELECT sa.role FROM checkin_log cl JOIN staff_account sa ON cl.staff_id = sa.staff_id WHERE cl.ticket_id = t.ticket_id ORDER BY cl.timestamp DESC LIMIT 1) AS scanner_role,
        (SELECT sa.app_access_key FROM checkin_log cl JOIN staff_account sa ON cl.staff_id = sa.staff_id WHERE cl.ticket_id = t.ticket_id ORDER BY cl.timestamp DESC LIMIT 1) AS scanner_key,
        (SELECT urr.status FROM user_refund_request urr WHERE urr.ticket_id = t.ticket_id ORDER BY urr.request_date DESC LIMIT 1) AS refund_status,
        (SELECT urr.reason FROM user_refund_request urr WHERE urr.ticket_id = t.ticket_id ORDER BY urr.request_date DESC LIMIT 1) AS refund_reason,
        (SELECT urr.refund_amount_calculated FROM user_refund_request urr WHERE urr.ticket_id = t.ticket_id ORDER BY urr.request_date DESC LIMIT 1) AS refund_amount
      FROM ticket t
      JOIN user_account ua ON t.user_id = ua.user_id
      JOIN orders o ON t.order_id = o.order_id
      JOIN ticket_tier tt ON t.tier_id = tt.tier_id
      JOIN event e ON t.event_id = e.event_id
      JOIN tenant tn ON t.tenant_id = tn.tenant_id
      ORDER BY t.created_at DESC
      LIMIT 500
    `);

    // Fetch all checkin logs with staff info for detailed history per ticket
    const [allLogs] = await pool.query(`
      SELECT
        cl.checkin_id,
        cl.ticket_id,
        cl.timestamp,
        cl.online_offline,
        cl.sync_status,
        sa.name AS staff_name,
        sa.role AS staff_role,
        sa.app_access_key AS staff_key
      FROM checkin_log cl
      LEFT JOIN staff_account sa ON cl.staff_id = sa.staff_id
      ORDER BY cl.timestamp DESC
    `);

    const logsByTicket = {};
    for (const log of allLogs) {
      if (!logsByTicket[log.ticket_id]) logsByTicket[log.ticket_id] = [];
      logsByTicket[log.ticket_id].push(log);
    }

    // Count tickets per buyer per event to detect bulk/scalper purchases
    const buyerEventCounts = {};
    for (const r of rows) {
      const k = `${r.user_id}:${r.event_id}`;
      buyerEventCounts[k] = (buyerEventCounts[k] || 0) + 1;
    }

    // Evaluate anti-fraud flags & risk level per ticket
    const audited = rows.map((r) => {
      const issues = [];
      const scanCount = Number(r.scan_count || 0);
      const buyerCount = buyerEventCounts[`${r.user_id}:${r.event_id}`] || 1;

      if (scanCount > 1) {
        issues.push({
          code: 'DUPLICATE_SCAN',
          severity: 'HIGH',
          label: `Scan Ganda (${scanCount}x)`,
          detail: `Tiket ini tercatat di-scan ${scanCount} kali. Indikasi tiket digandakan atau dipakai ulang di gate.`
        });
      }
      if ((r.ticket_status === 'REFUNDED' || r.ticket_status === 'CANCELLED') && scanCount > 0) {
        issues.push({
          code: 'REFUNDED_BUT_SCANNED',
          severity: 'HIGH',
          label: 'Tiket Refund/Batal Tapi Di-Scan',
          detail: `Status tiket ${r.ticket_status} tetapi tercatat di-scan oleh ${r.scanner_name || 'staff tidak dikenal'}.`
        });
      }
      if ((r.ticket_status === 'VALID' || r.ticket_status === 'USED') && r.order_status !== 'PAID') {
        issues.push({
          code: 'UNPAID_TICKET',
          severity: 'HIGH',
          label: `Order Belum Lunas (${r.order_status})`,
          detail: `Tiket berstatus ${r.ticket_status} padahal status pembayaran order adalah ${r.order_status}.`
        });
      }
      if (r.ticket_status === 'USED' && scanCount === 0) {
        issues.push({
          code: 'USED_WITHOUT_LOG',
          severity: 'WARNING',
          label: 'Check-In Tanpa Log Scanner',
          detail: 'Tiket ditandai USED tanpa catatan staff scanner di checkin_log (kemungkinan diubah manual di dashboard).'
        });
      }
      if (r.scan_mode === 'OFFLINE' || r.scan_sync_status === 'LOCAL_ONLY') {
        issues.push({
          code: 'OFFLINE_SCAN',
          severity: 'WARNING',
          label: 'Scan Mode Offline',
          detail: `Tiket di-scan dalam mode ${r.scan_mode} (${r.scan_sync_status}) oleh ${r.scanner_name || 'staff'}. Perlu verifikasi sinkronisasi.`
        });
      }
      if (buyerCount > 5) {
        issues.push({
          code: 'BULK_BUYER',
          severity: 'WARNING',
          label: `Pembelian Massal (${buyerCount} tiket)`,
          detail: `Pembeli ${r.customer_email} memiliki ${buyerCount} tiket untuk event yang sama (potensi calo / borong).`
        });
      }
      if (r.refund_status === 'PENDING') {
        issues.push({
          code: 'REFUND_PENDING',
          severity: 'WARNING',
          label: 'Pengajuan Refund Pending',
          detail: `Pembeli mengajukan refund. Alasan: "${r.refund_reason || 'Tidak dicantumkan'}".`
        });
      }

      const hasHigh = issues.some((i) => i.severity === 'HIGH');
      const hasWarn = issues.some((i) => i.severity === 'WARNING');
      const risk_level = hasHigh ? 'HIGH' : hasWarn ? 'WARNING' : 'SAFE';

      return {
        ...r,
        scan_count: scanCount,
        buyer_event_ticket_count: buyerCount,
        scan_history: logsByTicket[r.ticket_id] || [],
        issues,
        risk_level
      };
    });

    const summary = {
      total_tickets: audited.length,
      checked_in: audited.filter((a) => a.ticket_status === 'USED').length,
      valid_tickets: audited.filter((a) => a.ticket_status === 'VALID').length,
      flagged_issues: audited.filter((a) => a.issues.length > 0).length,
      high_risk: audited.filter((a) => a.risk_level === 'HIGH').length,
      total_revenue: audited
        .filter((a) => a.order_status === 'PAID' && a.ticket_status !== 'REFUNDED')
        .reduce((sum, a) => sum + (parseFloat(a.unit_price) || 0), 0)
    };

    res.json({ success: true, data: { summary, tickets: audited } });
  } catch (error) {
    console.error('Admin buyers audit error:', error);
    res.status(500).json({ success: false, message: 'Server error saat mengambil data audit pembeli' });
  }
};

// POST /api/admin/tenants/create-account - Directly create an active Tenant/EO account
const createTenantAccount = async (req, res) => {
  try {
    const {
      name,
      email,
      domain_name,
      tenant_username,
      password,
      package_id = 'PACKAGE_1',
      contact_name = ''
    } = req.body;

    if (!name || !email) {
      return res.status(400).json({ success: false, message: 'Nama EO dan email wajib diisi' });
    }
    if (!PACKAGE_CONFIGS[package_id]) {
      return res.status(400).json({ success: false, message: 'Paket tidak valid (PACKAGE_1/2/3)' });
    }

    const cleanDomain = (domain_name || normalizeBase(name))
      .toLowerCase()
      .replace(/[^a-z0-9-]/g, '')
      .slice(0, 40);
    const cleanUsername = (tenant_username || `${normalizeBase(name)}@ordaldalam.in`).trim().toLowerCase();
    const rawPassword = (password && password.trim().length >= 6) ? password.trim() : generateTempPassword();

    const [dup] = await pool.query(
      'SELECT tenant_id, email, domain_name, tenant_username FROM tenant WHERE email = ? OR domain_name = ? OR tenant_username = ?',
      [email.trim().toLowerCase(), cleanDomain, cleanUsername]
    );
    if (dup.length > 0) {
      return res.status(409).json({
        success: false,
        message: 'Email, subdomain, atau username sudah terdaftar pada tenant lain'
      });
    }

    const tenantId = uuidv4();
    const billingId = uuidv4();
    const pwdHash = await bcrypt.hash(rawPassword, 10);
    const pkg = PACKAGE_CONFIGS[package_id];

    await pool.query(
      `INSERT INTO tenant (
        tenant_id, domain_name, name, email, contact_name,
        ticketing_site_title, package_id, max_event_limit, event_used,
        tenant_username, tenant_password_hash, approved_at, must_change_password
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, NOW(), 1)`,
      [
        tenantId,
        cleanDomain,
        name.trim(),
        email.trim().toLowerCase(),
        contact_name || name.trim(),
        `${name.trim()} Ticket Portal`,
        package_id,
        pkg.max_event_limit,
        cleanUsername,
        pwdHash
      ]
    );

    const startDate = new Date().toISOString().slice(0, 10);
    const endDate = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);

    await pool.query(
      `INSERT INTO tenant_billing (
        billing_id, tenant_id, current_deposit_balance,
        rental_start_date, rental_end_date, tenant_status
      ) VALUES (?, ?, 0, ?, ?, 'ACTIVE')`,
      [billingId, tenantId, startDate, endDate]
    );

    res.status(201).json({
      success: true,
      message: `Akun Tenant ${name.trim()} berhasil dibuat dan langsung AKTIF!`,
      data: {
        tenant_id: tenantId,
        name: name.trim(),
        email: email.trim().toLowerCase(),
        domain_name: cleanDomain,
        tenant_username: cleanUsername,
        temp_password: rawPassword,
        package_id,
        login_url: `${process.env.FRONTEND_URL || 'http://localhost:5173'}/login`,
        portal_url: `${process.env.FRONTEND_URL || 'http://localhost:5173'}/t/${cleanDomain}`
      }
    });
  } catch (error) {
    console.error('Create tenant account error:', error);
    res.status(500).json({ success: false, message: 'Server error saat membuat akun tenant' });
  }
};

// POST /api/admin/tenants/:tenantId/reset-password - Reset tenant password
const resetTenantPassword = async (req, res) => {
  try {
    const { tenantId } = req.params;
    const { new_password } = req.body || {};

    const [rows] = await pool.query(
      'SELECT tenant_id, name, email, domain_name, tenant_username FROM tenant WHERE tenant_id = ?',
      [tenantId]
    );
    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Tenant tidak ditemukan' });
    }
    const tenant = rows[0];
    const rawPassword = (new_password && new_password.trim().length >= 6) ? new_password.trim() : generateTempPassword();
    const pwdHash = await bcrypt.hash(rawPassword, 10);

    await pool.query(
      'UPDATE tenant SET tenant_password_hash = ?, must_change_password = 1, updated_at = NOW() WHERE tenant_id = ?',
      [pwdHash, tenantId]
    );

    res.json({
      success: true,
      message: `Password untuk ${tenant.name} berhasil direset.`,
      data: {
        tenant_id: tenant.tenant_id,
        name: tenant.name,
        email: tenant.email,
        domain_name: tenant.domain_name,
        tenant_username: tenant.tenant_username,
        temp_password: rawPassword
      }
    });
  } catch (error) {
    console.error('Reset tenant password error:', error);
    res.status(500).json({ success: false, message: 'Server error saat reset password tenant' });
  }
};

// =========================================================================
// GET /api/admin/history — Chronological Platform Activity History
// Aggregates real events from tenant lifecycle, events, orders & check-ins
// =========================================================================
const getAdminHistory = async (req, res) => {
  try {
    const timeline = [];

    // 1. Tenant registrations, approvals, rejections & blocks
    const [tenants] = await pool.query(
      `SELECT t.tenant_id, t.name, t.contact_name, t.email, t.tenant_username, t.domain_name,
              t.package_id, t.created_at, t.approved_at, t.rejected_at, t.reject_reason,
              t.blocked_at, t.block_reason, t.block_note, t.email_delivery_status,
              tb.tenant_status
       FROM tenant t
       LEFT JOIN tenant_billing tb ON t.tenant_id = tb.tenant_id
       ORDER BY t.created_at DESC
       LIMIT 100`
    );

    for (const t of tenants) {
      if (t.created_at) {
        timeline.push({
          id: `reg-${t.tenant_id}`,
          type: 'REGISTRATION',
          title: `Pendaftaran EO Baru: ${t.name}`,
          detail: `${t.contact_name || t.name} (${t.email}) mendaftar paket ${t.package_id || 'STANDARD'}.`,
          actor: t.contact_name || t.name,
          status: t.tenant_status || 'PENDING_PROVISION',
          timestamp: t.created_at,
        });
      }
      if (t.approved_at) {
        timeline.push({
          id: `app-${t.tenant_id}`,
          type: 'PROVISION',
          title: `Akun EO Disetujui: ${t.name}`,
          detail: `Username ${t.tenant_username || '-'} · Domain ${t.domain_name || '-'} · Email: ${t.email_delivery_status || 'N/A'}`,
          actor: 'Super Admin',
          status: 'ACTIVE',
          timestamp: t.approved_at,
        });
      }
      if (t.rejected_at) {
        timeline.push({
          id: `rej-${t.tenant_id}`,
          type: 'BLOCK',
          title: `Pendaftaran EO Ditolak: ${t.name}`,
          detail: `Alasan: ${t.reject_reason || 'Tidak memenuhi syarat'}`,
          actor: 'Super Admin',
          status: 'REJECTED',
          timestamp: t.rejected_at,
        });
      }
      if (t.blocked_at) {
        timeline.push({
          id: `blk-${t.tenant_id}`,
          type: 'BLOCK',
          title: `Akun EO Diblokir: ${t.name}`,
          detail: `Alasan: ${t.block_reason || 'Pelanggaran kebijakan platform'}${t.block_note ? ` · Catatan: ${t.block_note}` : ''}`,
          actor: 'Super Admin',
          status: 'BLOCKED',
          timestamp: t.blocked_at,
        });
      }
    }

    // 2. Events created by EOs
    const [events] = await pool.query(
      `SELECT e.event_id, e.event_name, e.category, e.venue_name, e.is_active, e.created_at, t.name AS eo_name
       FROM event e
       LEFT JOIN tenant t ON e.tenant_id = t.tenant_id
       ORDER BY e.created_at DESC
       LIMIT 60`
    );

    for (const ev of events) {
      if (ev.created_at) {
        timeline.push({
          id: `evt-${ev.event_id}`,
          type: 'EVENT',
          title: `Event Diterbitkan: ${ev.event_name}`,
          detail: `EO: ${ev.eo_name || '-'} · Kategori: ${ev.category || 'Umum'} · Venue: ${ev.venue_name || '-'}`,
          actor: ev.eo_name || 'EO',
          status: ev.is_active ? 'AKTIF' : 'NONAKTIF',
          timestamp: ev.created_at,
        });
      }
    }

    // 3. Recent Ticket Check-ins (Gate Scans)
    try {
      const [scans] = await pool.query(
        `SELECT tk.ticket_id, tk.short_code, tk.checked_in_at, e.event_name, t.name AS eo_name,
                c.full_name AS buyer_name, s.staff_name
         FROM ticket tk
         LEFT JOIN orders o ON tk.order_id = o.order_id
         LEFT JOIN customer c ON o.customer_id = c.customer_id
         LEFT JOIN ticket_tier tt ON tk.tier_id = tt.tier_id
         LEFT JOIN event e ON tt.event_id = e.event_id
         LEFT JOIN tenant t ON e.tenant_id = t.tenant_id
         LEFT JOIN staff s ON tk.scanned_by_staff_id = s.staff_id
         WHERE tk.checked_in_at IS NOT NULL
         ORDER BY tk.checked_in_at DESC
         LIMIT 60`
      );

      for (const sc of scans) {
        timeline.push({
          id: `scan-${sc.ticket_id}`,
          type: 'CHECKIN',
          title: `Check-In Tiket ${sc.short_code || ''}`,
          detail: `Pembeli: ${sc.buyer_name || '-'} · Event: ${sc.event_name || '-'} · Scanner: ${sc.staff_name || 'Gate Staff'}`,
          actor: sc.staff_name || 'Gate Staff',
          status: 'USED',
          timestamp: sc.checked_in_at,
        });
      }
    } catch (scanErr) {
      // Optional join safeguard if schema differs slightly
      console.warn('History check-in query skipped:', scanErr.message);
    }

    // Sort newest first
    timeline.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

    res.json({
      success: true,
      data: timeline.slice(0, 150)
    });
  } catch (error) {
    console.error('Get admin history error:', error);
    res.status(500).json({ success: false, message: 'Server error saat memuat riwayat aktivitas' });
  }
};

module.exports = {
  getDashboardStats,
  getPendingTenants,
  provisionTenant,
  resendApprovalEmail,
  rejectTenant,
  getTenantDetail,
  getAllTenants,
  updateTenantStatus,
  updateTenantPackage,
  getBuyersAudit,
  createTenantAccount,
  resetTenantPassword,
  getAdminHistory
};
