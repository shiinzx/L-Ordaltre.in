const pool = require('../config/db');

/**
 * Middleware: checkTenantStatus
 * Package-aware validation:
 * 1. Checks tenant_status != 'PENDING_PROVISION'
 * 2. Enforces rental start/end date boundaries for ALL packages
 * 3. PACKAGE_1 (Standard): Enforces current_deposit_balance > 0 (Rp 2.000 / ticket fee model)
 * 4. PACKAGE_2 & PACKAGE_3: Skips deposit balance check entirely (Flat monthly fee model)
 */
const checkTenantStatus = async (req, res, next) => {
  try {
    const tenantId = req.params.tenantId || req.body.tenant_id || req.query.tenant_id || req.user?.id || req.user?.tenant_id;

    if (!tenantId) {
      return res.status(400).json({ success: false, message: 'Tenant ID diperlukan' });
    }

    const [rows] = await pool.query(
      `SELECT tb.tenant_status, tb.current_deposit_balance, tb.rental_start_date, 
              tb.rental_end_date, tb.auto_block_status,
              t.domain_name, t.package_id, t.max_event_limit
       FROM tenant_billing tb
       JOIN tenant t ON t.tenant_id = tb.tenant_id
       WHERE tb.tenant_id = ?`,
      [tenantId]
    );

    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Tenant tidak ditemukan' });
    }

    const billing = rows[0];

    // Check 0: Tenant still pending manual provisioning by Super Admin
    if (billing.tenant_status === 'PENDING_PROVISION') {
      return res.status(403).json({
        success: false,
        message: 'Akun Anda sedang dalam proses verifikasi dan provisi oleh Super Admin.',
        code: 'TENANT_PENDING_PROVISION'
      });
    }

    // Check 0b: Blocked / rejected tenants cannot perform any tenant activity
    // (create event, tiers, checkout). Backend-enforced, never frontend-only.
    if (billing.tenant_status === 'BLOCKED') {
      return res.status(403).json({
        success: false,
        message: 'Akun EO diblokir oleh Admin. Semua aktivitas tenant dihentikan.',
        code: 'TENANT_BLOCKED'
      });
    }
    if (billing.tenant_status === 'REJECTED') {
      return res.status(403).json({
        success: false,
        message: 'Pendaftaran akun EO telah ditolak oleh Admin.',
        code: 'TENANT_REJECTED'
      });
    }

    const now = new Date();
    const startDate = billing.rental_start_date ? new Date(billing.rental_start_date) : null;
    const endDate = billing.rental_end_date ? new Date(billing.rental_end_date) : null;

    // Check 1: Rental period expired (applies to ALL packages)
    if (endDate && now > endDate) {
      await pool.query(
        `UPDATE tenant_billing SET tenant_status = 'EXPIRED' WHERE tenant_id = ?`,
        [tenantId]
      );
      return res.status(403).json({
        success: false,
        message: 'Masa sewa tenant telah berakhir. Silakan hubungi admin untuk perpanjangan.',
        code: 'TENANT_EXPIRED'
      });
    }

    // Check 1b: Rental period not started yet
    if (startDate && now < startDate) {
      return res.status(403).json({
        success: false,
        message: 'Masa sewa tenant belum dimulai.',
        code: 'TENANT_NOT_STARTED'
      });
    }

    // Check 2: Deposit balance depleted — ONLY for PACKAGE_1 (Pay-Per-Ticket)
    if (billing.package_id === 'PACKAGE_1') {
      if (parseFloat(billing.current_deposit_balance) <= 0 || billing.auto_block_status) {
        await pool.query(
          `UPDATE tenant_billing SET auto_block_status = 1, tenant_status = 'BLOCKED_DEPOSIT' WHERE tenant_id = ?`,
          [tenantId]
        );
        return res.status(403).json({
          success: false,
          message: 'Saldo deposit habis. Fitur checkout tiket diblokir. Silakan top-up deposit di dashboard billing.',
          code: 'DEPOSIT_DEPLETED',
          current_balance: billing.current_deposit_balance
        });
      }
    }
    // PACKAGE_2 and PACKAGE_3: Skip deposit balance check entirely

    // All checks passed — attach tenant info to request
    req.tenant = billing;
    req.tenantId = tenantId;
    next();
  } catch (error) {
    console.error('Tenant middleware error:', error);
    return res.status(500).json({ success: false, message: 'Server error saat memeriksa status tenant' });
  }
};

/**
 * Middleware: resolveTenantByDomain
 * Resolves tenant from subdomain or custom domain
 */
const resolveTenantByDomain = async (req, res, next) => {
  try {
    const domain = req.params.domain || req.hostname.split('.')[0];

    const [rows] = await pool.query(
      `SELECT t.*, tb.tenant_status, tb.current_deposit_balance, 
              tb.rental_start_date, tb.rental_end_date, tb.auto_block_status
       FROM tenant t
       JOIN tenant_billing tb ON t.tenant_id = tb.tenant_id
       WHERE t.domain_name = ? OR t.custom_domain = ?`,
      [domain, req.hostname]
    );

    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Tenant tidak ditemukan untuk domain ini' });
    }

    req.tenant = rows[0];
    req.tenantId = rows[0].tenant_id;
    next();
  } catch (error) {
    console.error('Resolve tenant error:', error);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
};

module.exports = { checkTenantStatus, resolveTenantByDomain };
