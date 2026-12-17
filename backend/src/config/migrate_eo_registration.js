/**
 * migrate_eo_registration.js
 * Additive migration for EO registration flow (audit-based, no rewrite):
 * - tenant: contact_name (nama lengkap), approved_at, must_change_password,
 *   last_login_at, email_delivery_status, email_delivery_error,
 *   blocked_by, blocked_at, block_reason, block_note, rejected_at, reject_reason
 * - tenant_billing.tenant_status ENUM += REJECTED, BLOCKED
 */
const pool = require('./db');

const tenantAdds = [
  '`contact_name` VARCHAR(150) DEFAULT NULL COMMENT \'Nama lengkap pendaftar EO\'',
  '`approved_at` DATETIME DEFAULT NULL',
  '`rejected_at` DATETIME DEFAULT NULL',
  '`reject_reason` VARCHAR(500) DEFAULT NULL',
  '`must_change_password` TINYINT(1) NOT NULL DEFAULT 0',
  '`last_login_at` DATETIME DEFAULT NULL',
  '`email_delivery_status` VARCHAR(20) DEFAULT NULL COMMENT \'SENT/FAILED/SKIPPED\'',
  '`email_delivery_error` VARCHAR(500) DEFAULT NULL',
  '`blocked_by` VARCHAR(36) DEFAULT NULL COMMENT \'admin_id pemblokir\'',
  '`blocked_at` DATETIME DEFAULT NULL',
  '`block_reason` VARCHAR(500) DEFAULT NULL',
  '`block_note` VARCHAR(1000) DEFAULT NULL',
];

async function columnExists(conn, table, column) {
  const [rows] = await conn.query(
    `SELECT COUNT(*) AS n FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    [table, column]
  );
  return rows[0].n > 0;
}

(async () => {
  const conn = await pool.getConnection();
  try {
    for (const def of tenantAdds) {
      const col = def.match(/`(\w+)`/)[1];
      if (await columnExists(conn, 'tenant', col)) {
        console.log(` - tenant.${col} exists, skip`);
      } else {
        await conn.query(`ALTER TABLE tenant ADD COLUMN ${def}`);
        console.log(` + tenant.${col} added`);
      }
    }

    // Extend tenant_billing status ENUM (preserve existing values)
    const [cols] = await conn.query(
      `SELECT COLUMN_TYPE AS t FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'tenant_billing' AND COLUMN_NAME = 'tenant_status'`
    );
    const curType = cols[0].t;
    console.log(' current tenant_status type: ' + curType);
    if (!curType.includes('REJECTED')) {
      await conn.query(
        `ALTER TABLE tenant_billing MODIFY COLUMN tenant_status
         ENUM('PENDING_PROVISION','ACTIVE','EXPIRED','BLOCKED_DEPOSIT','REJECTED','BLOCKED')
         NOT NULL DEFAULT 'PENDING_PROVISION'`
      );
      console.log(' + tenant_status ENUM extended with REJECTED, BLOCKED');
    } else {
      console.log(' - ENUM already extended, skip');
    }
    console.log('MIGRATION-EO-REGISTRATION OK');
  } catch (e) {
    console.error('MIGRATION-EO-REGISTRATION FAIL:', e.message);
    process.exit(1);
  } finally {
    conn.release();
    process.exit(0);
  }
})();
