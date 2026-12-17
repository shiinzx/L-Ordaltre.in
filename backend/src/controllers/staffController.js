const pool = require('../config/db');
const { v4: uuidv4 } = require('uuid');
const crypto = require('crypto');

/**
 * Staff Controller
 * Manage staff accounts and check-in operations
 * Enhanced for L'OrdalTre.in Staff Mobile App
 */

// GET /api/staff/:tenantId - Get all staff for a tenant
const getStaffList = async (req, res) => {
  try {
    const { tenantId } = req.params;

    const [staff] = await pool.query(
      `SELECT staff_id, tenant_id, name, role, app_access_key, email, assigned_event_id, gate_name
       FROM staff_account WHERE tenant_id = ?`,
      [tenantId]
    );

    res.json({ success: true, data: staff });
  } catch (error) {
    console.error('Get staff error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// POST /api/staff/:tenantId - Create new staff account
const createStaff = async (req, res) => {
  try {
    const { tenantId } = req.params;
    const { name, role, email, assigned_event_id, gate_name } = req.body;

    if (!name) {
      return res.status(400).json({ success: false, message: 'Nama staff wajib diisi' });
    }

    const staffId = uuidv4();
    const appAccessKey = crypto.randomBytes(16).toString('hex').toUpperCase();

    await pool.query(
      `INSERT INTO staff_account (staff_id, tenant_id, name, role, app_access_key, email, assigned_event_id, gate_name)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [staffId, tenantId, name, role || 'SCANNER', appAccessKey, email || null, assigned_event_id || null, gate_name || null]
    );

    res.status(201).json({
      success: true,
      message: 'Staff berhasil ditambahkan',
      data: {
        staff_id: staffId,
        name,
        role: role || 'SCANNER',
        app_access_key: appAccessKey,
        email: email || null,
        assigned_event_id: assigned_event_id || null,
        gate_name: gate_name || null
      }
    });
  } catch (error) {
    console.error('Create staff error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// DELETE /api/staff/:tenantId/:staffId - Delete staff
const deleteStaff = async (req, res) => {
  try {
    const { tenantId, staffId } = req.params;

    await pool.query('DELETE FROM staff_account WHERE staff_id = ? AND tenant_id = ?', [staffId, tenantId]);

    res.json({ success: true, message: 'Staff berhasil dihapus' });
  } catch (error) {
    console.error('Delete staff error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// POST /api/staff/checkin - Check-in ticket (QR scan) — Enhanced with validation
const checkinTicket = async (req, res) => {
  try {
    const { qr_code_hash, staff_id, mode } = req.body;

    if (!qr_code_hash || !staff_id) {
      return res.status(400).json({
        success: false,
        status_code: 'INVALID_REQUEST',
        message: 'QR code dan staff ID diperlukan'
      });
    }

    // Fetch staff info for tenant/event scope validation
    const [staffRows] = await pool.query(
      `SELECT s.*, t.name as tenant_name FROM staff_account s
       JOIN tenant t ON s.tenant_id = t.tenant_id
       WHERE s.staff_id = ?`,
      [staff_id]
    );

    if (staffRows.length === 0) {
      return res.status(401).json({
        success: false,
        status_code: 'STAFF_NOT_FOUND',
        message: 'Staff tidak ditemukan'
      });
    }

    const staff = staffRows[0];

    // Find ticket by QR hash or ticket ID (case-insensitive and trimmed)
    const cleanHash = String(qr_code_hash).trim().toUpperCase();
    const [tickets] = await pool.query(
      `SELECT t.*, e.event_name, e.event_date, e.venue_name, tt.tier_name, ua.name as buyer_name, ua.email as buyer_email
       FROM ticket t
       JOIN event e ON t.event_id = e.event_id
       JOIN ticket_tier tt ON t.tier_id = tt.tier_id
       JOIN user_account ua ON t.user_id = ua.user_id
       WHERE UPPER(t.qr_code_hash) = ? OR UPPER(t.ticket_id) = ?`,
      [cleanHash, cleanHash]
    );

    if (tickets.length === 0) {
      return res.status(404).json({
        success: false,
        status_code: 'TICKET_NOT_FOUND',
        message: 'Tiket tidak valid'
      });
    }

    const ticket = tickets[0];

    // Validate tenant scope — staff can only check-in tickets from their own tenant
    if (ticket.tenant_id !== staff.tenant_id) {
      return res.status(403).json({
        success: false,
        status_code: 'WRONG_EVENT',
        message: 'Tiket bukan milik event Anda',
        data: {
          ticket_event: ticket.event_name,
          qr_code_hash: ticket.qr_code_hash
        }
      });
    }

    // Validate event assignment — if staff is assigned to specific event
    if (staff.assigned_event_id && ticket.event_id !== staff.assigned_event_id) {
      return res.status(403).json({
        success: false,
        status_code: 'WRONG_EVENT',
        message: 'Tiket untuk event berbeda dari penugasan Anda',
        data: {
          ticket_event: ticket.event_name,
          qr_code_hash: ticket.qr_code_hash,
          buyer_name: ticket.buyer_name,
          tier_name: ticket.tier_name
        }
      });
    }

    // Check ticket status
    if (ticket.ticket_status === 'USED') {
      // Fetch existing checkin info for display
      const [existingCheckin] = await pool.query(
        `SELECT cl.timestamp, sa.name as checked_by, sa.gate_name
         FROM checkin_log cl
         JOIN staff_account sa ON cl.staff_id = sa.staff_id
         WHERE cl.ticket_id = ?
         ORDER BY cl.timestamp DESC LIMIT 1`,
        [ticket.ticket_id]
      );

      return res.status(400).json({
        success: false,
        status_code: 'ALREADY_USED',
        message: 'Tiket sudah digunakan',
        data: {
          ticket_id: ticket.ticket_id,
          qr_code_hash: ticket.qr_code_hash,
          buyer_name: ticket.buyer_name,
          event_name: ticket.event_name,
          tier_name: ticket.tier_name,
          checked_in_at: existingCheckin[0]?.timestamp || null,
          checked_in_by: existingCheckin[0]?.checked_by || null,
          checked_in_gate: existingCheckin[0]?.gate_name || null
        }
      });
    }

    if (ticket.ticket_status === 'REFUNDED') {
      return res.status(400).json({
        success: false,
        status_code: 'TICKET_CANCELLED',
        message: 'Tiket sudah di-refund',
        data: {
          ticket_id: ticket.ticket_id,
          qr_code_hash: ticket.qr_code_hash,
          buyer_name: ticket.buyer_name,
          event_name: ticket.event_name,
          tier_name: ticket.tier_name
        }
      });
    }

    if (ticket.ticket_status === 'CANCELLED') {
      return res.status(400).json({
        success: false,
        status_code: 'TICKET_CANCELLED',
        message: 'Tiket dibatalkan',
        data: {
          ticket_id: ticket.ticket_id,
          qr_code_hash: ticket.qr_code_hash,
          buyer_name: ticket.buyer_name,
          event_name: ticket.event_name,
          tier_name: ticket.tier_name
        }
      });
    }

    // Atomic check-in transaction
    const conn = await pool.getConnection();
    await conn.beginTransaction();

    try {
      // Update ticket status atomically with row lock
      const [updateResult] = await conn.query(
        "UPDATE ticket SET ticket_status = 'USED' WHERE ticket_id = ? AND ticket_status = 'VALID'",
        [ticket.ticket_id]
      );

      // If no rows affected, another staff already checked-in (race condition protection)
      if (updateResult.affectedRows === 0) {
        await conn.rollback();
        return res.status(400).json({
          success: false,
          status_code: 'ALREADY_USED',
          message: 'Tiket sudah digunakan (concurrent check-in)',
          data: {
            ticket_id: ticket.ticket_id,
            qr_code_hash: ticket.qr_code_hash,
            buyer_name: ticket.buyer_name,
            event_name: ticket.event_name,
            tier_name: ticket.tier_name
          }
        });
      }

      // Create check-in log
      const checkinId = uuidv4();
      const isOnline = mode !== 'OFFLINE';
      const checkinTime = new Date();

      await conn.query(
        `INSERT INTO checkin_log (checkin_id, ticket_id, staff_id, timestamp, online_offline, sync_status)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [checkinId, ticket.ticket_id, staff_id, checkinTime, isOnline ? 'ONLINE' : 'OFFLINE', isOnline ? 'SYNCED' : 'LOCAL_ONLY']
      );

      await conn.commit();

      res.json({
        success: true,
        status_code: 'VALID',
        message: 'Check-in berhasil!',
        data: {
          checkin_id: checkinId,
          ticket_id: ticket.ticket_id,
          qr_code_hash: ticket.qr_code_hash,
          buyer_name: ticket.buyer_name,
          buyer_email: ticket.buyer_email,
          event_name: ticket.event_name,
          event_date: ticket.event_date,
          venue_name: ticket.venue_name,
          tier_name: ticket.tier_name,
          status: 'USED',
          checked_in_at: checkinTime.toISOString(),
          checked_in_by: staff.name,
          gate: staff.gate_name || null
        }
      });
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  } catch (error) {
    console.error('Check-in error:', error);
    res.status(500).json({ success: false, status_code: 'SERVER_ERROR', message: 'Server error' });
  }
};

// POST /api/staff/sync - Sync offline check-ins (delta sync)
const syncOfflineCheckins = async (req, res) => {
  try {
    const { checkins } = req.body; // Array of offline checkin records

    if (!checkins || !Array.isArray(checkins)) {
      return res.status(400).json({ success: false, message: 'Data checkin tidak valid' });
    }

    const conn = await pool.getConnection();
    await conn.beginTransaction();

    try {
      let synced = 0;

      for (const checkin of checkins) {
        // Update ticket status
        await conn.query("UPDATE ticket SET ticket_status = 'USED' WHERE ticket_id = ? AND ticket_status = 'VALID'", [checkin.ticket_id]);

        // Insert or update checkin log
        const [existing] = await conn.query('SELECT checkin_id FROM checkin_log WHERE ticket_id = ?', [checkin.ticket_id]);

        if (existing.length > 0) {
          await conn.query("UPDATE checkin_log SET sync_status = 'SYNCED' WHERE ticket_id = ?", [checkin.ticket_id]);
        } else {
          await conn.query(
            `INSERT INTO checkin_log (checkin_id, ticket_id, staff_id, timestamp, online_offline, sync_status)
             VALUES (?, ?, ?, ?, 'OFFLINE', 'SYNCED')`,
            [uuidv4(), checkin.ticket_id, checkin.staff_id, checkin.timestamp || new Date()]
          );
        }
        synced++;
      }

      await conn.commit();

      res.json({ success: true, message: `${synced} checkin berhasil disinkronkan`, synced_count: synced });
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  } catch (error) {
    console.error('Sync error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// GET /api/staff/profile - Get staff profile with assigned event info
const getStaffProfile = async (req, res) => {
  try {
    const staffId = req.user.id;

    const [rows] = await pool.query(
      `SELECT s.staff_id, s.tenant_id, s.name, s.role, s.email, s.assigned_event_id, s.gate_name, s.created_at,
              t.name as tenant_name, t.domain_name,
              e.event_name as assigned_event_name, e.event_date as assigned_event_date, e.venue_name as assigned_venue
       FROM staff_account s
       JOIN tenant t ON s.tenant_id = t.tenant_id
       LEFT JOIN event e ON s.assigned_event_id = e.event_id
       WHERE s.staff_id = ?`,
      [staffId]
    );

    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Staff tidak ditemukan' });
    }

    res.json({ success: true, data: rows[0] });
  } catch (error) {
    console.error('Get staff profile error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// GET /api/staff/checkins - Get scan history for logged-in staff
const getStaffCheckins = async (req, res) => {
  try {
    const staffId = req.user.id;
    const { limit = 50, offset = 0 } = req.query;

    const [checkins] = await pool.query(
      `SELECT cl.checkin_id, cl.ticket_id, cl.timestamp, cl.online_offline, cl.sync_status,
              t.qr_code_hash, t.ticket_status,
              ua.name as buyer_name,
              e.event_name,
              tt.tier_name,
              sa.gate_name
       FROM checkin_log cl
       JOIN ticket t ON cl.ticket_id = t.ticket_id
       JOIN user_account ua ON t.user_id = ua.user_id
       JOIN event e ON t.event_id = e.event_id
       JOIN ticket_tier tt ON t.tier_id = tt.tier_id
       JOIN staff_account sa ON cl.staff_id = sa.staff_id
       WHERE cl.staff_id = ?
       ORDER BY cl.timestamp DESC
       LIMIT ? OFFSET ?`,
      [staffId, parseInt(limit), parseInt(offset)]
    );

    // Total count for pagination
    const [countResult] = await pool.query(
      'SELECT COUNT(*) as total FROM checkin_log WHERE staff_id = ?',
      [staffId]
    );

    res.json({
      success: true,
      data: checkins,
      total: countResult[0].total,
      limit: parseInt(limit),
      offset: parseInt(offset)
    });
  } catch (error) {
    console.error('Get staff checkins error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// GET /api/staff/stats - Get check-in statistics for staff's scope
const getStaffStats = async (req, res) => {
  try {
    const staffId = req.user.id;
    const tenantId = req.user.tenantId;

    // Get staff info for event scope
    const [staffRows] = await pool.query(
      'SELECT assigned_event_id, gate_name FROM staff_account WHERE staff_id = ?',
      [staffId]
    );

    if (staffRows.length === 0) {
      return res.status(404).json({ success: false, message: 'Staff tidak ditemukan' });
    }

    const staff = staffRows[0];
    const eventFilter = staff.assigned_event_id
      ? 'AND t.event_id = ?'
      : '';
    const params = staff.assigned_event_id
      ? [tenantId, staff.assigned_event_id]
      : [tenantId];

    // Total tickets for the scope
    const [totalResult] = await pool.query(
      `SELECT COUNT(*) as total FROM ticket t WHERE t.tenant_id = ? ${eventFilter}`,
      params
    );

    // Checked-in (USED)
    const [usedResult] = await pool.query(
      `SELECT COUNT(*) as total FROM ticket t WHERE t.tenant_id = ? AND t.ticket_status = 'USED' ${eventFilter}`,
      params
    );

    // Remaining (VALID)
    const [validResult] = await pool.query(
      `SELECT COUNT(*) as total FROM ticket t WHERE t.tenant_id = ? AND t.ticket_status = 'VALID' ${eventFilter}`,
      params
    );

    // Rejected (REFUNDED + CANCELLED)
    const [rejectedResult] = await pool.query(
      `SELECT COUNT(*) as total FROM ticket t WHERE t.tenant_id = ? AND t.ticket_status IN ('REFUNDED', 'CANCELLED') ${eventFilter}`,
      params
    );

    // Staff's own check-in count
    const [myCheckins] = await pool.query(
      'SELECT COUNT(*) as total FROM checkin_log WHERE staff_id = ?',
      [staffId]
    );

    res.json({
      success: true,
      data: {
        total_tickets: totalResult[0].total,
        checked_in: usedResult[0].total,
        remaining: validResult[0].total,
        rejected: rejectedResult[0].total,
        my_checkins: myCheckins[0].total,
        gate: staff.gate_name || null,
        assigned_event_id: staff.assigned_event_id || null
      }
    });
  } catch (error) {
    console.error('Get staff stats error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// GET /api/staff/events - Get events accessible to staff
const getStaffEvents = async (req, res) => {
  try {
    const tenantId = req.user.tenantId;
    const staffId = req.user.id;

    // Check if staff has specific event assignment
    const [staffRows] = await pool.query(
      'SELECT assigned_event_id FROM staff_account WHERE staff_id = ?',
      [staffId]
    );

    let query, params;

    if (staffRows[0]?.assigned_event_id) {
      // Only the assigned event
      query = `
        SELECT e.event_id, e.event_name, e.event_date, e.venue_name, e.category, e.is_active,
               COALESCE(SUM(tt.total_quota), 0) as total_tickets,
               COALESCE(SUM(tt.total_quota - tt.available_quota), 0) as sold_tickets
        FROM event e
        LEFT JOIN ticket_tier tt ON e.event_id = tt.event_id
        WHERE e.event_id = ? AND e.tenant_id = ? AND e.is_active = 1
        GROUP BY e.event_id`;
      params = [staffRows[0].assigned_event_id, tenantId];
    } else {
      // All active events for the tenant
      query = `
        SELECT e.event_id, e.event_name, e.event_date, e.venue_name, e.category, e.is_active,
               COALESCE(SUM(tt.total_quota), 0) as total_tickets,
               COALESCE(SUM(tt.total_quota - tt.available_quota), 0) as sold_tickets
        FROM event e
        LEFT JOIN ticket_tier tt ON e.event_id = tt.event_id
        WHERE e.tenant_id = ? AND e.is_active = 1
        GROUP BY e.event_id
        ORDER BY e.event_date DESC`;
      params = [tenantId];
    }

    const [events] = await pool.query(query, params);

    res.json({ success: true, data: events });
  } catch (error) {
    console.error('Get staff events error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// ── Staff attendance (kehadiran hari-H per event) ──────────────────────────
// Aturan: kehadiran dicatat per (staff, event, duty_date) — BUKAN dari
// kepemilikan akun staff. Status: BELUM_HADIR / HADIR / SELESAI.

// GET /api/staff/:tenantId/attendance?event_id=&duty_date=YYYY-MM-DD
// List staff milik tenant + status kehadiran pada event/tanggal tsb.
// Staff tanpa baris attendance = BELUM_HADIR (tidak dibuatkan baris palsu).
const getStaffAttendance = async (req, res) => {
  try {
    const { tenantId } = req.params;
    const { event_id, duty_date } = req.query;

    let attJoin = 'LEFT JOIN staff_attendance sa ON sa.staff_id = s.staff_id AND sa.tenant_id = s.tenant_id';
    const params = [tenantId];
    if (event_id) { attJoin += ' AND sa.event_id = ?'; params.push(event_id); }
    if (duty_date) { attJoin += ' AND sa.duty_date = ?'; params.push(duty_date); }

    const [rows] = await pool.query(
      `SELECT s.staff_id, s.name, s.role, s.email, s.assigned_event_id, s.gate_name, s.created_at,
              sa.attendance_id, sa.event_id, sa.duty_date,
              COALESCE(sa.status, 'BELUM_HADIR') as attendance_status,
              sa.checkin_at, sa.checkout_at, sa.note,
              e.event_name
       FROM staff_account s
       ${attJoin}
       LEFT JOIN event e ON e.event_id = sa.event_id
       WHERE s.tenant_id = ?
       ORDER BY s.created_at ASC`,
      [...params, tenantId]
    );
    res.json({ success: true, data: rows });
  } catch (error) {
    console.error('Get staff attendance error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// POST /api/staff/:tenantId/attendance
// body: { staff_id, event_id, duty_date (YYYY-MM-DD), status: HADIR|SELESAI|BELUM_HADIR, note? }
// Upsert — mencatat kehadiran staff pada event & tanggal tugas tertentu.
const markStaffAttendance = async (req, res) => {
  try {
    const { tenantId } = req.params;
    const { staff_id, event_id, duty_date, status, note } = req.body;

    if (!staff_id || !event_id || !duty_date) {
      return res.status(400).json({ success: false, message: 'staff_id, event_id, dan duty_date wajib diisi' });
    }
    const nextStatus = ['HADIR', 'SELESAI', 'BELUM_HADIR'].includes(status) ? status : 'HADIR';

    // Verify staff & event both belong to this tenant (isolation)
    const [st] = await pool.query(
      'SELECT staff_id FROM staff_account WHERE staff_id = ? AND tenant_id = ?', [staff_id, tenantId]
    );
    if (st.length === 0) {
      return res.status(404).json({ success: false, message: 'Staff tidak ditemukan pada tenant ini' });
    }
    const [ev] = await pool.query(
      'SELECT event_id FROM event WHERE event_id = ? AND tenant_id = ?', [event_id, tenantId]
    );
    if (ev.length === 0) {
      return res.status(404).json({ success: false, message: 'Event tidak ditemukan pada tenant ini' });
    }

    const nowSql = nextStatus === 'HADIR' ? 'checkin_at = COALESCE(checkin_at, NOW()), ' : '';
    const outSql = nextStatus === 'SELESAI' ? 'checkout_at = NOW(), ' : '';
    await pool.query(
      `INSERT INTO staff_attendance (attendance_id, staff_id, tenant_id, event_id, duty_date, status, checkin_at, checkout_at, note)
       VALUES (?, ?, ?, ?, ?, ?, ${nextStatus === 'HADIR' ? 'NOW()' : 'NULL'}, ${nextStatus === 'SELESAI' ? 'NOW()' : 'NULL'}, ?)
       ON DUPLICATE KEY UPDATE status = VALUES(status), ${nowSql}${outSql}note = VALUES(note), updated_at = NOW()`,
      [uuidv4(), staff_id, tenantId, event_id, duty_date, nextStatus, note || null]
    );

    const [rows] = await pool.query(
      'SELECT * FROM staff_attendance WHERE staff_id = ? AND event_id = ? AND duty_date = ?',
      [staff_id, event_id, duty_date]
    );
    res.json({ success: true, message: `Kehadiran staff: ${nextStatus}`, data: rows[0] || null });
  } catch (error) {
    console.error('Mark staff attendance error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

module.exports = {
  getStaffList,
  createStaff,
  deleteStaff,
  checkinTicket,
  syncOfflineCheckins,
  getStaffProfile,
  getStaffCheckins,
  getStaffStats,
  getStaffEvents,
  getStaffAttendance,
  markStaffAttendance
};
