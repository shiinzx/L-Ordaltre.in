const pool = require('../config/db');
const { v4: uuidv4 } = require('uuid');
const crypto = require('crypto');
const { sendTicketEmail } = require('../services/emailService');
const {
  isMidtransConfigured,
  createSnapTransaction,
  getTransactionStatus,
  verifyWebhookSignature,
  mapMidtransStatus,
} = require('../services/midtransService');

const generateShortCode = () => {
  const chars = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  let result = '';
  for (let i = 0; i < 6; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
};

/**
 * Order Controller
 * Handles:
 * 1. Order creation (createOrder)
 * 2. Webhook Ticket Processing Engine (processPaymentWebhook) with atomic ACID transaction
 * 3. User Refund Requests (requestRefund)
 */

// Fee per ticket deduction for PACKAGE_1 (Rp 5.000 / ticket)
const PLATFORM_FEE_PER_TICKET = parseInt(process.env.PLATFORM_FEE_PER_TICKET) || 5000;

// POST /api/orders/:tenantId - Create a new order
const createOrder = async (req, res) => {
  try {
    const { tenantId } = req.params;
    const { event_id, user_id, items, buyer_name, buyer_email, buyer_phone, buyer_nik, payment_method } = req.body;

    if (!event_id || !items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ success: false, message: 'Event ID dan item tiket diperlukan' });
    }

    // NIK is a mandatory purchase requirement (16 digit angka KTP).
    // Validated server-side — frontend checks never replace this.
    const nikDigits = String(buyer_nik || '').replace(/[^0-9]/g, '');
    if (!/^[0-9]{16}$/.test(nikDigits)) {
      return res.status(400).json({
        success: false,
        code: 'NIK_REQUIRED',
        message: 'NIK wajib diisi 16 digit angka sesuai KTP untuk membeli tiket',
      });
    }

    // CUSTOMER SOCIAL LOGIN (additive): if the buyer checked out with a
    // customer JWT, req.customerAuth is set by resolveCustomerAuth (optional).
    // Linked as orders.customer_id WITHOUT changing the legacy user_account flow.
    const customerId = req.customerAuth?.customer_id || null;

    const conn = await pool.getConnection();
    await conn.beginTransaction();

    try {
      // GUARD: event must be ACTIVE and NOT yet ended — orders for finished events are rejected
      const [evtRows] = await conn.query(
        'SELECT event_id, event_name, is_active, event_date, event_end_date FROM event WHERE event_id = ? FOR UPDATE',
        [event_id]
      );
      if (evtRows.length === 0) {
        await conn.rollback();
        return res.status(404).json({ success: false, message: 'Event tidak ditemukan' });
      }
      if (!evtRows[0].is_active) {
        await conn.rollback();
        return res.status(410).json({
          success: false,
          message: 'Event sudah tidak aktif. Penjualan tiket untuk event ini telah ditutup.',
          code: 'EVENT_INACTIVE'
        });
      }
      const orderEndCheck = evtRows[0].event_end_date || evtRows[0].event_date;
      if (orderEndCheck && new Date(orderEndCheck).getTime() < Date.now()) {
        await conn.rollback();
        return res.status(410).json({
          success: false,
          message: 'Waktu pelaksanaan acara ini telah selesai. Pembayaran dan penjualan tiket telah ditutup secara otomatis oleh sistem.',
          code: 'EVENT_EXPIRED'
        });
      }

      // If user_id not provided, find or create user_account from buyer info
      // NIK persists on user_account so guest biodata is kept per email.
      let effectiveUserId = user_id;
      if (!effectiveUserId && buyer_email) {
        const [existingUser] = await conn.query('SELECT user_id FROM user_account WHERE email = ?', [buyer_email]);
        if (existingUser.length > 0) {
          effectiveUserId = existingUser[0].user_id;
          await conn.query(
            'UPDATE user_account SET name = COALESCE(?, name), phone_number = COALESCE(?, phone_number), nik = COALESCE(?, nik) WHERE user_id = ?',
            [buyer_name || null, buyer_phone || null, nikDigits || null, effectiveUserId]
          );
        } else {
          effectiveUserId = uuidv4();
          await conn.query(
            'INSERT INTO user_account (user_id, name, email, phone_number, nik) VALUES (?, ?, ?, ?, ?)',
            [effectiveUserId, buyer_name || 'Pembeli Tiket', buyer_email, buyer_phone || null, nikDigits || null]
          );
        }
      }

      // Social-login buyer: persist completed biodata (phone + NIK) on the
      // customer row so repeat checkouts don't ask again. Never touches EO tables.
      if (customerId) {
        await conn.query(
          'UPDATE customer SET phone_number = COALESCE(?, phone_number), nik = COALESCE(?, nik), updated_at = NOW() WHERE customer_id = ?',
          [buyer_phone || null, nikDigits || null, customerId]
        );
      }

      if (!effectiveUserId) {
        await conn.rollback();
        return res.status(400).json({ success: false, message: 'Informasi pembeli (nama & email) diperlukan' });
      }

      const orderId = uuidv4();
      let totalAmount = 0;
      const orderItems = [];

      // Validate each item and calculate totals
      for (const item of items) {
        let [tiers] = await conn.query(
          'SELECT * FROM ticket_tier WHERE tier_id = ? AND event_id = ? FOR UPDATE',
          [item.tier_id, event_id]
        );

        // Auto-create default tier if the frontend sent a fallback/virtual tier ID.
        // Two prefixes are used: 't-def-' (backend fallback) and 't-reg-' (frontend fallback).
        // This handles events that were created before the auto-tier injection was added.
        const isFallbackTier = tiers.length === 0 && (
          String(item.tier_id).startsWith('t-def-') ||
          String(item.tier_id).startsWith('t-reg-') ||
          String(item.tier_id).startsWith('fake-tier-')
        );
        if (isFallbackTier) {
          const defaultTierId = item.tier_id; // reuse the same ID for idempotency
          // Insert default tier (ignore if somehow already exists)
          await conn.query(
            `INSERT IGNORE INTO ticket_tier
               (tier_id, event_id, tier_name, price, total_quota, available_quota, max_purchase_limit)
             VALUES (?, ?, 'Tiket Masuk Reguler', 150000, 500, 500, 10)`,
            [defaultTierId, event_id]
          );
          const [refetch] = await conn.query(
            'SELECT * FROM ticket_tier WHERE tier_id = ? AND event_id = ? FOR UPDATE',
            [defaultTierId, event_id]
          );
          tiers = refetch;
        }

        if (tiers.length === 0) {
          await conn.rollback();
          return res.status(404).json({ success: false, message: `Kategori tiket tidak ditemukan. Muat ulang halaman dan coba lagi.` });
        }

        const tier = tiers[0];

        if (item.quantity > tier.available_quota) {
          await conn.rollback();
          return res.status(400).json({
            success: false,
            message: `Kuota tidak cukup untuk tier "${tier.tier_name}". Tersisa: ${tier.available_quota}`
          });
        }

        if (item.quantity > tier.max_purchase_limit) {
          await conn.rollback();
          return res.status(400).json({
            success: false,
            message: `Maksimal pembelian untuk tier "${tier.tier_name}" adalah ${tier.max_purchase_limit} tiket`
          });
        }

        const subtotal = parseFloat(tier.price) * item.quantity;
        totalAmount += subtotal;

        orderItems.push({
          item_id: uuidv4(),
          order_id: orderId,
          tier_id: item.tier_id,
          quantity: item.quantity,
          unit_price: tier.price,
          subtotal
        });
      }

      // Create order (customer_id links social-login buyers; NULL for legacy guest checkout)
      await conn.query(
        `INSERT INTO orders (order_id, tenant_id, event_id, user_id, customer_id, total_amount, order_status, payment_method)
         VALUES (?, ?, ?, ?, ?, ?, 'PENDING', ?)`,
        [orderId, tenantId, event_id, effectiveUserId, customerId, totalAmount, payment_method || null]
      );

      // Create order items
      for (const oi of orderItems) {
        await conn.query(
          `INSERT INTO order_item (item_id, order_id, tier_id, quantity, unit_price, subtotal)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [oi.item_id, oi.order_id, oi.tier_id, oi.quantity, oi.unit_price, oi.subtotal]
        );
      }

      // Payment Gateway Checkout (Real Midtrans Snap if keys configured in .env, otherwise local simulation)
      let paymentGatewayData;
      const midtransReady = isMidtransConfigured();

      if (midtransReady) {
        const snapItems = orderItems.map((oi) => ({
          id: String(oi.tier_id).substring(0, 48),
          price: Math.round(Number(oi.unit_price) || 0),
          quantity: Number(oi.quantity) || 1,
          name: `${evtRows[0].event_name || 'Event'}`.substring(0, 50),
        }));

        paymentGatewayData = await createSnapTransaction({
          orderId,
          grossAmount: totalAmount,
          customer: {
            name: buyer_name || 'Pembeli Tiket',
            email: buyer_email || undefined,
            phone: buyer_phone || undefined,
          },
          itemDetails: snapItems,
        });

        await conn.query(
          'UPDATE orders SET payment_gateway_ref = ? WHERE order_id = ?',
          [orderId, orderId]
        );
      } else {
        const [pgConfigs] = await conn.query(
          'SELECT pg_provider, client_key, is_active FROM tenant_payment_config WHERE tenant_id = ? AND is_active = 1',
          [tenantId]
        );
        const pgConfig = pgConfigs[0] || { pg_provider: 'MIDTRANS', client_key: '' };
        const pgProvider = pgConfig.pg_provider || 'MIDTRANS';
        const snapToken = `snap_${uuidv4().replace(/-/g, '').substring(0, 20)}`;
        const pgRef = `PG-${Date.now()}`;
        const checkoutUrl = `https://app.sandbox.midtrans.com/snap/v2/vtweb/${snapToken}`;
        const qrisUrl = `https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=${encodeURIComponent(pgRef + '|' + orderId + '|' + totalAmount)}`;
        const vaNumber = `88019${String(Date.now()).slice(-8)}`;

        await conn.query(
          'UPDATE orders SET payment_gateway_ref = ? WHERE order_id = ?',
          [pgRef, orderId]
        );

        paymentGatewayData = {
          provider: pgProvider,
          mode: 'SIMULATION',
          is_production: false,
          client_key: pgConfig.client_key || '',
          snap_token: snapToken,
          checkout_url: checkoutUrl,
          qris_url: qrisUrl,
          va_number: vaNumber,
          payment_gateway_ref: pgRef,
        };
      }

      await conn.commit();

      res.status(201).json({
        success: true,
        message: 'Order berhasil dibuat',
        data: {
          order_id: orderId,
          total_amount: totalAmount,
          status: 'PENDING',
          user_id: effectiveUserId,
          customer_id: customerId,
          items: orderItems,
          payment_gateway: paymentGatewayData,
        }
      });
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  } catch (error) {
    console.error('Create order error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

/**
 * Atomic PAID Order Fulfillment Engine (reusable by Midtrans Webhook & Status Sync)
 */
const fulfillPaidOrder = async (order_id, payment_gateway_ref) => {
  const conn = await pool.getConnection();
  await conn.beginTransaction();

  try {
    const [orders] = await conn.query(
      'SELECT * FROM orders WHERE order_id = ? AND order_status = "PENDING" FOR UPDATE',
      [order_id]
    );

    if (orders.length === 0) {
      await conn.rollback();
      return { alreadyProcessed: true };
    }

    const order = orders[0];
    const [users] = await conn.query('SELECT name, email FROM user_account WHERE user_id = ?', [order.user_id]);
    const buyerName = users[0]?.name || 'Pembeli';
    const buyerEmail = users[0]?.email || null;

    const [events] = await conn.query('SELECT event_name, event_date, event_end_date, venue_name FROM event WHERE event_id = ?', [order.event_id]);
    const eventName = events[0]?.event_name || 'Event Ticket';
    const eventDate = events[0]?.event_date || null;
    const venueName = events[0]?.venue_name || null;

    const fulfillEndCheck = events[0]?.event_end_date || events[0]?.event_date;
    if (fulfillEndCheck && new Date(fulfillEndCheck).getTime() < Date.now()) {
      await conn.query(
        'UPDATE orders SET order_status = "EXPIRED", payment_gateway_ref = ?, updated_at = NOW() WHERE order_id = ?',
        [payment_gateway_ref || null, order_id]
      );
      await conn.commit();
      return { eventExpired: true };
    }

    const [tenantInfo] = await conn.query('SELECT package_id FROM tenant WHERE tenant_id = ?', [order.tenant_id]);
    const packageId = tenantInfo[0]?.package_id || 'PACKAGE_1';

    const [orderItems] = await conn.query(
      'SELECT oi.*, tt.tier_name FROM order_item oi JOIN ticket_tier tt ON oi.tier_id = tt.tier_id WHERE oi.order_id = ?',
      [order_id]
    );

    await conn.query(
      'UPDATE orders SET order_status = "PAID", payment_gateway_ref = ?, updated_at = NOW() WHERE order_id = ?',
      [payment_gateway_ref || `PG-${Date.now()}`, order_id]
    );

    let totalTicketsIssued = 0;
    const issuedTickets = [];

    for (const item of orderItems) {
      await conn.query(
        'UPDATE ticket_tier SET available_quota = available_quota - ? WHERE tier_id = ? AND available_quota >= ?',
        [item.quantity, item.tier_id, item.quantity]
      );

      for (let i = 0; i < item.quantity; i++) {
        const ticketId = uuidv4();
        const qrHash = generateShortCode();

        await conn.query(
          `INSERT INTO ticket (ticket_id, order_id, tier_id, event_id, tenant_id, user_id, wa_link_group, ticket_status, qr_code_hash)
           VALUES (?, ?, ?, ?, ?, ?, 'https://chat.whatsapp.com/community-sample', 'VALID', ?)`,
          [ticketId, order_id, item.tier_id, order.event_id, order.tenant_id, order.user_id, qrHash]
        );

        issuedTickets.push({ ticket_id: ticketId, qr_code_hash: qrHash, tier_name: item.tier_name });
        totalTicketsIssued++;

        if (buyerEmail) {
          sendTicketEmail({
            toEmail: buyerEmail,
            buyerName,
            eventName,
            tierName: item.tier_name,
            shortCode: qrHash,
            eventDate,
            venueName,
          }).catch((e) => console.error('Email send failed:', e));
        }

        if (packageId === 'PACKAGE_1') {
          await conn.query(
            'UPDATE tenant_billing SET current_deposit_balance = current_deposit_balance - ? WHERE tenant_id = ?',
            [PLATFORM_FEE_PER_TICKET, order.tenant_id]
          );
          await conn.query(
            `INSERT INTO deposit_log (log_id, tenant_id, ticket_id, transaction_type, amount)
             VALUES (?, ?, ?, 'PLATFORM_FEE_DEDUCTION', ?)`,
            [uuidv4(), order.tenant_id, ticketId, PLATFORM_FEE_PER_TICKET]
          );
        }
      }
    }

    if (packageId === 'PACKAGE_1') {
      const [billing] = await conn.query(
        'SELECT current_deposit_balance FROM tenant_billing WHERE tenant_id = ?',
        [order.tenant_id]
      );
      if (billing[0] && parseFloat(billing[0].current_deposit_balance) <= 0) {
        await conn.query(
          `UPDATE tenant_billing SET auto_block_status = 1, tenant_status = 'BLOCKED_DEPOSIT' WHERE tenant_id = ?`,
          [order.tenant_id]
        );
      }
    }

    await conn.commit();

    return {
      success: true,
      order_id,
      tickets_issued: totalTicketsIssued,
      package_id: packageId,
      deposit_deducted: packageId === 'PACKAGE_1' ? totalTicketsIssued * PLATFORM_FEE_PER_TICKET : 0,
      redirect_url: issuedTickets.length > 0 ? `/e-ticket/${issuedTickets[0].qr_code_hash}` : null,
      ticket: issuedTickets[0] || null,
      tickets: issuedTickets,
    };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
};

/**
 * POST /api/orders/webhook/payment & /api/orders/webhook/midtrans
 * Supports BOTH Official Midtrans Notification Webhooks (SHA-512 verified)
 * AND internal/simulation payment webhook payloads.
 */
const processPaymentWebhook = async (req, res) => {
  try {
    const body = req.body || {};
    const order_id = body.order_id;

    if (!order_id) {
      return res.status(400).json({ success: false, message: 'Order ID diperlukan' });
    }

    // Detect Official Midtrans Webhook Payload
    let normalizedStatus = body.status;
    let gatewayRef = body.payment_gateway_ref || body.transaction_id || null;

    if (body.transaction_status) {
      if (isMidtransConfigured()) {
        const validSig = verifyWebhookSignature({
          order_id: body.order_id,
          status_code: body.status_code,
          gross_amount: body.gross_amount,
          signature_key: body.signature_key,
        });
        if (!validSig) {
          console.warn('[Midtrans Webhook] Invalid signature_key for order:', order_id);
          return res.status(403).json({ success: false, message: 'Invalid Midtrans signature' });
        }
      }
      normalizedStatus = mapMidtransStatus(body.transaction_status, body.fraud_status);
    }

    if (normalizedStatus && normalizedStatus !== 'PAID') {
      await pool.query(
        'UPDATE orders SET order_status = ?, payment_gateway_ref = COALESCE(?, payment_gateway_ref), updated_at = NOW() WHERE order_id = ? AND order_status = "PENDING"',
        [normalizedStatus, gatewayRef, order_id]
      );
      return res.json({ success: true, message: `Order status updated to ${normalizedStatus}` });
    }

    const result = await fulfillPaidOrder(order_id, gatewayRef);
    if (result.alreadyProcessed) {
      return res.json({ success: true, message: 'Order sudah diproses sebelumnya' });
    }
    if (result.eventExpired) {
      return res.status(410).json({
        success: false,
        code: 'EVENT_EXPIRED',
        message: 'Waktu pelaksanaan acara telah selesai. Pembayaran ditolak dan order kedaluwarsa secara otomatis.',
      });
    }

    return res.json({
      success: true,
      message: `${result.tickets_issued} tiket berhasil diterbitkan!`,
      data: result,
    });
  } catch (error) {
    console.error('Webhook processing error:', error);
    res.status(500).json({ success: false, message: 'Server error: ' + error.message });
  }
};

// POST /api/orders/refund - Submit User Refund Request
const requestRefund = async (req, res) => {
  try {
    const { ticket_id, reason } = req.body;

    if (!ticket_id) {
      return res.status(400).json({ success: false, message: 'Ticket ID diperlukan' });
    }

    // 1. Fetch ticket and event details
    const [ticketRows] = await pool.query(`
      SELECT t.*, tt.price as unit_price, e.event_date, e.event_name,
             tn.refund_h_days, tn.refund_percent
      FROM ticket t
      JOIN ticket_tier tt ON t.tier_id = tt.tier_id
      JOIN event e ON t.event_id = e.event_id
      JOIN tenant tn ON t.tenant_id = tn.tenant_id
      WHERE t.ticket_id = ?
    `, [ticket_id]);

    if (ticketRows.length === 0) {
      return res.status(404).json({ success: false, message: 'Tiket tidak ditemukan' });
    }

    const ticket = ticketRows[0];

    if (ticket.ticket_status !== 'VALID') {
      return res.status(400).json({
        success: false,
        message: `Tiket tidak dapat direfund (status saat ini: ${ticket.ticket_status})`
      });
    }

    // Check if already requested refund
    const [existingReq] = await pool.query('SELECT * FROM user_refund_request WHERE ticket_id = ?', [ticket_id]);
    if (existingReq.length > 0) {
      return res.status(409).json({
        success: false,
        message: 'Permohonan refund untuk tiket ini sudah diajukan',
        status: existingReq[0].status
      });
    }

    // Check refund H-days condition
    const eventDate = new Date(ticket.event_date);
    const now = new Date();
    const hDays = ticket.refund_h_days || 3;
    const daysUntilEvent = Math.ceil((eventDate - now) / (1000 * 60 * 60 * 24));

    if (daysUntilEvent < hDays) {
      return res.status(400).json({
        success: false,
        message: `Batas waktu pengajuan refund maksimal H-${hDays} sebelum event. Sisa waktu: ${daysUntilEvent} hari.`
      });
    }

    // Calculate refund amount after deduction percent
    const originalPrice = parseFloat(ticket.unit_price);
    const deductionPercent = parseFloat(ticket.refund_percent || 10);
    const refundAmount = originalPrice - (originalPrice * (deductionPercent / 100));

    const refundId = uuidv4();

    await pool.query(
      `INSERT INTO user_refund_request (refund_id, ticket_id, reason, status, refund_amount_calculated)
       VALUES (?, ?, ?, 'PENDING', ?)`,
      [refundId, ticket_id, reason || 'Permohonan refund pembeli', refundAmount]
    );

    res.status(201).json({
      success: true,
      message: 'Permintaan refund berhasil diajukan dan sedang diproses.',
      data: {
        refund_id: refundId,
        ticket_id,
        original_price: originalPrice,
        deduction_percent: deductionPercent,
        refund_amount_calculated: refundAmount,
        status: 'PENDING'
      }
    });
  } catch (error) {
    console.error('Request refund error:', error);
    res.status(500).json({ success: false, message: 'Server error saat pengajuan refund' });
  }
};

// Resend ticket email
const resendTicketEmail = async (req, res) => {
  try {
    const { ticket_id } = req.body;
    if (!ticket_id) {
      return res.status(400).json({ success: false, message: 'ticket_id diperlukan' });
    }
    const [ticketRows] = await pool.query(
      `SELECT t.*, tt.tier_name, e.event_name, e.event_date, e.venue_name, ua.name as buyer_name, ua.email as buyer_email 
       FROM ticket t 
       JOIN ticket_tier tt ON t.tier_id = tt.tier_id 
       JOIN event e ON t.event_id = e.event_id 
       JOIN user_account ua ON t.user_id = ua.user_id 
       WHERE t.ticket_id = ? OR t.qr_code_hash = ?`,
      [ticket_id, ticket_id]
    );
    if (ticketRows.length === 0) {
      return res.status(404).json({ success: false, message: 'Tiket tidak ditemukan' });
    }
    const ticket = ticketRows[0];
    const emailSent = await sendTicketEmail({
      toEmail: ticket.buyer_email,
      buyerName: ticket.buyer_name,
      eventName: ticket.event_name,
      tierName: ticket.tier_name,
      shortCode: ticket.qr_code_hash,
      eventDate: ticket.event_date,
      venueName: ticket.venue_name
    });
    if (emailSent) {
      return res.json({ success: true, message: 'Email terkirim' });
    } else {
      return res.status(500).json({ success: false, message: 'Gagal mengirim email' });
    }
  } catch (error) {
    console.error('Resend email error:', error);
    res.status(500).json({ success: false, message: 'Server error', _debug: error.message });
  }
};

// GET /api/orders/ticket/:ticketId - Get ticket with QR hash and details
const getTicketDetails = async (req, res) => {
  try {
    const { ticketId } = req.params;

    const [rows] = await pool.query(`
      SELECT t.*, tt.tier_name, tt.price, e.event_name, e.event_date, e.venue_name, e.venue_coordinates, e.event_images, e.description as event_description,
             tn.name as organizer_name, tn.domain_name, tn.refund_h_days, tn.refund_percent,
             ua.name as buyer_name, ua.email as buyer_email, ua.phone_number as buyer_phone,
             urr.status as refund_status, urr.refund_amount_calculated, urr.reason as refund_reason
      FROM ticket t
      JOIN ticket_tier tt ON t.tier_id = tt.tier_id
      JOIN event e ON t.event_id = e.event_id
      JOIN tenant tn ON t.tenant_id = tn.tenant_id
      JOIN user_account ua ON t.user_id = ua.user_id
      LEFT JOIN user_refund_request urr ON t.ticket_id = urr.ticket_id
      WHERE t.ticket_id = ? OR t.qr_code_hash = ?
    `, [ticketId, ticketId]);

    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Tiket tidak ditemukan' });
    }

    res.json({ success: true, data: rows[0] });
  } catch (error) {
    console.error('Get ticket error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// GET /api/orders/status/:orderId - Public order status for buyer polling (no auth).
// Returns order status + issued ticket QR hashes once PAID.
const getPublicOrderStatus = async (req, res) => {
  try {
    res.set('Cache-Control', 'no-store');
    const { orderId } = req.params;
    const confirmSandbox = req.query.confirm_sandbox === '1';

    const [orders] = await pool.query(
      'SELECT order_id, tenant_id, event_id, total_amount, order_status, payment_method, payment_gateway_ref FROM orders WHERE order_id = ?',
      [orderId]
    );

    if (orders.length === 0) {
      return res.status(404).json({ success: false, message: 'Order tidak ditemukan' });
    }

    let order = orders[0];

    // Live Midtrans Status Sync (works automatically even on localhost without public webhook URL)
    if (order.order_status === 'PENDING' && isMidtransConfigured()) {
      try {
        const mtStatus = await getTransactionStatus(orderId);
        const isSandbox = String(process.env.MIDTRANS_IS_PRODUCTION || 'false').toLowerCase() !== 'true';
        if (mtStatus?.accessDenied && isSandbox && confirmSandbox) {
          // Sandbox key lacks Core Status API read permission (403) and localhost cannot receive webhooks:
          // fulfill once buyer explicitly confirms completion in Midtrans Sandbox / Simulator.
          const ref = `MT-SB-${Date.now()}`;
          await fulfillPaidOrder(orderId, ref);
          order = { ...order, order_status: 'PAID', payment_gateway_ref: ref };
        } else if (mtStatus?.transaction_status) {
          const mapped = mapMidtransStatus(mtStatus.transaction_status, mtStatus.fraud_status);
          if (mapped === 'PAID') {
            await fulfillPaidOrder(orderId, mtStatus.transaction_id || orderId);
            order = { ...order, order_status: 'PAID', payment_gateway_ref: mtStatus.transaction_id || orderId };
          } else if (mapped === 'EXPIRED') {
            await pool.query(
              'UPDATE orders SET order_status = "EXPIRED", updated_at = NOW() WHERE order_id = ? AND order_status = "PENDING"',
              [orderId]
            );
            order = { ...order, order_status: 'EXPIRED' };
          }
        }
      } catch (mtErr) {
        console.warn('[Midtrans status sync skipped]:', mtErr.message);
      }
    }

    let tickets = [];
    if (order.order_status === 'PAID') {
      const [rows] = await pool.query(
        'SELECT ticket_id, qr_code_hash, tier_id FROM ticket WHERE order_id = ?',
        [orderId]
      );
      tickets = rows;
    }

    res.json({ success: true, data: { ...order, tickets } });
  } catch (error) {
    console.error('Get public order status error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// GET /api/orders/:tenantId - Get orders for a tenant
const getOrders = async (req, res) => {
  try {
    const { tenantId } = req.params;
    const { status, limit = 50 } = req.query;

    let query = `
      SELECT o.*, ua.name as buyer_name, ua.email as buyer_email, e.event_name,
             (SELECT COUNT(*) FROM ticket t WHERE t.order_id = o.order_id) as ticket_count
      FROM orders o
      LEFT JOIN user_account ua ON o.user_id = ua.user_id
      LEFT JOIN event e ON o.event_id = e.event_id
      WHERE o.tenant_id = ?
    `;
    const params = [tenantId];

    if (status) {
      query += ' AND o.order_status = ?';
      params.push(status);
    }

    query += ' ORDER BY o.created_at DESC LIMIT ?';
    params.push(parseInt(limit));

    const [orders] = await pool.query(query, params);

    res.json({ success: true, data: orders });
  } catch (error) {
    console.error('Get orders error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// GET /api/orders/user/:userId - Get orders for a buyer
const getUserOrders = async (req, res) => {
  try {
    const { userId } = req.params;

    const [orders] = await pool.query(`
      SELECT o.*, e.event_name, e.event_date, e.venue_name, t.domain_name,
             (SELECT COUNT(*) FROM ticket tk WHERE tk.order_id = o.order_id) as ticket_count
      FROM orders o
      LEFT JOIN event e ON o.event_id = e.event_id
      LEFT JOIN tenant t ON o.tenant_id = t.tenant_id
      WHERE o.user_id = ?
      ORDER BY o.created_at DESC
    `, [userId]);

    res.json({ success: true, data: orders });
  } catch (error) {
    console.error('Get user orders error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// GET /api/orders/customers/:tenantId - Get all customers and their ticket status for an EO tenant
const getTenantCustomers = async (req, res) => {
  try {
    const { tenantId } = req.params;
    const { status, search } = req.query;

    let query = `
      SELECT t.ticket_id, t.qr_code_hash, t.ticket_status, t.created_at, NULL as scanned_at,
             e.event_name, e.venue_name, e.event_date,
             tt.tier_name, tt.price as unit_price,
             ua.user_id, ua.name as customer_name, ua.email as customer_email, ua.phone_number as customer_phone,
             o.order_id, o.payment_method, o.total_amount
      FROM ticket t
      JOIN event e ON t.event_id = e.event_id
      JOIN ticket_tier tt ON t.tier_id = tt.tier_id
      JOIN user_account ua ON t.user_id = ua.user_id
      LEFT JOIN orders o ON t.order_id = o.order_id
      WHERE t.tenant_id = ?
    `;
    const params = [tenantId];

    if (status && status !== 'ALL') {
      query += ' AND t.ticket_status = ?';
      params.push(status);
    }

    if (search) {
      query += ' AND (ua.name LIKE ? OR ua.email LIKE ? OR ua.phone_number LIKE ? OR t.qr_code_hash LIKE ?)';
      const s = `%${search}%`;
      params.push(s, s, s, s);
    }

    query += ' ORDER BY t.created_at DESC LIMIT 100';

    const [customers] = await pool.query(query, params);

    res.json({ success: true, data: customers });
  } catch (error) {
    console.error('Get tenant customers error:', error);
    res.status(500).json({ success: false, message: 'Server error saat mengambil data pelanggan' });
  }
};

module.exports = {
  createOrder,
  processPaymentWebhook,
  requestRefund,
  resendTicketEmail,
  getTicketDetails,
  getPublicOrderStatus,
  getOrders,
  getUserOrders,
  getTenantCustomers
};
