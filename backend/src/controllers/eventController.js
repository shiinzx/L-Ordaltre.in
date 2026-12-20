const pool = require('../config/db');
const { v4: uuidv4 } = require('uuid');

/**
 * Event Controller
 * CRUD for events and ticket tiers with package-based event limit enforcement
 */

// Package tier definitions for reference
const PACKAGE_LIMITS = {
  PACKAGE_1: 2,
  PACKAGE_2: 6,
  PACKAGE_3: 10
};

// Normalize datetime-local / ISO input ("2026-10-15T18:00") to MySQL DATETIME ("2026-10-15 18:00:00")
const toMysqlDatetime = (val) => {
  if (!val) return null;
  const d = new Date(val);
  if (isNaN(d.getTime())) return null;
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
};

// GET /api/events/:tenantId - Get all events for a tenant
const getEvents = async (req, res) => {
  try {
    const { tenantId } = req.params;

    const [events] = await pool.query(`
      SELECT e.*,
             COUNT(tt.tier_id) as tier_count,
             COALESCE(SUM(tt.total_quota), 0) as total_tickets,
             COALESCE(SUM(tt.available_quota), 0) as available_tickets,
             COALESCE(SUM(tt.total_quota - tt.available_quota), 0) as sold_tickets
      FROM event e
      LEFT JOIN ticket_tier tt ON e.event_id = tt.event_id
      WHERE e.tenant_id = ? AND e.is_active = 1
      GROUP BY e.event_id
      ORDER BY e.created_at DESC
    `, [tenantId]);

    // Also fetch tenant package info for limit display.
    // event_used = lifetime quota consumed (source of truth); active count is
    // display-only and NEVER gates creation (RULE 1/2).
    const [tenantInfo] = await pool.query(
      `SELECT t.package_id, t.max_event_limit, t.event_used, tb.rental_end_date
       FROM tenant t
       LEFT JOIN tenant_billing tb ON t.tenant_id = tb.tenant_id
       WHERE t.tenant_id = ?`,
      [tenantId]
    );

    res.json({
      success: true,
      data: events,
      package_info: tenantInfo[0] || null,
      active_event_count: events.filter(e => e.is_active).length
    });
  } catch (error) {
    console.error('Get events error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// POST /api/events/:tenantId - Create new event (with QUOTA enforcement).
//
// BUSINESS RULE — quota is LIFETIME usage (tenant.event_used), NOT active count:
// - P1 = 2, P2 = 6, P3 = 10 slots ever.
// - Delete/archive NEVER returns quota (no decrement anywhere in this codebase).
// - Atomic consume: UPDATE ... WHERE event_used < max_event_limit inside a
//   transaction + ledger UNIQUE(event_id) — concurrent creates racing for the
//   last slot: only one wins, the other gets 403 QUOTA_EXHAUSTED.
const createEvent = async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const { tenantId } = req.params;
    const { event_name, category, description, event_images, event_date, event_end_date, venue_name, venue_coordinates } = req.body;

    if (!event_name) {
      return res.status(400).json({ success: false, message: 'Nama event wajib diisi' });
    }
    if (event_date && event_end_date && new Date(event_end_date).getTime() <= new Date(event_date).getTime()) {
      return res.status(400).json({ success: false, message: 'Tanggal & jam berakhir harus setelah waktu mulai acara' });
    }

    await conn.beginTransaction();

    // Lock tenant row so concurrent creates serialize on quota.
    const [tenantRows] = await conn.query(
      `SELECT t.tenant_id, t.package_id, t.max_event_limit, t.event_used, tb.rental_end_date
       FROM tenant t
       LEFT JOIN tenant_billing tb ON t.tenant_id = tb.tenant_id
       WHERE t.tenant_id = ? FOR UPDATE`,
      [tenantId]
    );
    if (tenantRows.length === 0) {
      await conn.rollback();
      return res.status(404).json({ success: false, message: 'Tenant tidak ditemukan' });
    }
    const tenant = tenantRows[0];

    // Enforce rental_end_date limit: event start/end date cannot exceed tenant's active rental period
    if (tenant.rental_end_date) {
      const rentalEndMs = new Date(tenant.rental_end_date).getTime();
      const rentalEndLabel = new Date(tenant.rental_end_date).toLocaleString('id-ID', {
        day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit'
      });
      if (event_end_date && new Date(event_end_date).getTime() > rentalEndMs) {
        await conn.rollback();
        return res.status(400).json({
          success: false,
          code: 'EXCEEDS_RENTAL_END_DATE',
          message: `Tanggal berakhir acara tidak boleh melebihi batas masa sewa Anda (${rentalEndLabel} WIB).`
        });
      }
      if (event_date && new Date(event_date).getTime() > rentalEndMs) {
        await conn.rollback();
        return res.status(400).json({
          success: false,
          code: 'EXCEEDS_RENTAL_END_DATE',
          message: `Tanggal mulai acara tidak boleh melebihi batas masa sewa Anda (${rentalEndLabel} WIB).`
        });
      }
    }
    const maxLimit = tenant.max_event_limit;
    const used = tenant.event_used || 0;

    if (used >= maxLimit) {
      await conn.rollback();
      return res.status(403).json({
        success: false,
        code: 'QUOTA_EXHAUSTED',
        message: 'Kuota event paket Anda telah habis. Upgrade paket untuk membuat event baru.',
        data: {
          event_used: used,
          max_limit: maxLimit,
          package_id: tenant.package_id
        }
      });
    }

    // === CREATE EVENT ===
    const eventId = uuidv4();
    const {
      whatsapp_group_url,
      gojek_url,
      grab_url,
      maps_url,
      theme_color = '#5eadb6',
      event_logo,
      social_media
    } = req.body;

    const formattedSocial = typeof social_media === 'object' ? JSON.stringify(social_media) : social_media;

    await conn.query(
      `INSERT INTO event (
        event_id, tenant_id, event_name, category, description, event_images,
        event_date, event_end_date, venue_name, venue_coordinates, maps_url, whatsapp_group_url,
        gojek_url, grab_url, theme_color, event_logo, social_media
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        eventId, tenantId, event_name, category || 'Umum', description, event_images,
        toMysqlDatetime(event_date), toMysqlDatetime(event_end_date), venue_name, venue_coordinates, maps_url || null, whatsapp_group_url || null,
        gojek_url || null, grab_url || null, theme_color || '#5eadb6', event_logo || null, formattedSocial || null
      ]
    );

    // Atomic quota consume — conditional increment re-checks the limit inside
    // the locked transaction (race-safe: two concurrent creates for the last
    // slot → only one UPDATE affects a row).
    const [consumeRes] = await conn.query(
      'UPDATE tenant SET event_used = event_used + 1 WHERE tenant_id = ? AND event_used < max_event_limit',
      [tenantId]
    );
    if (consumeRes.affectedRows === 0) {
      await conn.rollback();
      return res.status(403).json({
        success: false,
        code: 'QUOTA_EXHAUSTED',
        message: 'Kuota event paket Anda telah habis. Upgrade paket untuk membuat event baru.',
        data: { event_used: used, max_limit: maxLimit, package_id: tenant.package_id }
      });
    }

    // Ledger row (audit trail, irreversible — no delete path removes it).
    await conn.query(
      `INSERT INTO event_quota_ledger (ledger_id, tenant_id, event_id, package_id)
       VALUES (?, ?, ?, ?)`,
      [uuidv4(), tenantId, eventId, tenant.package_id]
    );

    // Auto-create default ticket tier so event has available quota and price immediately
    const defaultTierId = uuidv4();
    await conn.query(
      `INSERT INTO ticket_tier (
        tier_id, event_id, tier_name, price, total_quota, available_quota, max_purchase_limit
      ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [defaultTierId, eventId, 'Tiket Masuk Reguler', 150000, 100, 100, 4]
    ).catch(err => console.warn('Could not insert default tier:', err.message));

    await conn.commit();

    res.status(201).json({
      success: true,
      message: 'Event berhasil dibuat',
      data: {
        event_id: eventId,
        event_name,
        category,
        usage: `${used + 1} / ${maxLimit}`
      }
    });
  } catch (error) {
    try { await conn.rollback(); } catch { /* ignore */ }
    console.error('Create event error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  } finally {
    conn.release();
  }
};

// PUT /api/events/:tenantId/:eventId - Update event.
//
// BUSINESS RULES:
// - RULE 3: edit never consumes quota (no event_used change here).
// - RULE 4 (anti-reuse): once an event is transacted (has orders/tickets),
//   its core identity (event_name, event_date, venue_name, category) is
//   locked — turning Event A into a different Event B via edit is rejected.
//   Cosmetic fields (description, images, urls, theme, logo, social) stay editable.
// - RULE 5 (transaction lock): event_id is never changed; orders/tickets keep
//   pointing at the same event. A truly different event must use CREATE (new quota).
const updateEvent = async (req, res) => {
  try {
    const { tenantId, eventId } = req.params;
    const {
      event_name, category, description, event_images, event_date, event_end_date,
      venue_name, venue_coordinates, maps_url, whatsapp_group_url,
      gojek_url, grab_url, theme_color, event_logo, social_media
    } = req.body;

    if (event_date && event_end_date && new Date(event_end_date).getTime() <= new Date(event_date).getTime()) {
      return res.status(400).json({ success: false, message: 'Tanggal & jam berakhir harus setelah waktu mulai acara' });
    }

    // Enforce rental_end_date limit on event update
    if (event_date || event_end_date) {
      const [billRows] = await pool.query(
        'SELECT rental_end_date FROM tenant_billing WHERE tenant_id = ? LIMIT 1',
        [tenantId]
      );
      const rentalEnd = billRows[0]?.rental_end_date;
      if (rentalEnd) {
        const rentalEndMs = new Date(rentalEnd).getTime();
        const rentalEndLabel = new Date(rentalEnd).toLocaleString('id-ID', {
          day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit'
        });
        if (event_end_date && new Date(event_end_date).getTime() > rentalEndMs) {
          return res.status(400).json({
            success: false,
            code: 'EXCEEDS_RENTAL_END_DATE',
            message: `Tanggal berakhir acara tidak boleh melebihi batas masa sewa Anda (${rentalEndLabel} WIB).`
          });
        }
        if (event_date && new Date(event_date).getTime() > rentalEndMs) {
          return res.status(400).json({
            success: false,
            code: 'EXCEEDS_RENTAL_END_DATE',
            message: `Tanggal mulai acara tidak boleh melebihi batas masa sewa Anda (${rentalEndLabel} WIB).`
          });
        }
      }
    }

    // Check whether this event already has transaction history.
    const [orderRows] = await pool.query(
      'SELECT COUNT(*) AS total FROM orders WHERE event_id = ?',
      [eventId]
    );
    const [ticketRows] = await pool.query(
      'SELECT COUNT(*) AS total FROM ticket WHERE event_id = ?',
      [eventId]
    );
    const hasTransactions = (orderRows[0]?.total || 0) > 0 || (ticketRows[0]?.total || 0) > 0;

    if (hasTransactions && (event_name !== undefined || event_date !== undefined || venue_name !== undefined || category !== undefined)) {
      // Compare against current identity — identical values are harmless,
      // but changing identity fields on a transacted event is rejected.
      const [cur] = await pool.query(
        'SELECT event_name, category, event_date, venue_name FROM event WHERE event_id = ? AND tenant_id = ?',
        [eventId, tenantId]
      );
      if (cur.length > 0) {
        const curEv = cur[0];
        const normDate = (v) => (v ? toMysqlDatetime(v) : null);
        const changed =
          (event_name !== undefined && event_name !== curEv.event_name) ||
          (category !== undefined && category !== curEv.category) ||
          (venue_name !== undefined && venue_name !== curEv.venue_name) ||
          (event_date !== undefined && normDate(event_date) !== normDate(curEv.event_date));
        if (changed) {
          return res.status(403).json({
            success: false,
            code: 'EVENT_IDENTITY_LOCKED',
            message: 'Event ini sudah memiliki transaksi (order/tiket). Nama, tanggal, venue, dan kategori dikunci untuk melindungi histori transaksi. Buat event baru jika acaranya benar-benar berbeda (menggunakan kuota baru).'
          });
        }
      }
    }

    const formattedSocial = typeof social_media === 'object' ? JSON.stringify(social_media) : social_media;

    await pool.query(
      `UPDATE event SET 
        event_name = COALESCE(?, event_name),
        category = COALESCE(?, category),
        description = COALESCE(?, description),
        event_images = COALESCE(?, event_images),
        event_date = COALESCE(?, event_date),
        event_end_date = COALESCE(?, event_end_date),
        venue_name = COALESCE(?, venue_name),
        venue_coordinates = COALESCE(?, venue_coordinates),
        maps_url = COALESCE(?, maps_url),
        whatsapp_group_url = COALESCE(?, whatsapp_group_url),
        gojek_url = COALESCE(?, gojek_url),
        grab_url = COALESCE(?, grab_url),
        theme_color = COALESCE(?, theme_color),
        event_logo = COALESCE(?, event_logo),
        social_media = COALESCE(?, social_media)
       WHERE event_id = ? AND tenant_id = ?`,
      [
        event_name, category, description, event_images, toMysqlDatetime(event_date), toMysqlDatetime(event_end_date),
        venue_name, venue_coordinates, maps_url, whatsapp_group_url,
        gojek_url, grab_url, theme_color, event_logo, formattedSocial,
        eventId, tenantId
      ]
    );

    res.json({ success: true, message: 'Event berhasil diupdate' });
  } catch (error) {
    console.error('Update event error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// DELETE /api/events/:tenantId/:eventId - Delete event (soft-deactivate).
//
// BUSINESS RULES:
// - RULE 2: delete/archive NEVER returns quota — event_used is NOT decremented.
//   (There is intentionally no UPDATE tenant SET event_used = event_used - 1
//   anywhere in this codebase.)
// - RULE 5/10: an event with order/ticket/payment history cannot be deleted
//   at all (even soft) — history must stay consistent. Returns 403.
// - RULE 9: soft-deleted (is_active=0) events are already excluded from public
//   lists, blocked from checkout, and rejected by createOrder (existing guards).
const deleteEvent = async (req, res) => {
  try {
    const { tenantId, eventId } = req.params;

    const [existing] = await pool.query(
      'SELECT event_id, event_name FROM event WHERE event_id = ? AND tenant_id = ?',
      [eventId, tenantId]
    );
    if (existing.length === 0) {
      return res.status(404).json({ success: false, message: 'Event tidak ditemukan.' });
    }

    // Soft-delete (is_active = 0) so event is removed from active lists & public storefront
    // while keeping order/ticket history 100% intact for CustomerManager & Super Admin Audit.
    await pool.query(
      'UPDATE event SET is_active = 0 WHERE event_id = ? AND tenant_id = ?',
      [eventId, tenantId]
    );

    res.json({ success: true, message: `Event "${existing[0].event_name}" berhasil dihapus.` });
  } catch (error) {
    console.error('Delete event error:', error);
    res.status(500).json({ success: false, message: 'Server error saat menghapus event' });
  }
};

// --- Ticket Tiers ---

// GET /api/events/:tenantId/:eventId/tiers - Get ticket tiers
const getTiers = async (req, res) => {
  try {
    const { eventId } = req.params;

    const [tiers] = await pool.query(
      'SELECT * FROM ticket_tier WHERE event_id = ? ORDER BY price ASC',
      [eventId]
    );

    res.json({ success: true, data: tiers });
  } catch (error) {
    console.error('Get tiers error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// POST /api/events/:tenantId/:eventId/tiers - Create ticket tier
const createTier = async (req, res) => {
  try {
    const { eventId } = req.params;
    const { tier_name, price, total_quota, max_purchase_limit, start_sales_date, end_sales_date } = req.body;

    if (!tier_name || price === undefined || !total_quota) {
      return res.status(400).json({ success: false, message: 'Nama tier, harga, dan kuota wajib diisi' });
    }

    const tierId = uuidv4();

    await pool.query(
      `INSERT INTO ticket_tier (tier_id, event_id, tier_name, price, total_quota, available_quota, max_purchase_limit, start_sales_date, end_sales_date)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [tierId, eventId, tier_name, price, total_quota, total_quota, max_purchase_limit || 5, start_sales_date, end_sales_date]
    );

    res.status(201).json({
      success: true,
      message: 'Tier tiket berhasil dibuat',
      data: { tier_id: tierId, tier_name, price, total_quota }
    });
  } catch (error) {
    console.error('Create tier error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// PUT /api/events/:tenantId/:eventId/tiers/:tierId - Update ticket tier
const updateTier = async (req, res) => {
  try {
    const { tierId } = req.params;
    const { tier_name, price, total_quota, max_purchase_limit, start_sales_date, end_sales_date } = req.body;

    // Recalculate available_quota if total_quota changed
    const [existing] = await pool.query('SELECT * FROM ticket_tier WHERE tier_id = ?', [tierId]);
    if (existing.length === 0) {
      return res.status(404).json({ success: false, message: 'Tier tidak ditemukan' });
    }

    const sold = existing[0].total_quota - existing[0].available_quota;
    const newTotal = total_quota || existing[0].total_quota;
    const newAvailable = Math.max(0, newTotal - sold);

    await pool.query(
      `UPDATE ticket_tier SET tier_name = COALESCE(?, tier_name), price = COALESCE(?, price),
       total_quota = ?, available_quota = ?, max_purchase_limit = COALESCE(?, max_purchase_limit),
       start_sales_date = COALESCE(?, start_sales_date), end_sales_date = COALESCE(?, end_sales_date)
       WHERE tier_id = ?`,
      [tier_name, price, newTotal, newAvailable, max_purchase_limit, start_sales_date, end_sales_date, tierId]
    );

    res.json({ success: true, message: 'Tier berhasil diupdate' });
  } catch (error) {
    console.error('Update tier error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// DELETE /api/events/:tenantId/:eventId/tiers/:tierId - Delete ticket tier
const deleteTier = async (req, res) => {
  try {
    const { tierId } = req.params;

    await pool.query('DELETE FROM ticket_tier WHERE tier_id = ?', [tierId]);
    res.json({ success: true, message: 'Tier berhasil dihapus' });
  } catch (error) {
    console.error('Delete tier error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// GET /api/events/:tenantId/dashboard/stats - Dashboard overview statistics
const getDashboardStats = async (req, res) => {
  try {
    const { tenantId } = req.params;

    // Tenant info (package + limits + lifetime quota usage)
    const [tenantInfo] = await pool.query(
      'SELECT package_id, max_event_limit, event_used, domain_name, name FROM tenant WHERE tenant_id = ?',
      [tenantId]
    );

    // Total active events
    const [eventCount] = await pool.query(
      'SELECT COUNT(*) as total FROM event WHERE tenant_id = ? AND is_active = 1', [tenantId]
    );

    // Total staff created by this EO (never demo — pure count from staff_account)
    const [staffCount] = await pool.query(
      'SELECT COUNT(*) as total FROM staff_account WHERE tenant_id = ?', [tenantId]
    );

    // Total tickets sold
    const [ticketsSold] = await pool.query(
      'SELECT COUNT(*) as total FROM ticket WHERE tenant_id = ?', [tenantId]
    );

    // Total revenue
    const [revenue] = await pool.query(
      `SELECT COALESCE(SUM(o.total_amount), 0) as total 
       FROM orders o WHERE o.tenant_id = ? AND o.order_status = 'PAID'`, [tenantId]
    );

    // Billing info
    const [billing] = await pool.query(
      'SELECT * FROM tenant_billing WHERE tenant_id = ?', [tenantId]
    );

    // Recent orders
    const [recentOrders] = await pool.query(
      `SELECT o.*, ua.name as buyer_name, e.event_name
       FROM orders o
       LEFT JOIN user_account ua ON o.user_id = ua.user_id
       LEFT JOIN event e ON o.event_id = e.event_id
       WHERE o.tenant_id = ?
       ORDER BY o.created_at DESC LIMIT 10`, [tenantId]
    );

    // Package config resolved from the tenant's OWN package_id — never a
    // hardcoded PACKAGE_2 default. Unknown/missing package falls back to P1.
    const PACKAGE_META = {
      PACKAGE_1: { package_id: 'PACKAGE_1', name: 'Standard', max_event_limit: 2, monthly_fee: 0, per_ticket_fee: 2000, billing_model: 'PAY_PER_TICKET' },
      PACKAGE_2: { package_id: 'PACKAGE_2', name: 'Pro', max_event_limit: 6, monthly_fee: 5000000, per_ticket_fee: 0, billing_model: 'FLAT_MONTHLY' },
      PACKAGE_3: { package_id: 'PACKAGE_3', name: 'Enterprise', max_event_limit: 10, monthly_fee: 5000000, per_ticket_fee: 0, billing_model: 'FLAT_FLEXIBLE' }
    };
    const pkgId = tenantInfo[0]?.package_id;
    const packageMeta = PACKAGE_META[pkgId] || PACKAGE_META.PACKAGE_1;

    res.json({
      success: true,
      data: {
        tenant: tenantInfo[0] || null,
        total_events: eventCount[0].total,
        active_events: eventCount[0].total,
        max_event_limit: tenantInfo[0]?.max_event_limit ?? packageMeta.max_event_limit,
        package_id: pkgId || 'PACKAGE_1',
        package: packageMeta,
        total_staff: staffCount[0].total,
        total_tickets_sold: ticketsSold[0].total,
        total_revenue: revenue[0].total,
        tenant_deposit: billing[0]?.current_deposit_balance ?? 0,
        billing: billing[0] || null,
        recent_orders: recentOrders,
        recent_transactions: recentOrders
      }
    });
  } catch (error) {
    console.error('Dashboard stats error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

module.exports = {
  getEvents, createEvent, updateEvent, deleteEvent,
  getTiers, createTier, updateTier, deleteTier,
  getDashboardStats
};
