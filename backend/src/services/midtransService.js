const crypto = require('crypto');

const getMidtransConfig = (overrides = {}) => {
  const serverKey = (overrides.serverKey ?? process.env.MIDTRANS_SERVER_KEY ?? '').trim();
  const clientKey = (overrides.clientKey ?? process.env.MIDTRANS_CLIENT_KEY ?? '').trim();
  const isProduction =
    overrides.isProduction !== undefined
      ? Boolean(overrides.isProduction)
      : String(process.env.MIDTRANS_IS_PRODUCTION || 'false').toLowerCase() === 'true';

  const snapBaseUrl = isProduction
    ? 'https://app.midtrans.com'
    : 'https://app.sandbox.midtrans.com';
  const apiBaseUrl = isProduction
    ? 'https://api.midtrans.com'
    : 'https://api.sandbox.midtrans.com';
  const snapJsUrl = `${snapBaseUrl}/snap/snap.js`;

  return {
    serverKey,
    clientKey,
    isProduction,
    snapBaseUrl,
    apiBaseUrl,
    snapJsUrl,
  };
};

const isMidtransConfigured = (overrides = {}) => {
  const { serverKey, clientKey } = getMidtransConfig(overrides);
  if (!serverKey || !clientKey) return false;
  if (serverKey.includes('sample') || serverKey.startsWith('YOUR_')) return false;
  if (clientKey.includes('sample') || clientKey.startsWith('YOUR_')) return false;
  return true;
};

const buildAuthHeader = (serverKey) => {
  const encoded = Buffer.from(`${serverKey}:`).toString('base64');
  return `Basic ${encoded}`;
};

/**
 * Create a Midtrans Snap Transaction
 */
const createSnapTransaction = async ({
  orderId,
  grossAmount,
  customer = {},
  itemDetails = [],
  overrides = {},
}) => {
  const cfg = getMidtransConfig(overrides);
  if (!isMidtransConfigured(overrides)) {
    throw new Error('Midtrans Server Key / Client Key belum dikonfigurasi di .env');
  }

  const frontendUrl = (process.env.FRONTEND_URL || 'http://localhost:5173').replace(/\/+$/, '');
  const payload = {
    transaction_details: {
      order_id: String(orderId),
      gross_amount: Math.round(Number(grossAmount) || 0),
    },
    customer_details: {
      first_name: customer.name || 'Pembeli Tiket',
      email: customer.email || undefined,
      phone: customer.phone || undefined,
    },
    callbacks: {
      finish: `${frontendUrl}/payment-finish?order_id=${encodeURIComponent(orderId)}`,
    },
    ...(itemDetails.length > 0 ? { item_details: itemDetails } : {}),
  };

  const response = await fetch(`${cfg.snapBaseUrl}/snap/v1/transactions`, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      Authorization: buildAuthHeader(cfg.serverKey),
    },
    body: JSON.stringify(payload),
  });

  const data = await response.json();
  if (!response.ok || !data.token) {
    const errMsg =
      (Array.isArray(data.error_messages) && data.error_messages.join(', ')) ||
      data.status_message ||
      'Gagal membuat transaksi Midtrans Snap';
    throw new Error(errMsg);
  }

  return {
    provider: 'MIDTRANS',
    mode: 'MIDTRANS_SNAP',
    is_production: cfg.isProduction,
    client_key: cfg.clientKey,
    snap_token: data.token,
    snap_js_url: cfg.snapJsUrl,
    checkout_url: data.redirect_url,
    payment_gateway_ref: String(orderId),
  };
};

/**
 * Query live transaction status from Midtrans Core API
 * Allows automatic payment verification even on localhost (without public webhook URL)
 */
const getTransactionStatus = async (orderId, overrides = {}) => {
  const cfg = getMidtransConfig(overrides);
  if (!isMidtransConfigured(overrides)) return null;

  const response = await fetch(
    `${cfg.apiBaseUrl}/v2/${encodeURIComponent(orderId)}/status`,
    {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        Authorization: buildAuthHeader(cfg.serverKey),
      },
    }
  );

  if (response.status === 404) return null;
  if (response.status === 403) return { accessDenied: true, status_code: '403' };
  const data = await response.json();
  if (!response.ok) return null;
  return data;
};

/**
 * Verify Midtrans Webhook SHA-512 Signature
 * SHA512(order_id + status_code + gross_amount + serverKey)
 */
const verifyWebhookSignature = ({
  order_id,
  status_code,
  gross_amount,
  signature_key,
  overrides = {},
}) => {
  const { serverKey } = getMidtransConfig(overrides);
  if (!serverKey || !signature_key) return false;
  const raw = `${order_id}${status_code}${gross_amount}${serverKey}`;
  const expected = crypto.createHash('sha512').update(raw).digest('hex');
  return expected === String(signature_key).toLowerCase();
};

/**
 * Map Midtrans transaction_status + fraud_status to internal order status
 */
const mapMidtransStatus = (transactionStatus, fraudStatus) => {
  const st = String(transactionStatus || '').toLowerCase();
  const fr = String(fraudStatus || '').toLowerCase();
  if (st === 'settlement') return 'PAID';
  if (st === 'capture') {
    if (!fr || fr === 'accept') return 'PAID';
    return 'PENDING';
  }
  if (st === 'pending') return 'PENDING';
  if (['deny', 'cancel', 'expire', 'failure'].includes(st)) return 'EXPIRED';
  return 'PENDING';
};

module.exports = {
  getMidtransConfig,
  isMidtransConfigured,
  createSnapTransaction,
  getTransactionStatus,
  verifyWebhookSignature,
  mapMidtransStatus,
};
