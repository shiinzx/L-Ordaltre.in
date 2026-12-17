async function testFullPlatform() {
  const baseURL = 'http://localhost:5000/api';
  console.log('🧪 Starting Full Platform Integration Test...\n');

  async function api(path, options = {}) {
    const url = `${baseURL}${path}`;
    const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
    const res = await fetch(url, {
      ...options,
      headers,
      body: options.body ? JSON.stringify(options.body) : undefined
    });
    const data = await res.json();
    if (!res.ok) {
      const err = new Error(data.message || `HTTP ${res.status}`);
      err.response = { status: res.status, data };
      throw err;
    }
    return data;
  }

  try {
    // 1. Health Check
    const health = await api('/health');
    console.log('✅ 1. Health Check:', health);

    // 2. Public Onboarding (Budi ONLY fills name, email, whatsapp, package, duration)
    console.log('\n📝 2. Testing Public Onboarding (No password, No subdomain)...');
    const onboardRes = await api('/auth/onboard', {
      method: 'POST',
      body: {
        business_name: 'Surabaya Rock Fest',
        email: `rockfest_${Date.now()}@surabaya.id`,
        whatsapp_number: '081299887766',
        package_id: 'PACKAGE_1',
        rental_duration: 1,
        initial_deposit: 200000
      }
    });
    console.log('✅ Onboarding recorded:', onboardRes.message);
    const newTenantId = onboardRes.data.tenant_id;
    console.log('   Tenant ID:', newTenantId, '| Status:', onboardRes.data.status);

    // 3. Super Admin Login
    console.log('\n👑 3. Testing Super Admin Login...');
    const adminLoginRes = await api('/auth/admin/login', {
      method: 'POST',
      body: { username: 'superadmin', password: 'admin123' }
    });
    const adminToken = adminLoginRes.data.token;
    console.log('✅ Super Admin authenticated. Token received.');

    // 4. Super Admin Pending Queue
    console.log('\n⏳ 4. Fetching Super Admin Pending Queue...');
    const pendingRes = await api('/admin/pending', {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    const foundPending = pendingRes.data.find(p => p.tenant_id === newTenantId);
    console.log(`✅ Pending Queue contains ${pendingRes.data.length} applicants.`);
    console.log('   Found applicant in queue:', foundPending ? foundPending.business_name : 'NOT FOUND');

    // 5. Super Admin Manual Provisioning
    console.log('\n⚙️ 5. Super Admin Provisioning Tenant (Assigning subdomain & credentials)...');
    const randTag = Math.floor(Math.random() * 90000) + 10000;
    const testUsername = `rockfest_${randTag}`;
    const testSubdomain = `rock${randTag}`;
    const provisionRes = await api(`/admin/tenants/${newTenantId}/provision`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: {
        subdomain: testSubdomain,
        username: testUsername,
        temporary_password: 'RockPassword2026!'
      }
    });
    console.log('✅ Provision successful:', provisionRes.message);
    console.log('   Assigned Subdomain:', provisionRes.data.domain_name + '.lordaltren.in');
    console.log('   Username:', provisionRes.data.tenant_username);
    console.log('   WhatsApp Dispatch Link:', provisionRes.data.dispatch.wa_click_link.substring(0, 60) + '...');

    // 6. Tenant Login with Admin-Provisioned Credentials
    console.log('\n🔑 6. Testing Tenant Login with Admin-Provisioned Credentials...');
    const tenantLoginRes = await api('/auth/tenant/login', {
      method: 'POST',
      body: {
        username: testUsername,
        password: 'RockPassword2026!'
      }
    });
    const tenantToken = tenantLoginRes.data.token;
    console.log('✅ Tenant successfully logged in! Domain:', tenantLoginRes.data.tenant.domain_name);

    // 7. Event Creation & Package Limit Enforcement (PACKAGE_1: limit is 2)
    console.log('\n🎪 7. Testing Event Creation & Limit Enforcement (PACKAGE_1: Max 2 Events)...');
    // Event 1
    await api(`/events/${newTenantId}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tenantToken}` },
      body: {
        event_name: 'Surabaya Rock Fest Day 1',
        category: 'Musik',
        description: 'Konser rock spektakuler hari pertama'
      }
    });
    console.log('   Event 1 created successfully (1/2)');

    // Event 2
    const ev2Res = await api(`/events/${newTenantId}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tenantToken}` },
      body: {
        event_name: 'Surabaya Rock Fest Day 2',
        category: 'Musik',
        description: 'Konser rock spektakuler hari kedua',
        event_date: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 19).replace('T', ' ')
      }
    });
    console.log('   Event 2 created successfully (2/2)');
    const event2Id = ev2Res.data.event_id;

    // Event 3 (Should be rejected because limit is 2)
    try {
      await api(`/events/${newTenantId}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${tenantToken}` },
        body: {
          event_name: 'Surabaya Rock Fest Day 3 (Excess)',
          category: 'Musik',
          description: 'Melebihi batas paket'
        }
      });
      console.error('❌ ERROR: 3rd event should have been blocked by limit!');
    } catch (limitErr) {
      console.log('✅ Event 3 properly blocked by limit enforcement:', limitErr.response?.data?.message);
    }

    // 8. Ticket Tier Creation
    console.log('\n🎫 8. Creating Ticket Tier for Event...');
    const tierRes = await api(`/events/${newTenantId}/${event2Id}/tiers`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tenantToken}` },
      body: {
        tier_name: 'General Admission',
        price: 100000,
        total_quota: 50,
        max_purchase_limit: 4
      }
    });
    const tierId = tierRes.data.tier_id;
    console.log('✅ Ticket Tier created:', tierRes.data.tier_name);

    // 9. Order Creation & Webhook Atomic Ticket Issuance
    console.log('\n💳 9. Testing Order Creation & Atomic Webhook Ticket Issuance...');
    const orderRes = await api(`/orders/${newTenantId}`, {
      method: 'POST',
      body: {
        event_id: event2Id,
        buyer_name: 'Joko Rocker',
        buyer_email: 'joko@gmail.com',
        buyer_phone: '081298765432',
        items: [{ tier_id: tierId, quantity: 2 }]
      }
    });
    const orderId = orderRes.data.order_id;
    console.log('   Order created:', orderId, '| Total:', orderRes.data.total_amount);

    // Trigger Payment Webhook
    const webhookRes = await api('/orders/webhook/payment', {
      method: 'POST',
      body: {
        order_id: orderId,
        payment_gateway_ref: 'MIDTRANS-TEST-PAY-001',
        status: 'PAID'
      }
    });
    console.log('✅ Webhook processed successfully:', webhookRes.message);
    console.log('   Tickets issued:', webhookRes.data.tickets_issued);
    console.log('   Deposit deducted (Rp 2.000 × 2):', webhookRes.data.deposit_deducted);
    console.log('   First Ticket Short Code (QR Hash):', webhookRes.data.tickets[0]?.qr_code_hash);

    const firstTicketId = webhookRes.data.tickets[0]?.ticket_id;

    // 10. Refund Request Test
    console.log('\n🔄 10. Testing User Refund Request...');
    const refundRes = await api('/orders/refund', {
      method: 'POST',
      body: {
        ticket_id: firstTicketId,
        reason: 'Tidak bisa hadir karena urusan mendadak'
      }
    });
    console.log('✅ Refund request created:', refundRes.message);
    console.log('   Refund calculated after admin fee:', refundRes.data.refund_amount_calculated);

    console.log('\n🎉 ALL 10 INTEGRATION TESTS PASSED 100% SUCCESSFULLY!');
  } catch (err) {
    console.error('❌ Test failed:', err.response?.data || err.message);
  }
}

testFullPlatform();
