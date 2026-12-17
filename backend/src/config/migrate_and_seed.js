const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');
const { v4: uuidv4 } = require('uuid');
const fs = require('fs');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../../.env') });

async function runMigrationAndSeed() {
  console.log('🔄 Starting Database Migration & Seed...');

  const connectionConfig = {
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT || '3306'),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    multipleStatements: true,
  };

  let conn;
  try {
    conn = await mysql.createConnection(connectionConfig);
    console.log('🔌 Connected to MySQL server.');

    // 1. Cleanly drop all tables (or drop DB if possible)
    const targetDb = process.env.DB_NAME || 'ordal_ticketing';
    try {
      await conn.query(`DROP DATABASE IF EXISTS \`${targetDb}\`;`);
      console.log('🧹 Dropped existing database.');
    } catch (dropErr) {
      console.warn('⚠️ DROP DATABASE failed, falling back to dropping individual tables:', dropErr.message);
      try {
        await conn.changeUser({ database: targetDb });
        await conn.query('SET FOREIGN_KEY_CHECKS = 0;');
        const [tbls] = await conn.query('SHOW TABLES;');
        for (const row of tbls) {
          const tname = Object.values(row)[0];
          await conn.query(`DROP TABLE IF EXISTS \`${tname}\`;`).catch(() => null);
        }
        await conn.query('SET FOREIGN_KEY_CHECKS = 1;');
        console.log('🧹 Cleaned existing tables with FOREIGN_KEY_CHECKS = 0.');
      } catch (inner) {
        console.warn('Fallback drop tables failed:', inner.message);
      }
    }

    const sqlPath = path.join(__dirname, 'schema_migration.sql');
    const sqlContent = fs.readFileSync(sqlPath, 'utf8');
    await conn.query(sqlContent);
    console.log('✅ Schema migration executed successfully (all 14 production tables freshly created).');

    // Add staff mobile app columns (safe: ADD COLUMN IF NOT EXISTS pattern)
    const staffAlterStatements = [
      `ALTER TABLE staff_account ADD COLUMN email VARCHAR(150) DEFAULT NULL`,
      `ALTER TABLE staff_account ADD COLUMN assigned_event_id VARCHAR(36) DEFAULT NULL`,
      `ALTER TABLE staff_account ADD COLUMN gate_name VARCHAR(100) DEFAULT NULL`,
    ];
    for (const stmt of staffAlterStatements) {
      try { await conn.query(stmt); } catch (e) { /* column already exists */ }
    }
    console.log('✅ Staff mobile app columns ensured (email, assigned_event_id, gate_name).');

    // Switch to target database
    await conn.changeUser({ database: targetDb });

    // 2. Seed Super Admin
    const [adminCheck] = await conn.query('SELECT admin_id FROM saas_admin WHERE username = ?', ['superadmin']);
    if (adminCheck.length === 0) {
      const adminId = uuidv4();
      const adminPassHash = await bcrypt.hash('admin123', 10);
      await conn.query(
        'INSERT INTO saas_admin (admin_id, username, password_hash, email) VALUES (?, ?, ?, ?)',
        [adminId, 'superadmin', adminPassHash, 'admin@lordaltren.in']
      );
      console.log('👑 Super Admin seeded: username="superadmin", password="admin123"');
    } else {
      console.log('ℹ️ Super Admin already exists.');
    }

    // 3. Seed Sample Active Tenant (Budi - PACKAGE_2 Pro)
    const [tenantCheck] = await conn.query('SELECT tenant_id FROM tenant WHERE tenant_username = ?', ['budi_events']);
    let budiTenantId;
    if (tenantCheck.length === 0) {
      budiTenantId = uuidv4();
      const budiPassHash = await bcrypt.hash('budi123', 10);
      await conn.query(
        `INSERT INTO tenant (
          tenant_id, domain_name, name, email, brand_logo, custom_domain,
          package_id, max_event_limit, refund_h_days, refund_percent,
          tenant_username, tenant_password_hash
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          budiTenantId, 'budi', 'Budi Event Organizer', 'budi@namaplatform.com',
          'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=300', 'budi.namaplatform.com',
          'PACKAGE_2', 6, 3, 10.00, 'budi_events', budiPassHash
        ]
      );

      // Billing (Active for 30 days)
      const billingId = uuidv4();
      await conn.query(
        `INSERT INTO tenant_billing (
          billing_id, tenant_id, current_deposit_balance, rental_start_date,
          rental_end_date, tenant_status, auto_block_status
        ) VALUES (?, ?, 0, CURDATE(), DATE_ADD(CURDATE(), INTERVAL 30 DAY), 'ACTIVE', 0)`,
        [billingId, budiTenantId]
      );

      // Subscription invoice
      const invoiceId = uuidv4();
      await conn.query(
        `INSERT INTO tenant_subscription_invoice (
          invoice_id, tenant_id, amount_paid, rental_days_bought, payment_status, whatsapp_number
        ) VALUES (?, ?, 5000000.00, 30, 'PAID', '6281234567890')`,
        [invoiceId, budiTenantId]
      );

      // Payment config
      await conn.query(
        `INSERT INTO tenant_payment_config (config_id, tenant_id, pg_provider, server_key, client_key, is_active)
         VALUES (?, ?, 'MIDTRANS', 'SB-Mid-server-sample123', 'SB-Mid-client-sample123', 1)`,
        [uuidv4(), budiTenantId]
      );

      // Seed sample event for Budi
      const eventId = uuidv4();
      await conn.query(
        `INSERT INTO event (
          event_id, tenant_id, event_name, category, description, event_images,
          event_date, venue_name, venue_coordinates, maps_url, whatsapp_group_url,
          gojek_url, grab_url, theme_color, event_logo, social_media, is_active
        ) VALUES (?, ?, ?, ?, ?, ?, DATE_ADD(NOW(), INTERVAL 14 DAY), ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
        [
          eventId, budiTenantId, 'Jakarta Indie Music Fest 2026', 'Musik',
          'Festival musik indie terbesar dengan line-up artis nasional dan internasional.',
          'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=1600',
          'Stadion Madya GBK Jakarta', '-6.2185, 106.8025',
          'https://maps.google.com/?q=-6.2185,106.8025',
          'https://chat.whatsapp.com/sample-budi-indie-fest',
          'https://gojek.link/sample-destination',
          'https://r.grab.com/sample-destination',
          '#5eadb6',
          'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=300',
          JSON.stringify({
            instagram: 'https://instagram.com/jakartaindiefest',
            tiktok: 'https://tiktok.com/@jakartaindiefest',
            twitter: 'https://x.com/jakartaindiefest',
            facebook: 'https://facebook.com/jakartaindiefest'
          })
        ]
      );

      // Ticket tiers for event
      const tier1Id = uuidv4();
      const tier2Id = uuidv4();
      await conn.query(
        `INSERT INTO ticket_tier (tier_id, event_id, tier_name, price, total_quota, available_quota, max_purchase_limit)
         VALUES (?, ?, 'Early Bird Festival', 150000.00, 200, 185, 4)`,
        [tier1Id, eventId]
      );
      await conn.query(
        `INSERT INTO ticket_tier (tier_id, event_id, tier_name, price, total_quota, available_quota, max_purchase_limit)
         VALUES (?, ?, 'VIP All Access', 350000.00, 50, 48, 2)`,
        [tier2Id, eventId]
      );

      // Sample staff account (assigned to event + gate for mobile app)
      await conn.query(
        `INSERT INTO staff_account (staff_id, tenant_id, name, role, app_access_key, email, assigned_event_id, gate_name)
         VALUES (?, ?, 'Rian Scanner', 'SCANNER', 'SCAN-BUDI-2026', 'rian@lordaltren.in', ?, 'Gate A')`,
        [uuidv4(), budiTenantId, eventId]
      );

      console.log('🎪 Sample Tenant seeded: username="budi_events", password="budi123", subdomain="budi"');
    } else {
      budiTenantId = tenantCheck[0].tenant_id;
      console.log('ℹ️ Sample Tenant "budi_events" already exists.');
    }

    // 4. Seed Sample Pending Onboarding Application (Siti Festival - awaiting Super Admin Provisioning)
    const [pendingCheck] = await conn.query('SELECT tenant_id FROM tenant WHERE email = ?', ['siti@nusantarafest.com']);
    if (pendingCheck.length === 0) {
      const pendingTenantId = uuidv4();
      await conn.query(
        `INSERT INTO tenant (
          tenant_id, domain_name, name, email, package_id, max_event_limit,
          tenant_username, tenant_password_hash
        ) VALUES (?, NULL, 'Siti Nusantara Festival', 'siti@nusantarafest.com', 'PACKAGE_1', 2, NULL, NULL)`,
        [pendingTenantId]
      );

      await conn.query(
        `INSERT INTO tenant_billing (
          billing_id, tenant_id, current_deposit_balance, tenant_status
        ) VALUES (?, ?, 250000.00, 'PENDING_PROVISION')`,
        [uuidv4(), pendingTenantId]
      );

      await conn.query(
        `INSERT INTO tenant_subscription_invoice (
          invoice_id, tenant_id, amount_paid, rental_days_bought, payment_status, whatsapp_number
        ) VALUES (?, ?, 250000.00, 30, 'PAID', '6285712345678')`,
        [uuidv4(), pendingTenantId]
      );

      console.log('⏳ Sample Pending Tenant Application seeded: "Siti Nusantara Festival" (awaiting manual provisioning in /admin)');
    } else {
      console.log('ℹ️ Pending tenant application already exists.');
    }

    console.log('🎉 Migration & Seeding completed successfully!');
  } catch (err) {
    console.error('❌ Migration Error:', err);
    throw err;
  } finally {
    if (conn) await conn.end();
  }
}

if (require.main === module) {
  runMigrationAndSeed()
    .then(() => process.exit(0))
    .catch(() => process.exit(1));
}

module.exports = runMigrationAndSeed;
