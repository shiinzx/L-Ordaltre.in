const pool = require('../config/db');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { v4: uuidv4 } = require('uuid');
require('dotenv').config();

/**
 * Auth Controller
 * Implements:
 * 1. Public Onboarding (onboardTenant) - Budi ONLY fills: business_name, email, whatsapp_number, package_id, rental_duration
 *    NO password or subdomain inputs here.
 * 2. Tenant Login (tenantLogin) - Budi logs in with Super Admin-provided credentials (username/email + password)
 * 3. Super Admin Login (adminLogin)
 * 4. Staff Login (staffLogin)
 */

// Package tier configurations
const PACKAGES = {
  PACKAGE_1: { max_event_limit: 2, monthly_fee: 0, per_ticket_fee: 2000, name: 'Standard' },
  PACKAGE_2: { max_event_limit: 6, monthly_fee: 5000000, per_ticket_fee: 0, name: 'Pro' },
  PACKAGE_3: { max_event_limit: 10, monthly_fee: 5000000, per_ticket_fee: 0, name: 'Enterprise' },
};

// POST /api/auth/onboard - Public Onboarding Submission
// Budi ONLY fills in: business_name, email, whatsapp_number, package_id, and rental_duration
const onboardTenant = async (req, res) => {
  try {
    const {
      business_name,
      name,
      contact_name,
      email,
      whatsapp_number,
      package_id,
      rental_days,     // exact days chosen on calendar
      rental_duration, // legacy duration in months or days
      rental_start_date,
      rental_end_date,
      initial_deposit
    } = req.body;

    const tenantName = (business_name || name || '').trim();
    const contactName = (contact_name || name || '').trim() || null;
    const tenantEmail = (email || '').trim().toLowerCase();
    const tenantWa = (whatsapp_number || '').trim();
    const selectedPackage = package_id || 'PACKAGE_1';

    // Required fields check (NO password, NO subdomain!)
    if (!tenantName || !tenantEmail || !tenantWa) {
      return res.status(400).json({
        success: false,
        message: 'Nama bisnis (business_name), email, dan nomor WhatsApp wajib diisi.'
      });
    }

    const pkgConfig = PACKAGES[selectedPackage];
    if (!pkgConfig) {
      return res.status(400).json({ success: false, message: 'Paket langganan tidak valid.' });
    }

    // Check if email already registered
    const [existing] = await pool.query('SELECT tenant_id FROM tenant WHERE email = ?', [tenantEmail]);
    if (existing.length > 0) {
      return res.status(409).json({
        success: false,
        message: 'Email ini sudah terdaftar. Silakan gunakan email lain atau hubungi admin.'
      });
    }

    // Calculate rental days & price
    // Priority: exact rental_days -> start/end date diff -> legacy rental_duration -> default 30
    let rentalDays = 30;
    if (rental_days !== undefined && rental_days !== null && parseInt(rental_days, 10) > 0) {
      rentalDays = Math.max(1, parseInt(rental_days, 10));
    } else if (rental_start_date && rental_end_date) {
      const start = new Date(rental_start_date);
      const end = new Date(rental_end_date);
      const diffDays = Math.round((end - start) / (1000 * 60 * 60 * 24));
      if (!Number.isNaN(diffDays) && diffDays >= 1) {
        rentalDays = diffDays;
      }
    } else if (rental_duration) {
      // Legacy fallback: months (1..12) or days (>12)
      const durationNum = parseInt(rental_duration, 10);
      if (!Number.isNaN(durationNum) && durationNum > 0) {
        rentalDays = durationNum <= 12 ? durationNum * 30 : durationNum;
      }
    }

    const rentalMonths = Math.max(1, Math.ceil(rentalDays / 30));

    let totalAmount = 0;
    let depositAmount = 0;

    if (selectedPackage === 'PACKAGE_1') {
      // Standard: Rp 0 monthly fee, Pay-per-ticket from deposit
      depositAmount = parseFloat(initial_deposit) || 100000;
      totalAmount = depositAmount;
    } else if (selectedPackage === 'PACKAGE_2') {
      // Pro: Rp 5.000.000/month flat fee
      totalAmount = 5000000 * rentalMonths;
      depositAmount = 0;
    } else if (selectedPackage === 'PACKAGE_3') {
      // Enterprise: Flexible duration flat fee
      totalAmount = 5000000 * rentalMonths;
      depositAmount = 0;
    }

    const tenantId = uuidv4();
    const billingId = uuidv4();
    const invoiceId = uuidv4();

    const conn = await pool.getConnection();
    await conn.beginTransaction();

    try {
      // 1. Insert tenant (domain_name, tenant_username, tenant_password_hash are NULL until Super Admin provisions)
      await conn.query(
        `INSERT INTO tenant (
          tenant_id, domain_name, name, contact_name, email, package_id, max_event_limit,
          tenant_username, tenant_password_hash
        ) VALUES (?, NULL, ?, ?, ?, ?, ?, NULL, NULL)`,
        [tenantId, tenantName, contactName, tenantEmail, selectedPackage, pkgConfig.max_event_limit]
      );

      // 2. Insert tenant_billing in 'PENDING_PROVISION' status
      await conn.query(
        `INSERT INTO tenant_billing (
          billing_id, tenant_id, current_deposit_balance, tenant_status, auto_block_status
        ) VALUES (?, ?, ?, 'PENDING_PROVISION', 0)`,
        [billingId, tenantId, depositAmount]
      );

      // 3. Insert subscription invoice (simulated PAID or PENDING)
      await conn.query(
        `INSERT INTO tenant_subscription_invoice (
          invoice_id, tenant_id, amount_paid, rental_days_bought, payment_status, whatsapp_number
        ) VALUES (?, ?, ?, ?, 'PAID', ?)`,
        [invoiceId, tenantId, totalAmount, rentalDays, tenantWa]
      );

      await conn.commit();

      res.status(201).json({
        success: true,
        message: 'Pendaftaran berhasil dicatat! Tim Super Admin kami akan segera memverifikasi dan mengirimkan kredensial login Anda via WhatsApp/Email.',
        data: {
          tenant_id: tenantId,
          business_name: tenantName,
          email: tenantEmail,
          whatsapp_number: tenantWa,
          package_id: selectedPackage,
          package_name: pkgConfig.name,
          rental_days: rentalDays,
          amount_paid: totalAmount,
          invoice_id: invoiceId,
          status: 'PENDING_PROVISION'
        }
      });
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  } catch (error) {
    console.error('Tenant onboarding error:', error);
    res.status(500).json({ success: false, message: 'Server error saat proses onboarding: ' + error.message });
  }
};

// POST /api/auth/tenant/login - Tenant Login with Admin-Provisioned Credentials
const tenantLogin = async (req, res) => {
  try {
    const { username, email, password, domain_name } = req.body;

    const identifier = (username || email || '').trim();
    if (!identifier || !password) {
      return res.status(400).json({
        success: false,
        message: 'Username/Email dan password wajib diisi.'
      });
    }

    // Lookup tenant by username, email, or domain
    let query = `
      SELECT t.tenant_id, t.domain_name, t.name, t.email, t.package_id,
             t.max_event_limit, t.brand_logo, t.custom_domain,
             t.tenant_username, t.tenant_password_hash, t.must_change_password,
             tb.tenant_status, tb.current_deposit_balance, tb.rental_start_date, tb.rental_end_date
      FROM tenant t
      JOIN tenant_billing tb ON t.tenant_id = tb.tenant_id
      WHERE (t.tenant_username = ? OR t.email = ?)
    `;
    const params = [identifier, identifier];

    if (domain_name) {
      query += ` AND (t.domain_name = ? OR t.custom_domain = ?)`;
      params.push(domain_name, domain_name);
    }

    const [rows] = await pool.query(query, params);

    if (rows.length === 0) {
      return res.status(401).json({
        success: false,
        message: 'Akun tidak ditemukan. Pastikan username/email sudah benar.'
      });
    }

    const tenant = rows[0];

    // Check provisioning status
    if (tenant.tenant_status === 'PENDING_PROVISION' || !tenant.tenant_password_hash) {
      return res.status(403).json({
        success: false,
        message: 'Akun Anda sedang dalam antrean verifikasi & provisi manual oleh Super Admin. Kredensial akan dikirimkan ke WhatsApp/Email Anda segera.',
        code: 'PENDING_PROVISION'
      });
    }

    // Blocked / rejected tenants cannot login (backend-enforced, never frontend-only)
    if (tenant.tenant_status === 'BLOCKED') {
      return res.status(403).json({
        success: false,
        message: 'Akun Anda telah diblokir oleh Admin. Hubungi Super Admin untuk informasi lebih lanjut.',
        code: 'TENANT_BLOCKED'
      });
    }
    if (tenant.tenant_status === 'REJECTED') {
      return res.status(403).json({
        success: false,
        message: 'Pendaftaran akun Anda telah ditolak oleh Admin.',
        code: 'TENANT_REJECTED'
      });
    }

    // Verify password hash
    const isPasswordValid = await bcrypt.compare(password, tenant.tenant_password_hash);
    if (!isPasswordValid) {
      return res.status(401).json({
        success: false,
        message: 'Password salah. Silakan periksa kembali kredensial yang diberikan Super Admin.'
      });
    }

    // Check expiration
    if (tenant.tenant_status === 'EXPIRED') {
      return res.status(403).json({
        success: false,
        message: 'Masa sewa platform Anda telah berakhir. Silakan hubungi admin untuk perpanjangan.',
        code: 'TENANT_EXPIRED'
      });
    }

    // Generate JWT token
    const token = jwt.sign(
      {
        id: tenant.tenant_id,
        tenant_id: tenant.tenant_id,
        domain: tenant.domain_name,
        role: 'TENANT_OWNER',
        package_id: tenant.package_id,
        max_event_limit: tenant.max_event_limit,
        username: tenant.tenant_username
      },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
    );

    // Remove password hash from response
    const { tenant_password_hash, ...safeTenantData } = tenant;

    // Record last login (fire-and-forget, never blocks login)
    pool.query('UPDATE tenant SET last_login_at = NOW() WHERE tenant_id = ?', [tenant.tenant_id]).catch(() => {});

    res.json({
      success: true,
      message: 'Login berhasil!',
      data: {
        token,
        tenant: safeTenantData
      }
    });
  } catch (error) {
    console.error('Tenant login error:', error);
    res.status(500).json({ success: false, message: 'Server error saat login' });
  }
};

// POST /api/auth/admin/login - Super Admin Login
const adminLogin = async (req, res) => {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return res.status(400).json({ success: false, message: 'Username dan password diperlukan' });
    }

    const [rows] = await pool.query(
      'SELECT * FROM saas_admin WHERE username = ? OR email = ?',
      [username, username]
    );

    if (rows.length === 0) {
      return res.status(401).json({ success: false, message: 'Username atau password admin salah' });
    }

    const admin = rows[0];
    const isValid = await bcrypt.compare(password, admin.password_hash);

    if (!isValid) {
      return res.status(401).json({ success: false, message: 'Username atau password admin salah' });
    }

    const token = jwt.sign(
      { id: admin.admin_id, username: admin.username, role: 'SUPER_ADMIN' },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
    );

    res.json({
      success: true,
      data: {
        token,
        admin: { id: admin.admin_id, username: admin.username, email: admin.email, role: 'SUPER_ADMIN' }
      }
    });
  } catch (error) {
    console.error('Admin login error:', error);
    res.status(500).json({ success: false, message: 'Server error saat login admin' });
  }
};

// POST /api/auth/staff/login - Staff Scanner login with app_access_key
const staffLogin = async (req, res) => {
  try {
    const { app_access_key } = req.body;

    if (!app_access_key) {
      return res.status(400).json({ success: false, message: 'Access key diperlukan' });
    }

    const [rows] = await pool.query(
      `SELECT s.*, t.domain_name, t.name as tenant_name,
              e.event_name as assigned_event_name, e.event_date as assigned_event_date
       FROM staff_account s
       JOIN tenant t ON s.tenant_id = t.tenant_id
       LEFT JOIN event e ON s.assigned_event_id = e.event_id
       WHERE s.app_access_key = ?`,
      [app_access_key]
    );

    if (rows.length === 0) {
      return res.status(401).json({ success: false, message: 'Access key tidak valid' });
    }

    const staff = rows[0];

    const token = jwt.sign(
      { id: staff.staff_id, tenantId: staff.tenant_id, role: 'STAFF', staffRole: staff.role },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
    );

    res.json({
      success: true,
      data: {
        token,
        staff: {
          staff_id: staff.staff_id,
          name: staff.name,
          role: staff.role,
          email: staff.email || null,
          tenant_id: staff.tenant_id,
          tenant_name: staff.tenant_name,
          domain: staff.domain_name,
          assigned_event_id: staff.assigned_event_id || null,
          assigned_event_name: staff.assigned_event_name || null,
          assigned_event_date: staff.assigned_event_date || null,
          gate_name: staff.gate_name || null
        }
      }
    });
  } catch (error) {
    console.error('Staff login error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// POST /api/auth/login - Unified Login (Auto-detects Super Admin vs Tenant EO)
const unifiedLogin = async (req, res) => {
  try {
    const { username, email, password, domain_name } = req.body;
    const identifier = (username || email || '').trim();

    if (!identifier || !password) {
      return res.status(400).json({
        success: false,
        message: 'Username/Email dan password wajib diisi.'
      });
    }

    // 1. Check if user is Super Admin
    const [adminRows] = await pool.query(
      'SELECT * FROM saas_admin WHERE username = ? OR email = ?',
      [identifier, identifier]
    );

    if (adminRows.length > 0) {
      const admin = adminRows[0];
      const isValid = await bcrypt.compare(password, admin.password_hash);
      if (isValid) {
        const token = jwt.sign(
          { id: admin.admin_id, username: admin.username, role: 'SUPER_ADMIN' },
          process.env.JWT_SECRET,
          { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
        );

        return res.json({
          success: true,
          message: 'Login Super Admin berhasil!',
          data: {
            role: 'SUPER_ADMIN',
            redirect: '/admin',
            token,
            admin: { id: admin.admin_id, username: admin.username, email: admin.email, role: 'SUPER_ADMIN' }
          }
        });
      }
    }

    // 2. Check if user is Tenant (Event Organizer)
    let tenantQuery = `
      SELECT t.tenant_id, t.domain_name, t.name, t.email, t.package_id,
             t.max_event_limit, t.brand_logo, t.custom_domain,
             t.tenant_username, t.tenant_password_hash, t.must_change_password,
             tb.tenant_status, tb.current_deposit_balance, tb.rental_start_date, tb.rental_end_date
      FROM tenant t
      JOIN tenant_billing tb ON t.tenant_id = tb.tenant_id
      WHERE (t.tenant_username = ? OR t.email = ?)
    `;
    const params = [identifier, identifier];

    if (domain_name) {
      tenantQuery += ` AND (t.domain_name = ? OR t.custom_domain = ?)`;
      params.push(domain_name, domain_name);
    }

    const [tenantRows] = await pool.query(tenantQuery, params);

    if (tenantRows.length > 0) {
      const tenant = tenantRows[0];

      if (tenant.tenant_status === 'PENDING_PROVISION' || !tenant.tenant_password_hash) {
        return res.status(403).json({
          success: false,
          message: 'Akun Anda sedang dalam antrean verifikasi & provisi manual oleh Super Admin. Kredensial akan dikirimkan ke WhatsApp/Email Anda segera.',
          code: 'PENDING_PROVISION'
        });
      }

      // Blocked / rejected tenants cannot login (backend-enforced)
      if (tenant.tenant_status === 'BLOCKED') {
        return res.status(403).json({
          success: false,
          message: 'Akun Anda telah diblokir oleh Admin. Hubungi Super Admin untuk informasi lebih lanjut.',
          code: 'TENANT_BLOCKED'
        });
      }
      if (tenant.tenant_status === 'REJECTED') {
        return res.status(403).json({
          success: false,
          message: 'Pendaftaran akun Anda telah ditolak oleh Admin.',
          code: 'TENANT_REJECTED'
        });
      }

      const isValid = await bcrypt.compare(password, tenant.tenant_password_hash);
      if (isValid) {
        if (tenant.tenant_status === 'EXPIRED') {
          return res.status(403).json({
            success: false,
            message: 'Masa sewa platform Anda telah berakhir. Silakan hubungi admin untuk perpanjangan.',
            code: 'TENANT_EXPIRED'
          });
        }

        const token = jwt.sign(
          {
            id: tenant.tenant_id,
            tenant_id: tenant.tenant_id,
            domain: tenant.domain_name,
            role: 'TENANT_OWNER',
            package_id: tenant.package_id,
            max_event_limit: tenant.max_event_limit,
            username: tenant.tenant_username
          },
          process.env.JWT_SECRET,
          { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
        );

        const { tenant_password_hash, ...safeTenant } = tenant;
        pool.query('UPDATE tenant SET last_login_at = NOW() WHERE tenant_id = ?', [tenant.tenant_id]).catch(() => {});
        return res.json({
          success: true,
          message: 'Login Event Organizer berhasil!',
          data: {
            role: 'TENANT_OWNER',
            redirect: '/dashboard',
            token,
            tenant: safeTenant
          }
        });
      }
    }

    return res.status(401).json({
      success: false,
      message: 'Username/Email atau password salah.'
    });
  } catch (error) {
    console.error('Unified login error:', error);
    res.status(500).json({ success: false, message: 'Server error saat login' });
  }
};

module.exports = {
  unifiedLogin,
  onboardTenant,
  tenantLogin,
  adminLogin,
  staffLogin
};
