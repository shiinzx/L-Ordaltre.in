const jwt = require('jsonwebtoken');
const { CUSTOMER_JWT_SECRET } = require('../controllers/customerAuthController');

/**
 * Customer auth middleware — SEPARATE from EO auth (authMiddleware.js).
 * - Verifies ONLY tokens signed with CUSTOMER_JWT_SECRET.
 * - Requires payload role === 'CUSTOMER' && typ === 'customer'.
 * - EO tokens (TENANT_OWNER / SUPER_ADMIN / STAFF, signed with JWT_SECRET)
 *   fail verification here; customer tokens fail EO verifyToken in prod
 *   (different secret) and fail EO requireRole checks regardless.
 */
const verifyCustomerToken = (req, res, next) => {
  // Customer token travels on x-customer-token (dedicated header) so the
  // global EO axios interceptor (Authorization: Bearer lordaltren-token)
  // can never collide with it. Authorization fallback kept for curl/tests.
  const xToken = req.headers['x-customer-token'];
  const authHeader = req.headers['authorization'] || '';
  const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const token = (typeof xToken === 'string' && xToken.trim()) ? xToken.trim() : bearer;
  if (!token) {
    return res.status(401).json({ success: false, message: 'Login customer diperlukan' });
  }
  try {
    const decoded = jwt.verify(token, CUSTOMER_JWT_SECRET);
    if (!decoded || decoded.role !== 'CUSTOMER' || decoded.typ !== 'customer' || !decoded.customer_id) {
      return res.status(403).json({ success: false, message: 'Token bukan milik customer' });
    }
    req.customer = decoded;
    next();
  } catch (error) {
    return res.status(403).json({ success: false, message: 'Token customer expired atau tidak valid' });
  }
};

/**
 * Middleware: resolveCustomerAuth (OPTIONAL — never rejects).
 * If the buyer attached a valid CUSTOMER JWT (social login), exposes
 * req.customerAuth = { customer_id, ... } so createOrder can stamp
 * orders.customer_id. Guest/legacy checkouts (no token, or EO token)
 * simply continue with req.customerAuth = null.
 */
const resolveCustomerAuth = (req, _res, next) => {
  try {
    const authHeader = req.headers['authorization'] || '';
    // NOTE: the global axios interceptor sends the EO token (lordaltren-token)
    // on every request; the SPA sends the customer token via x-customer-token.
    const token =
      req.headers['x-customer-token'] ||
      (authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null);
    if (!token) {
      req.customerAuth = null;
      return next();
    }
    const jwt = require('jsonwebtoken');
    const { CUSTOMER_JWT_SECRET } = require('../controllers/customerAuthController');
    const decoded = jwt.verify(token, CUSTOMER_JWT_SECRET);
    if (decoded && decoded.role === 'CUSTOMER' && decoded.typ === 'customer' && decoded.customer_id) {
      req.customerAuth = decoded;
    } else {
      req.customerAuth = null;
    }
  } catch {
    req.customerAuth = null; // invalid/expired/EO token → treat as guest
  }
  next();
};

module.exports = { verifyCustomerToken, resolveCustomerAuth };
