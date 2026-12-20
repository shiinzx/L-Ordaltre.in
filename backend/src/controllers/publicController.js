const pool = require('../config/db');

/**
 * Public Controller
 * Handles unauthenticated requests for landing page data
 * Updated for 3-Tier Package pricing
 */

// Package pricing definitions
const PACKAGES = {
  PACKAGE_1: { id: 'PACKAGE_1', name: 'Standard (Pay-Per-Ticket)', monthly_fee: 0, per_ticket_fee: 5000, max_events: 2 },
  PACKAGE_2: { id: 'PACKAGE_2', name: 'Pro (Flat Monthly)', monthly_fee: 5000000, per_ticket_fee: 0, max_events: 6 },
  PACKAGE_3: { id: 'PACKAGE_3', name: 'Enterprise (Multi-Month)', monthly_fee: 5000000, per_ticket_fee: 0, max_events: 10 },
};

// GET /api/public/events/active - Get all active events (package-aware)
const getActiveEvents = async (req, res) => {
  try {
    const { category, limit = 20 } = req.query;

    let query = `
      SELECT e.event_id, e.tenant_id, e.event_name, e.category, e.description, e.event_images,
             e.event_date, e.event_end_date, e.venue_name, e.venue_coordinates, e.maps_url, e.whatsapp_group_url,
             e.gojek_url, e.grab_url, e.theme_color, e.social_media, e.created_at,
             t.domain_name, t.brand_logo, t.package_id, t.name as organizer_name,
             tb.tenant_status,
             (COALESCE(e.event_end_date, e.event_date) < NOW()) as is_ended,
             MIN(tt.price) as min_price,
             MAX(tt.price) as max_price,
             SUM(tt.total_quota) as total_tickets,
             SUM(tt.available_quota) as available_tickets
      FROM event e
      JOIN tenant t ON e.tenant_id = t.tenant_id
      JOIN tenant_billing tb ON t.tenant_id = tb.tenant_id
      LEFT JOIN ticket_tier tt ON e.event_id = tt.event_id
      WHERE tb.tenant_status = 'ACTIVE'
        AND tb.rental_end_date >= NOW()
        AND e.is_active = 1
        AND (
          (t.package_id = 'PACKAGE_1' AND tb.current_deposit_balance > 0)
          OR t.package_id IN ('PACKAGE_2', 'PACKAGE_3')
        )
    `;

    const params = [];

    if (category && category !== 'Semua') {
      query += ` AND e.category = ?`;
      params.push(category);
    }

    query += ` GROUP BY e.event_id ORDER BY e.created_at DESC LIMIT ?`;
    params.push(parseInt(limit));

    const [events] = await pool.query(query, params);

    events.forEach(evt => {
      if (evt.social_media && typeof evt.social_media === 'string') {
        try {
          evt.social_media = JSON.parse(evt.social_media);
        } catch (e) {}
      }
    });

    res.json({ success: true, data: events });
  } catch (error) {
    console.error('Get active events error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// GET /api/public/events/categories - Get all categories with event count
const getCategories = async (req, res) => {
  try {
    const [categories] = await pool.query(`
      SELECT e.category, COUNT(*) as event_count
      FROM event e
      JOIN tenant t ON e.tenant_id = t.tenant_id
      JOIN tenant_billing tb ON t.tenant_id = tb.tenant_id
      WHERE tb.tenant_status = 'ACTIVE'
        AND tb.rental_end_date >= NOW()
        AND e.is_active = 1
      GROUP BY e.category
      ORDER BY event_count DESC
    `);

    res.json({ success: true, data: categories });
  } catch (error) {
    console.error('Get categories error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// GET /api/public/tenant/:domain - Get tenant landing page info
const getTenantByDomain = async (req, res) => {
  try {
    const { domain } = req.params;

    const [rows] = await pool.query(`
      SELECT t.*,
             tb.tenant_status, tb.rental_start_date, tb.rental_end_date
      FROM tenant t
      JOIN tenant_billing tb ON t.tenant_id = tb.tenant_id
      WHERE t.domain_name = ?
    `, [domain]);

    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Tenant tidak ditemukan' });
    }

    // Get events for this tenant
    const [events] = await pool.query(`
      SELECT e.*, 
             MIN(tt.price) as min_price, MAX(tt.price) as max_price,
             SUM(tt.available_quota) as available_tickets
      FROM event e
      LEFT JOIN ticket_tier tt ON e.event_id = tt.event_id
      WHERE e.tenant_id = ? AND e.is_active = 1
      GROUP BY e.event_id
      ORDER BY e.created_at DESC
    `, [rows[0].tenant_id]);

      // Attach active tiers for each event
    for (const evt of events) {
      const [tiers] = await pool.query(`
        SELECT tier_id, event_id, tier_name, price, total_quota, available_quota,
               max_purchase_limit, start_sales_date, end_sales_date
        FROM ticket_tier
        WHERE event_id = ?
        ORDER BY price ASC
      `, [evt.event_id]);
      evt.tiers = (tiers && tiers.length > 0) ? tiers : [];

      if (!evt.min_price && evt.tiers.length > 0) evt.min_price = evt.tiers[0].price;
      if (!evt.max_price && evt.tiers.length > 0) evt.max_price = evt.tiers[evt.tiers.length - 1].price;

      if (evt.social_media && typeof evt.social_media === 'string') {
        try {
          evt.social_media = JSON.parse(evt.social_media);
        } catch (e) {
          // keep as string
        }
      }
    }

    res.json({ success: true, data: { tenant: rows[0], events } });
  } catch (error) {
    console.error('Get tenant error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// POST /api/public/calculate-pricing - Calculate package pricing based on tier + dates
const calculatePackagePricing = async (req, res) => {
  try {
    const { package_id, start_date, end_date, initial_deposit } = req.body;

    if (!start_date || !end_date) {
      return res.status(400).json({ success: false, message: 'Tanggal mulai dan selesai diperlukan' });
    }

    const pkg = PACKAGES[package_id] || PACKAGES.PACKAGE_1;
    const startDate = new Date(start_date);
    const endDate = new Date(end_date);
    const diffDays = Math.ceil((endDate - startDate) / (1000 * 60 * 60 * 24));
    const diffMonths = Math.max(1, Math.ceil(diffDays / 30));

    if (diffDays <= 0) {
      return res.status(400).json({ success: false, message: 'Tanggal tidak valid' });
    }

    let pricing = {};

    if (package_id === 'PACKAGE_1') {
      const deposit = initial_deposit || 100000;
      pricing = {
        package_name: 'Standard (Pay-Per-Ticket)',
        monthly_fee: 0,
        per_ticket_fee: 2000,
        initial_deposit: deposit,
        total_upfront: deposit,
        max_events: 2,
        note: 'Deposit dibayar di awal. Fee Rp 2.000 dipotong per tiket terjual dari saldo deposit.'
      };
    } else if (package_id === 'PACKAGE_2') {
      const totalCost = pkg.monthly_fee * diffMonths;
      pricing = {
        package_name: 'Pro (Flat Monthly)',
        monthly_fee: pkg.monthly_fee,
        per_ticket_fee: 0,
        duration_months: diffMonths,
        total_upfront: totalCost,
        max_events: 6,
        note: `Rp 5.000.000 × ${diffMonths} bulan. Tanpa fee per tiket.`
      };
    } else if (package_id === 'PACKAGE_3') {
      const totalCost = pkg.monthly_fee * diffMonths;
      pricing = {
        package_name: 'Enterprise (Multi-Month)',
        monthly_fee: pkg.monthly_fee,
        per_ticket_fee: 0,
        duration_months: diffMonths,
        total_upfront: totalCost,
        max_events: 10,
        note: `Rp 5.000.000 × ${diffMonths} bulan. Tanpa fee per tiket. Custom support.`
      };
    }

    res.json({
      success: true,
      data: {
        package_id: pkg.id,
        start_date,
        end_date,
        duration_days: diffDays,
        duration_months: diffMonths,
        ...pricing
      }
    });
  } catch (error) {
    console.error('Calculate pricing error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// POST /api/public/tenant/check-availability - Check domain availability
const checkDomainAvailability = async (req, res) => {
  try {
    const { domain_name } = req.body;

    if (!domain_name) {
      return res.status(400).json({ success: false, message: 'Domain name diperlukan' });
    }

    const [existing] = await pool.query(
      'SELECT tenant_id FROM tenant WHERE domain_name = ?',
      [domain_name.toLowerCase()]
    );

    res.json({
      success: true,
      data: {
        domain_name,
        available: existing.length === 0
      }
    });
  } catch (error) {
    console.error('Check domain error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// GET /api/public/events/:eventId - Get event details, active tiers, and tenant info
const getPublicEventById = async (req, res) => {
  try {
    const { eventId } = req.params;

    const [events] = await pool.query(`
      SELECT e.*,
             t.tenant_id, t.name as organizer_name, t.domain_name, t.brand_logo,
             t.package_id, t.refund_h_days, t.refund_percent,
             tb.tenant_status, tb.current_deposit_balance, tb.rental_end_date, tb.auto_block_status,
             tpc.pg_provider, tpc.client_key, tpc.is_active as pg_active
      FROM event e
      JOIN tenant t ON e.tenant_id = t.tenant_id
      JOIN tenant_billing tb ON t.tenant_id = tb.tenant_id
      LEFT JOIN tenant_payment_config tpc ON t.tenant_id = tpc.tenant_id AND tpc.is_active = 1
      WHERE e.event_id = ?
    `, [eventId]);

    if (events.length === 0) {
      return res.status(404).json({ success: false, message: 'Event tidak ditemukan' });
    }

    const event = events[0];

    // GUARD: inactive/deleted events must not be viewable via direct URL
    if (!event.is_active) {
      return res.status(410).json({
        success: false,
        message: 'Event sudah tidak aktif dan tidak dapat diakses.',
        code: 'EVENT_INACTIVE'
      });
    }

    // Fetch active ticket tiers
    const [tiers] = await pool.query(`
      SELECT tier_id, event_id, tier_name, price, total_quota, available_quota,
             max_purchase_limit, start_sales_date, end_sales_date
      FROM ticket_tier
      WHERE event_id = ?
      ORDER BY price ASC
    `, [eventId]);

    // Check tenant operational status & event expiration
    let tenantActive = true;
    let tenantStatusMessage = null;
    const effectiveEnd = event.event_end_date || event.event_date;
    const isEventEnded = effectiveEnd ? new Date(effectiveEnd).getTime() < Date.now() : false;

    if (isEventEnded) {
      tenantActive = false;
      tenantStatusMessage = 'Waktu pelaksanaan acara ini telah selesai. Pembayaran dan penjualan tiket telah ditutup.';
    } else if (event.tenant_status !== 'ACTIVE') {
      tenantActive = false;
      tenantStatusMessage = 'Penyelenggara sedang tidak aktif.';
    } else if (event.rental_end_date && new Date() > new Date(event.rental_end_date)) {
      tenantActive = false;
      tenantStatusMessage = 'Masa sewa platform penyelenggara telah berakhir.';
    } else if (event.package_id === 'PACKAGE_1' && (parseFloat(event.current_deposit_balance) <= 0 || event.auto_block_status)) {
      tenantActive = false;
      tenantStatusMessage = 'Penjualan tiket untuk event ini sedang ditangguhkan (deposit penyelenggara habis).';
    }

    if (event.social_media && typeof event.social_media === 'string') {
      try {
        event.social_media = JSON.parse(event.social_media);
      } catch (e) {}
    }

    res.json({
      success: true,
      data: {
        ...event,
        tiers,
        is_ended: isEventEnded,
        is_checkout_ready: tenantActive,
        checkout_warning: tenantStatusMessage
      }
    });
  } catch (error) {
    console.error('Get public event error:', error);
    res.status(500).json({ success: false, message: 'Server error saat mengambil data event' });
  }
};

// GET /api/public/events/:eventId/tiers - Public tiers for buyer checkout (no auth)
const getPublicEventTiers = async (req, res) => {
  try {
    const { eventId } = req.params;

    // GUARD: tiers of inactive/deleted events must not be exposed
    const [evtRows] = await pool.query(
      'SELECT event_id, is_active FROM event WHERE event_id = ?',
      [eventId]
    );
    if (evtRows.length === 0) {
      return res.status(404).json({ success: false, message: 'Event tidak ditemukan' });
    }
    if (!evtRows[0].is_active) {
      return res.status(410).json({
        success: false,
        message: 'Event sudah tidak aktif dan tidak dapat diakses.',
        code: 'EVENT_INACTIVE'
      });
    }

    const [tiers] = await pool.query(`
      SELECT tier_id, event_id, tier_name, price, total_quota, available_quota,
             max_purchase_limit, start_sales_date, end_sales_date
      FROM ticket_tier
      WHERE event_id = ?
      ORDER BY price ASC
    `, [eventId]);
    res.json({ success: true, data: tiers });
  } catch (error) {
    console.error('Get public event tiers error:', error);
    res.status(500).json({ success: false, message: 'Server error saat mengambil data tiers' });
  }
};

// GET /api/public/ticket/:qrCodeHash - Get public dynamic E-Ticket details
const getPublicTicketByQrHash = async (req, res) => {
  try {
    const { qrCodeHash } = req.params;

    const [rows] = await pool.query(`
      SELECT t.*,
             tt.tier_name, tt.price as unit_price,
             e.event_name, e.category, e.event_date, e.event_end_date, e.venue_name, e.venue_coordinates,
             e.maps_url, e.whatsapp_group_url, e.gojek_url, e.grab_url,
             e.description as event_description, e.event_images,
             tn.name as organizer_name, tn.domain_name, tn.refund_h_days, tn.refund_percent,
             ua.name as buyer_name, ua.email as buyer_email, ua.phone_number as buyer_phone,
             urr.status as refund_status, urr.refund_amount_calculated, urr.request_date as refund_request_date, urr.reason as refund_reason
      FROM ticket t
      JOIN ticket_tier tt ON t.tier_id = tt.tier_id
      JOIN event e ON t.event_id = e.event_id
      JOIN tenant tn ON t.tenant_id = tn.tenant_id
      JOIN user_account ua ON t.user_id = ua.user_id
      LEFT JOIN user_refund_request urr ON t.ticket_id = urr.ticket_id
      WHERE t.qr_code_hash = ? OR t.ticket_id = ?
    `, [qrCodeHash, qrCodeHash]);

    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'E-Ticket tidak ditemukan atau QR Hash tidak valid' });
    }

    const ticket = rows[0];

    // Compute refund eligibility & exact deadline
    const eventDate = new Date(ticket.event_date);
    const now = new Date();
    const hDays = ticket.refund_h_days ?? 3;
    const daysUntilEvent = Math.ceil((eventDate - now) / (1000 * 60 * 60 * 24));
    const isRefundEligible = ticket.ticket_status === 'VALID' && !ticket.refund_status && daysUntilEvent >= hDays;
    const deductionPercent = parseFloat(ticket.refund_percent || 10);
    const calculatedRefundAmount = parseFloat(ticket.unit_price) * ((100 - deductionPercent) / 100);

    res.json({
      success: true,
      data: {
        ...ticket,
        refund_info: {
          is_eligible: isRefundEligible,
          h_days: hDays,
          refund_percent: deductionPercent,
          days_until_event: daysUntilEvent,
          calculated_refund_amount: calculatedRefundAmount,
          deadline_date: new Date(eventDate.getTime() - (hDays * 24 * 60 * 60 * 1000))
        }
      }
    });
  } catch (error) {
    console.error('Get public ticket error:', error);
    res.status(500).json({ success: false, message: 'Server error saat mengambil data tiket' });
  }
};

// GET /api/public/packages - Get all package definitions
const getPackages = async (req, res) => {
  res.json({
    success: true,
    data: Object.values(PACKAGES)
  });
};

module.exports = {
  getActiveEvents,
  getCategories,
  getTenantByDomain,
  calculatePackagePricing,
  checkDomainAvailability,
  getPackages,
  getPublicEventById,
  getPublicEventTiers,
  getPublicTicketByQrHash
};
