/**
 * ADDITIVE migration for EVENT QUOTA business rules.
 * SAFE: INFORMATION_SCHEMA checks, never drops anything.
 * Run with: node src/config/migrate_event_quota.js
 *
 * Business rule: quota counts events EVER created (event_used), never
 * decremented by delete/archive. Includes a ledger table for audit.
 */
const mysql = require('mysql2/promise');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../../.env') });

async function run() {
  console.log('🔄 Event-quota additive migration...');
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT || '3306'),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'ordal_ticketing',
    multipleStatements: true,
  });

  // 1. tenant.event_used counter (monotonic — only incremented on create)
  const [usedCols] = await conn.query(
    `SELECT COUNT(*) as n FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'tenant' AND COLUMN_NAME = 'event_used'`
  );
  if (usedCols[0].n === 0) {
    await conn.query(`ALTER TABLE \`tenant\` ADD COLUMN \`event_used\` INT NOT NULL DEFAULT 0 AFTER \`max_event_limit\``);
    console.log('✅ Column `tenant.event_used` added.');
  } else {
    console.log('ℹ️ Column `tenant.event_used` already exists.');
  }

  // 2. Quota ledger — one row per consumed slot (audit trail, irreversible)
  await conn.query(`
    CREATE TABLE IF NOT EXISTS \`event_quota_ledger\` (
      \`ledger_id\`  VARCHAR(36) NOT NULL,
      \`tenant_id\`  VARCHAR(36) NOT NULL,
      \`event_id\`   VARCHAR(36) NOT NULL,
      \`package_id\` VARCHAR(20) NOT NULL DEFAULT 'UNKNOWN',
      \`action\`     ENUM('CONSUME') NOT NULL DEFAULT 'CONSUME',
      \`created_at\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (\`ledger_id\`),
      UNIQUE KEY \`uq_ledger_event\` (\`event_id\`),
      KEY \`idx_ledger_tenant\` (\`tenant_id\`),
      CONSTRAINT \`fk_ledger_tenant\` FOREIGN KEY (\`tenant_id\`) REFERENCES \`tenant\`(\`tenant_id\`) ON DELETE CASCADE
    ) ENGINE=InnoDB;
  `);
  console.log('✅ Table `event_quota_ledger` ready.');

  // 3. Backfill event_used from existing events (one-time: every event row
  //    counts as one consumed slot) + ledger rows for audit.
  const [rows] = await conn.query(
    `SELECT t.tenant_id, t.package_id,
            (SELECT COUNT(*) FROM \`event\` e WHERE e.tenant_id = t.tenant_id) AS ev_count,
            COALESCE(t.event_used, 0) AS used_now,
            (SELECT COUNT(*) FROM \`event_quota_ledger\` l WHERE l.tenant_id = t.tenant_id) AS ledger_now
     FROM \`tenant\` t`
  );
  const { v4: uuidv4 } = require('uuid');
  for (const r of rows) {
    if (r.ev_count > r.used_now) {
      await conn.query('UPDATE `tenant` SET `event_used` = ? WHERE `tenant_id` = ?', [r.ev_count, r.tenant_id]);
      console.log(`✅ Backfilled tenant ${r.tenant_id}: event_used = ${r.ev_count}.`);
    }
    if (r.ledger_now < r.ev_count) {
      const [evs] = await conn.query(
        `SELECT e.event_id FROM \`event\` e
         LEFT JOIN \`event_quota_ledger\` l ON l.event_id = e.event_id
         WHERE e.tenant_id = ? AND l.ledger_id IS NULL`,
        [r.tenant_id]
      );
      for (const ev of evs) {
        await conn.query(
          `INSERT IGNORE INTO \`event_quota_ledger\` (ledger_id, tenant_id, event_id, package_id)
           VALUES (?, ?, ?, ?)`,
          [uuidv4(), r.tenant_id, ev.event_id, r.package_id || 'UNKNOWN']
        );
      }
      if (evs.length > 0) console.log(`✅ Ledger backfilled: ${evs.length} row(s) for tenant ${r.tenant_id}.`);
    }
  }

  await conn.end();
  console.log('🎉 Event-quota migration done.');
}

if (require.main === module) {
  run().then(() => process.exit(0)).catch((e) => { console.error('❌', e.message); process.exit(1); });
}

module.exports = run;
