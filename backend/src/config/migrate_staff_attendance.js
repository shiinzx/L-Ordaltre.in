/**
 * migrate_staff_attendance.js
 * Additive migration:
 * - staff_attendance: kehadiran staff per event per hari-H.
 *   Status: BELUM_HADIR (default) / HADIR / SELESAI.
 *   Satu baris unik per (staff, event, tanggal tugas) — kehadiran dicatat
 *   berdasarkan event + waktu + staff bertugas, BUKAN dari kepemilikan akun.
 */
const pool = require('./db');

async function ensure(sql, label) {
  await pool.query(sql);
  console.log(' -', label);
}

(async () => {
  await ensure(
    `CREATE TABLE IF NOT EXISTS staff_attendance (
      attendance_id VARCHAR(36) NOT NULL PRIMARY KEY,
      staff_id VARCHAR(36) NOT NULL,
      tenant_id VARCHAR(36) NOT NULL,
      event_id VARCHAR(36) NOT NULL,
      duty_date DATE NOT NULL,
      status ENUM('BELUM_HADIR','HADIR','SELESAI') NOT NULL DEFAULT 'BELUM_HADIR',
      checkin_at DATETIME DEFAULT NULL,
      checkout_at DATETIME DEFAULT NULL,
      note VARCHAR(500) DEFAULT NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      UNIQUE KEY uq_staff_event_day (staff_id, event_id, duty_date),
      KEY idx_tenant_event (tenant_id, event_id),
      CONSTRAINT fk_att_staff FOREIGN KEY (staff_id) REFERENCES staff_account(staff_id) ON DELETE CASCADE,
      CONSTRAINT fk_att_event FOREIGN KEY (event_id) REFERENCES event(event_id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
    'staff_attendance table OK'
  );
  console.log('MIGRATION-STAFF-ATTENDANCE OK');
  process.exit(0);
})().catch((e) => { console.error('MIGRATION-STAFF-ATTENDANCE FAIL:', e.message); process.exit(1); });
