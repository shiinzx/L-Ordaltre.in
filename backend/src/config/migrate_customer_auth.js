/**
 * ADDITIVE migration for CUSTOMER SOCIAL LOGIN.
 * SAFE: uses CREATE TABLE IF NOT EXISTS + INFORMATION_SCHEMA check.
 * NEVER drops anything — run with: node src/config/migrate_customer_auth.js
 */
const mysql = require('mysql2/promise');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../../.env') });

async function run() {
  console.log('🔄 Customer-auth additive migration...');
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT || '3306'),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'ordal_ticketing',
    multipleStatements: true,
  });

  await conn.query(`
    CREATE TABLE IF NOT EXISTS \`customer\` (
      \`customer_id\`  VARCHAR(36)  NOT NULL,
      \`name\`         VARCHAR(150) NOT NULL,
      \`email\`        VARCHAR(150) DEFAULT NULL,
      \`avatar\`       TEXT         DEFAULT NULL,
      \`provider\`     ENUM('google','facebook','tiktok') NOT NULL,
      \`provider_id\`  VARCHAR(200) NOT NULL,
      \`phone_number\` VARCHAR(30)  DEFAULT NULL,
      \`nik\`          VARCHAR(20)  DEFAULT NULL,
      \`created_at\`   TIMESTAMP    DEFAULT CURRENT_TIMESTAMP,
      \`updated_at\`   TIMESTAMP    DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      PRIMARY KEY (\`customer_id\`),
      UNIQUE KEY \`uq_customer_provider\` (\`provider\`, \`provider_id\`),
      KEY \`idx_customer_email\` (\`email\`)
    ) ENGINE=InnoDB;
  `);
  console.log('✅ Table `customer` ready.');

  // Upgrade path for databases created before the NIK column existed.
  const [nikCols] = await conn.query(
    `SELECT COUNT(*) as n FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'customer' AND COLUMN_NAME = 'nik'`
  );
  if (nikCols[0].n === 0) {
    await conn.query(`ALTER TABLE \`customer\` ADD COLUMN \`nik\` VARCHAR(20) NULL AFTER \`phone_number\``);
    console.log('✅ Column `customer.nik` added.');
  }

  // Buyer NIK is a purchase requirement — guests persist it on user_account.
  const [uaNikCols] = await conn.query(
    `SELECT COUNT(*) as n FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'user_account' AND COLUMN_NAME = 'nik'`
  );
  if (uaNikCols[0].n === 0) {
    await conn.query(`ALTER TABLE \`user_account\` ADD COLUMN \`nik\` VARCHAR(20) NULL AFTER \`phone_number\``);
    console.log('✅ Column `user_account.nik` added.');
  }

  const [cols] = await conn.query(
    `SELECT COUNT(*) as n FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'orders' AND COLUMN_NAME = 'customer_id'`
  );
  if (cols[0].n === 0) {
    await conn.query(`ALTER TABLE \`orders\` ADD COLUMN \`customer_id\` VARCHAR(36) NULL AFTER \`user_id\``);
    await conn.query(`ALTER TABLE \`orders\` ADD KEY \`idx_ord_customer\` (\`customer_id\`)`);
    await conn.query(
      `ALTER TABLE \`orders\` ADD CONSTRAINT \`fk_ord_customer\`
       FOREIGN KEY (\`customer_id\`) REFERENCES \`customer\`(\`customer_id\`) ON DELETE SET NULL`
    );
    console.log('✅ Column `orders.customer_id` added (+FK, existing orders untouched, NULL allowed).');
  } else {
    console.log('ℹ️ Column `orders.customer_id` already exists.');
  }

  await conn.end();
  console.log('🎉 Customer-auth migration done.');
}

if (require.main === module) {
  run().then(() => process.exit(0)).catch((e) => { console.error('❌', e.message); process.exit(1); });
}

module.exports = run;
