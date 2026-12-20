const pool = require('../config/db');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { OAuth2Client } = require('google-auth-library');

/**
 * Customer Auth Controller (SOCIAL LOGIN ONLY — buyers)
 * ------------------------------------------------------------------
 * Separated from EO auth on purpose:
 * - EO auth lives in authController.js + authMiddleware.js (JWT_SECRET,
 *   roles TENANT_OWNER / SUPER_ADMIN / STAFF). NOTHING here touches it.
 * - Customer JWT is signed with CUSTOMER_JWT_SECRET (a DIFFERENT secret),
 *   payload role is 'CUSTOMER'. EO `verifyToken` uses JWT_SECRET, so a
 *   customer token can never verify as an EO token and vice versa.
 * - OAuth client credentials come ONLY from process.env (never hardcoded).
 * - CSRF protection: `state` is HMAC-signed (nonce + provider + returnTo
 *   + expiry). The callback rejects missing/tampered/expired/replayed
 *   (provider-mismatched) state with 403.
 * - Identity = (provider, provider_id) UNIQUE. Repeat logins UPDATE the
 *   same row — never insert duplicates.
 */

const CUSTOMER_JWT_SECRET =
  process.env.CUSTOMER_JWT_SECRET || 'customer-dev-secret-CHANGE-ME-IN-PROD';
const STATE_SECRET =
  process.env.CUSTOMER_OAUTH_STATE_SECRET || CUSTOMER_JWT_SECRET;
const FRONTEND_URL = (process.env.FRONTEND_URL || 'http://localhost:5173').replace(/\/$/, '');
const BACKEND_BASE = (process.env.BACKEND_URL || 'http://localhost:5000').replace(/\/$/, '');

const PROVIDERS = ['google', 'facebook', 'tiktok'];
const normalizeProvider = (p) => {
  const v = String(p || '').toLowerCase();
  if (v === 'meta') return 'facebook'; // Meta == Facebook Login, not Instagram
  return v;
};

const isConfigured = (provider) => {
  if (provider === 'google') return !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
  if (provider === 'facebook') return !!(process.env.FACEBOOK_APP_ID && process.env.FACEBOOK_APP_SECRET);
  if (provider === 'tiktok') return !!(process.env.TIKTOK_CLIENT_KEY && process.env.TIKTOK_CLIENT_SECRET);
  return false;
};

const redirectUriFor = (provider) => {
  if (provider === 'google') return process.env.GOOGLE_REDIRECT_URI || `${BACKEND_BASE}/api/customer/auth/google/callback`;
  if (provider === 'facebook') return process.env.FACEBOOK_REDIRECT_URI || `${BACKEND_BASE}/api/customer/auth/facebook/callback`;
  return process.env.TIKTOK_REDIRECT_URI || `${BACKEND_BASE}/api/customer/auth/tiktok/callback`;
};

// ---- Signed state (CSRF protection): base64url(payload).hmac ----
function signState({ provider, returnTo }) {
  const payload = {
    v: 1,
    provider,
    returnTo: String(returnTo || '/tiket').slice(0, 500),
    nonce: crypto.randomBytes(16).toString('hex'),
    exp: Date.now() + 10 * 60 * 1000, // 10 minutes
  };
  const data = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', STATE_SECRET).update(data).digest('base64url');
  return `${data}.${sig}`;
}

function verifyState(state, expectedProvider) {
  if (!state || typeof state !== 'string') {
    const e = new Error('Missing OAuth state');
    e.code = 'INVALID_STATE';
    throw e;
  }
  const parts = state.split('.');
  if (parts.length !== 2) {
    const e = new Error('Malformed OAuth state');
    e.code = 'INVALID_STATE';
    throw e;
  }
  const [data, sig] = parts;
  const want = crypto.createHmac('sha256', STATE_SECRET).update(data).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(want);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    const e = new Error('Invalid OAuth state signature');
    e.code = 'INVALID_STATE';
    throw e;
  }
  let payload;
  try {
    payload = JSON.parse(Buffer.from(data, 'base64url').toString('utf8'));
  } catch {
    const e = new Error('Malformed OAuth state payload');
    e.code = 'INVALID_STATE';
    throw e;
  }
  if (!payload || payload.provider !== expectedProvider) {
    const e = new Error('OAuth state provider mismatch');
    e.code = 'INVALID_STATE';
    throw e;
  }
  if (!payload.exp || Date.now() > payload.exp) {
    const e = new Error('Expired OAuth state');
    e.code = 'INVALID_STATE';
    throw e;
  }
  return payload;
}

// ---- Authorize URL builders (official OAuth endpoints) ----
function buildAuthorizeUrl(provider, state) {
  const redirectUri = redirectUriFor(provider);
  if (provider === 'google') {
    const q = new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: 'openid email profile',
      state,
      access_type: 'offline',
      prompt: 'consent',
    });
    return `https://accounts.google.com/o/oauth2/v2/auth?${q.toString()}`;
  }
  if (provider === 'facebook') {
    const q = new URLSearchParams({
      client_id: process.env.FACEBOOK_APP_ID,
      redirect_uri: redirectUri,
      state,
      response_type: 'code',
      scope: 'email,public_profile',
    });
    return `https://www.facebook.com/v18.0/dialog/oauth?${q.toString()}`;
  }
  // tiktok
  const q = new URLSearchParams({
    client_key: process.env.TIKTOK_CLIENT_KEY,
    scope: 'user.info.basic',
    response_type: 'code',
    redirect_uri: redirectUri,
    state,
  });
  return `https://www.tiktok.com/v2/auth/authorize?${q.toString()}`;
}

// ---- Code exchange + profile fetch (server-side validation) ----
async function exchangeCodeForProfile(provider, code) {
  const redirectUri = redirectUriFor(provider);

  if (provider === 'google') {
    const client = new OAuth2Client(
      process.env.GOOGLE_CLIENT_ID,
      process.env.GOOGLE_CLIENT_SECRET,
      redirectUri
    );
    const { tokens } = await client.getToken(code);
    if (!tokens || (!tokens.id_token && !tokens.access_token)) {
      throw new Error('Google token exchange failed');
    }
    let p = null;
    if (tokens.id_token) {
      try {
        const ticket = await client.verifyIdToken({
          idToken: tokens.id_token,
          audience: process.env.GOOGLE_CLIENT_ID,
        });
        p = ticket.getPayload();
      } catch (verifyErr) {
        // Fallback to Google's official userinfo endpoint if local clock skew rejects id_token exp/iat
        console.warn('Google verifyIdToken fallback to userinfo:', verifyErr.message);
      }
    }
    if (!p && tokens.access_token) {
      const uRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
        headers: { Authorization: `Bearer ${tokens.access_token}` },
      });
      if (!uRes.ok) throw new Error(`Google userinfo failed (${uRes.status})`);
      p = await uRes.json();
    }
    if (!p || !p.sub) throw new Error('Google profile invalid');
    return {
      provider: 'google',
      provider_id: p.sub,
      name: p.name || 'Pengguna Google',
      email: p.email || null,
      avatar: p.picture || null,
    };
  }

  if (provider === 'facebook') {
    const tq = new URLSearchParams({
      client_id: process.env.FACEBOOK_APP_ID,
      redirect_uri: redirectUri,
      client_secret: process.env.FACEBOOK_APP_SECRET,
      code,
    });
    const tRes = await fetch(`https://graph.facebook.com/v18.0/oauth/access_token?${tq.toString()}`);
    const tJson = await tRes.json();
    if (!tRes.ok || !tJson.access_token) {
      throw new Error(`Facebook token exchange failed: ${tJson?.error?.message || tRes.status}`);
    }
    const mq = new URLSearchParams({
      fields: 'id,name,email,picture.type(large)',
      access_token: tJson.access_token,
    });
    const mRes = await fetch(`https://graph.facebook.com/v18.0/me?${mq.toString()}`);
    const me = await mRes.json();
    if (!mRes.ok || !me.id) {
      throw new Error(`Facebook profile fetch failed: ${me?.error?.message || mRes.status}`);
    }
    return {
      provider: 'facebook',
      provider_id: me.id,
      name: me.name || 'Pengguna Facebook',
      email: me.email || null,
      avatar: me?.picture?.data?.url || null,
    };
  }

  // tiktok
  const tBody = new URLSearchParams({
    client_key: process.env.TIKTOK_CLIENT_KEY,
    client_secret: process.env.TIKTOK_CLIENT_SECRET,
    code,
    grant_type: 'authorization_code',
    redirect_uri: redirectUri,
  });
  const tRes = await fetch('https://open.tiktokapis.com/v2/oauth/token/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: tBody.toString(),
  });
  const tJson = await tRes.json();
  if (!tRes.ok || !tJson.access_token || !tJson.open_id) {
    throw new Error(`TikTok token exchange failed: ${tJson?.error?.message || tJson?.message || tRes.status}`);
  }
  const uq = new URLSearchParams({ fields: 'open_id,union_id,avatar_url,display_name' });
  const uRes = await fetch(`https://open.tiktokapis.com/v2/user/info/?${uq.toString()}`, {
    headers: { Authorization: `Bearer ${tJson.access_token}` },
  });
  const uJson = await uRes.json();
  const u = uJson?.data?.user;
  if (!uRes.ok || !u?.open_id) {
    throw new Error(`TikTok profile fetch failed: ${uJson?.error?.message || uRes.status}`);
  }
  return {
    provider: 'tiktok',
    provider_id: u.open_id,
    name: u.display_name || 'Pengguna TikTok',
    email: u.email || null,
    avatar: u.avatar_url || null,
  };
}

// ---- Upsert customer by (provider, provider_id): never duplicates ----
async function upsertCustomer({ provider, provider_id, name, email, avatar }) {
  const [rows] = await pool.query(
    'SELECT * FROM customer WHERE provider = ? AND provider_id = ?',
    [provider, provider_id]
  );
  if (rows.length > 0) {
    const existing = rows[0];
    await pool.query(
      'UPDATE customer SET name = ?, email = COALESCE(?, email), avatar = COALESCE(?, avatar), updated_at = NOW() WHERE customer_id = ?',
      [name || existing.name, email || null, avatar || null, existing.customer_id]
    );
    const [fresh] = await pool.query('SELECT * FROM customer WHERE customer_id = ?', [existing.customer_id]);
    return { customer: fresh[0], isNew: false };
  }
  const { v4: uuidv4 } = require('uuid');
  const customerId = uuidv4();
  await pool.query(
    'INSERT INTO customer (customer_id, name, email, avatar, provider, provider_id) VALUES (?, ?, ?, ?, ?, ?)',
    [customerId, name, email || null, avatar || null, provider, provider_id]
  );
  const [fresh] = await pool.query('SELECT * FROM customer WHERE customer_id = ?', [customerId]);
  return { customer: fresh[0], isNew: true };
}

function mintCustomerToken(customer) {
  return jwt.sign(
    {
      customer_id: customer.customer_id,
      role: 'CUSTOMER',
      typ: 'customer',
      provider: customer.provider,
    },
    CUSTOMER_JWT_SECRET,
    { expiresIn: process.env.CUSTOMER_JWT_EXPIRES_IN || '30d' }
  );
}

const publicCustomer = (c) => {
  if (!c) return null;
  const { customer_id, name, email, avatar, provider, phone_number, nik, created_at } = c;
  return { customer_id, name, email, avatar, provider, phone_number, nik, created_at };
};

// PATCH /api/customer/me — complete buyer biodata (phone + NIK).
// Customer auth required (verifyCustomerToken). EO auth untouched.
const updateMe = async (req, res) => {
  try {
    const { phone_number, nik, name } = req.body || {};
    const errs = {};
    if (phone_number !== undefined) {
      const ph = String(phone_number || '').replace(/[^0-9]/g, '');
      if (!ph || ph.length < 9 || ph.length > 15) errs.phone_number = 'Nomor WhatsApp aktif wajib diisi (9-15 digit angka)';
    }
    if (nik !== undefined) {
      const n = String(nik || '').replace(/[^0-9]/g, '');
      if (!/^[0-9]{16}$/.test(n)) errs.nik = 'NIK wajib 16 digit angka sesuai KTP';
    }
    if (name !== undefined && !String(name || '').trim()) errs.name = 'Nama lengkap wajib diisi';
    if (Object.keys(errs).length > 0) {
      return res.status(400).json({ success: false, message: 'Biodata belum valid', errors: errs });
    }
    const sets = [];
    const vals = [];
    if (phone_number !== undefined) {
      sets.push('phone_number = ?');
      vals.push(String(phone_number).replace(/[^0-9]/g, '') || null);
    }
    if (nik !== undefined) {
      sets.push('nik = ?');
      vals.push(String(nik).replace(/[^0-9]/g, '') || null);
    }
    if (name !== undefined) {
      sets.push('name = ?');
      vals.push(String(name).trim());
    }
    if (sets.length === 0) {
      return res.status(400).json({ success: false, message: 'Tidak ada field biodata yang dikirim' });
    }
    sets.push('updated_at = NOW()');
    vals.push(req.customer.customer_id);
    await pool.query(`UPDATE customer SET ${sets.join(', ')} WHERE customer_id = ?`, vals);
    const [rows] = await pool.query('SELECT * FROM customer WHERE customer_id = ?', [req.customer.customer_id]);
    if (rows.length === 0) return res.status(404).json({ success: false, message: 'Customer tidak ditemukan' });
    res.json({ success: true, message: 'Biodata tersimpan', data: publicCustomer(rows[0]) });
  } catch (error) {
    console.error('Customer update-me error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// GET /api/customer/auth/:provider/url?returnTo=/tiket
const getAuthorizeUrl = async (req, res) => {
  try {
    const provider = normalizeProvider(req.params.provider);
    if (!PROVIDERS.includes(provider)) {
      return res.status(400).json({ success: false, message: 'Provider tidak didukung' });
    }
    if (!isConfigured(provider)) {
      return res.status(503).json({
        success: false,
        code: 'OAUTH_NOT_CONFIGURED',
        message: `Login ${provider} belum dikonfigurasi. Hubungi admin (isi kredensial OAuth di .env).`,
      });
    }
    const state = signState({ provider, returnTo: req.query.returnTo || '/tiket' });
    res.json({ success: true, data: { provider, authorize_url: buildAuthorizeUrl(provider, state), state } });
  } catch (error) {
    console.error('Customer authorize URL error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// GET /api/customer/auth/:provider/callback?code=...&state=...
const oauthCallback = async (req, res) => {
  try {
    const provider = normalizeProvider(req.params.provider);
    if (!PROVIDERS.includes(provider)) {
      return res.status(400).json({ success: false, message: 'Provider tidak didukung' });
    }
    if (req.query.error) {
      const back = `${FRONTEND_URL}/auth/customer/callback?error=${encodeURIComponent(req.query.error_description || req.query.error)}`;
      return res.redirect(302, back);
    }
    let statePayload;
    try {
      statePayload = verifyState(req.query.state, provider);
    } catch (e) {
      return res.status(403).json({ success: false, code: 'INVALID_STATE', message: 'Sesi login tidak valid/kedaluwarsa. Silakan ulangi login.' });
    }
    const { code } = req.query;
    if (!code) return res.status(400).json({ success: false, message: 'Authorization code hilang' });

    let profile;
    try {
      profile = await exchangeCodeForProfile(provider, code);
    } catch (e) {
      console.error(`Customer ${provider} OAuth exchange error:`, e.message);
      return res.status(502).json({ success: false, message: `Gagal memverifikasi akun ${provider}. Silakan coba lagi.` });
    }

    const { customer } = await upsertCustomer(profile);
    const token = mintCustomerToken(customer);
    const back = `${FRONTEND_URL}/auth/customer/callback?token=${encodeURIComponent(token)}&returnTo=${encodeURIComponent(statePayload.returnTo || '/tiket')}`;
    return res.redirect(302, back);
  } catch (error) {
    console.error('Customer OAuth callback error:', error);
    res.status(500).json({ success: false, message: 'Server error saat login' });
  }
};

// GET /api/customer/me (customer auth required)
const getMe = async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM customer WHERE customer_id = ?', [req.customer.customer_id]);
    if (rows.length === 0) return res.status(404).json({ success: false, message: 'Customer tidak ditemukan' });
    res.json({ success: true, data: publicCustomer(rows[0]) });
  } catch (error) {
    console.error('Customer me error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// GET /api/customer/orders (own orders only)
const getMyOrders = async (req, res) => {
  try {
    const [orders] = await pool.query(
      `SELECT o.order_id, o.total_amount, o.order_status, o.payment_method, o.created_at,
              e.event_id, e.event_name, e.event_date, e.venue_name, t.domain_name,
              (SELECT COUNT(*) FROM ticket tk WHERE tk.order_id = o.order_id) as ticket_count
       FROM orders o
       LEFT JOIN event e ON o.event_id = e.event_id
       LEFT JOIN tenant t ON o.tenant_id = t.tenant_id
       WHERE o.customer_id = ?
       ORDER BY o.created_at DESC LIMIT 50`,
      [req.customer.customer_id]
    );
    res.json({ success: true, data: orders });
  } catch (error) {
    console.error('Customer my-orders error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

module.exports = {
  CUSTOMER_JWT_SECRET,
  getAuthorizeUrl,
  oauthCallback,
  getMe,
  updateMe,
  getMyOrders,
  upsertCustomer,
  mintCustomerToken,
};
