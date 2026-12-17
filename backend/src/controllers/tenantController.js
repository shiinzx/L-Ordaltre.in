const pool = require('../config/db');
const { v4: uuidv4 } = require('uuid');
const bcrypt = require('bcryptjs');

/**
 * Tenant Controller
 * Manages tenant configuration, billing, and payment settings
 */

// GET /api/tenant/:tenantId/profile - Get tenant profile
const getTenantProfile = async (req, res) => {
  try {
    const { tenantId } = req.params;

    const [rows] = await pool.query(`
      SELECT t.*, tb.current_deposit_balance, tb.rental_start_date, tb.rental_end_date,
             tb.tenant_status, tb.auto_block_status, tb.last_topup_date,
             tpc.pg_provider, tpc.is_active as pg_active
      FROM tenant t
      JOIN tenant_billing tb ON t.tenant_id = tb.tenant_id
      LEFT JOIN tenant_payment_config tpc ON t.tenant_id = tpc.tenant_id
      WHERE t.tenant_id = ?
    `, [tenantId]);

    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Tenant tidak ditemukan' });
    }

    // NEVER expose password hash to frontend
    const { tenant_password_hash, ...safeProfile } = rows[0];
    res.json({ success: true, data: safeProfile });
  } catch (error) {
    console.error('Get tenant profile error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// PUT /api/tenant/:tenantId/password - EO change password.
// Required on first login (must_change_password=1); clears the flag after success.
const changePassword = async (req, res) => {
  try {
    const { tenantId } = req.params;
    const { current_password, new_password } = req.body || {};

    if (!new_password || String(new_password).length < 8) {
      return res.status(400).json({ success: false, message: 'Password baru minimal 8 karakter.' });
    }

    const [rows] = await pool.query(
      'SELECT tenant_password_hash, must_change_password FROM tenant WHERE tenant_id = ?',
      [tenantId]
    );
    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Tenant tidak ditemukan' });
    }

    // If EO already set a password before (not first-login), verify current password
    if (!rows[0].must_change_password) {
      if (!current_password) {
        return res.status(400).json({ success: false, message: 'Password saat ini wajib diisi.' });
      }
      const ok = await bcrypt.compare(current_password, rows[0].tenant_password_hash);
      if (!ok) {
        return res.status(401).json({ success: false, message: 'Password saat ini salah.' });
      }
    }

    const hash = await bcrypt.hash(String(new_password), 10);
    await pool.query(
      'UPDATE tenant SET tenant_password_hash = ?, must_change_password = 0, updated_at = NOW() WHERE tenant_id = ?',
      [hash, tenantId]
    );

    res.json({ success: true, message: 'Password berhasil diganti.' });
  } catch (error) {
    console.error('Change password error:', error);
    res.status(500).json({ success: false, message: 'Server error saat ganti password' });
  }
};

// PUT /api/tenant/:tenantId/settings - Update tenant settings
const updateSettings = async (req, res) => {
  try {
    const { tenantId } = req.params;
    const { brand_logo, custom_domain, refund_h_days, refund_percent, ticketing_site_title, ticketing_site_tagline } = req.body;

    await pool.query(
      `UPDATE tenant SET brand_logo = COALESCE(?, brand_logo), 
       custom_domain = COALESCE(?, custom_domain),
       refund_h_days = COALESCE(?, refund_h_days), 
       refund_percent = COALESCE(?, refund_percent),
       ticketing_site_title = COALESCE(?, ticketing_site_title),
       ticketing_site_tagline = COALESCE(?, ticketing_site_tagline)
       WHERE tenant_id = ?`,
      [brand_logo, custom_domain, refund_h_days, refund_percent, ticketing_site_title, ticketing_site_tagline, tenantId]
    );

    res.json({ success: true, message: 'Pengaturan berhasil diupdate' });
  } catch (error) {
    console.error('Update settings error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// PUT /api/tenant/:tenantId/payment-config - Update payment gateway config
const updatePaymentConfig = async (req, res) => {
  try {
    const { tenantId } = req.params;
    const { pg_provider, server_key, client_key } = req.body;

    if (!server_key || !client_key) {
      return res.status(400).json({ success: false, message: 'Server key dan client key wajib diisi' });
    }

    const [existing] = await pool.query('SELECT config_id FROM tenant_payment_config WHERE tenant_id = ?', [tenantId]);

    if (existing.length > 0) {
      await pool.query(
        `UPDATE tenant_payment_config SET pg_provider = ?, server_key = ?, client_key = ?, is_active = TRUE WHERE tenant_id = ?`,
        [pg_provider || 'MIDTRANS', server_key, client_key, tenantId]
      );
    } else {
      await pool.query(
        `INSERT INTO tenant_payment_config (config_id, tenant_id, pg_provider, server_key, client_key) VALUES (?, ?, ?, ?, ?)`,
        [uuidv4(), tenantId, pg_provider || 'MIDTRANS', server_key, client_key]
      );
    }

    res.json({ success: true, message: 'Payment config berhasil diupdate' });
  } catch (error) {
    console.error('Update payment config error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// POST /api/tenant/:tenantId/topup - Top up deposit balance
const topupDeposit = async (req, res) => {
  try {
    const { tenantId } = req.params;
    const { amount } = req.body;

    if (!amount || amount <= 0) {
      return res.status(400).json({ success: false, message: 'Jumlah top-up tidak valid' });
    }

    const conn = await pool.getConnection();
    await conn.beginTransaction();

    try {
      // Update balance
      await conn.query(
        `UPDATE tenant_billing SET current_deposit_balance = current_deposit_balance + ?, 
         last_topup_date = NOW(), auto_block_status = FALSE, tenant_status = 'ACTIVE'
         WHERE tenant_id = ?`,
        [amount, tenantId]
      );

      // Log deposit
      await conn.query(
        `INSERT INTO deposit_log (log_id, tenant_id, transaction_type, amount) VALUES (?, ?, 'TOPUP', ?)`,
        [uuidv4(), tenantId, amount]
      );

      await conn.commit();

      const [billing] = await pool.query('SELECT * FROM tenant_billing WHERE tenant_id = ?', [tenantId]);

      res.json({ success: true, message: 'Top-up berhasil', data: billing[0] });
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  } catch (error) {
    console.error('Topup error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// GET /api/tenant/:tenantId/deposit-log - Get deposit transaction history
const getDepositLog = async (req, res) => {
  try {
    const { tenantId } = req.params;

    const [logs] = await pool.query(
      `SELECT dl.*, t.ticket_id as related_ticket
       FROM deposit_log dl
       LEFT JOIN ticket t ON dl.ticket_id = t.ticket_id
       WHERE dl.tenant_id = ?
       ORDER BY dl.log_date DESC LIMIT 50`,
      [tenantId]
    );

    res.json({ success: true, data: logs });
  } catch (error) {
    console.error('Get deposit log error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// GET /api/tenant/:tenantId/invoices - Get subscription invoices
const getInvoices = async (req, res) => {
  try {
    const { tenantId } = req.params;

    const [invoices] = await pool.query(
      'SELECT * FROM tenant_subscription_invoice WHERE tenant_id = ? ORDER BY created_at DESC',
      [tenantId]
    );

    res.json({ success: true, data: invoices });
  } catch (error) {
    console.error('Get invoices error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

module.exports = { getTenantProfile, updateSettings, updatePaymentConfig, topupDeposit, getDepositLog, getInvoices, changePassword };
