const jwt = require('jsonwebtoken');
require('dotenv').config();

// Verify JWT token for authenticated routes
const verifyToken = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  if (!authHeader) {
    return res.status(401).json({ success: false, message: 'Token tidak ditemukan' });
  }

  const token = authHeader.split(' ')[1];
  if (!token) {
    return res.status(401).json({ success: false, message: 'Format token tidak valid' });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = decoded;
    next();
  } catch (error) {
    return res.status(403).json({ success: false, message: 'Token expired atau tidak valid' });
  }
};

// Role-based access
const requireRole = (...roles) => {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ success: false, message: 'Akses ditolak' });
    }
    next();
  };
};

// Tenant ownership guard — EO (TENANT_OWNER) may only access their own tenant.
// SUPER_ADMIN bypasses. Attach after verifyToken on every :tenantId route.
// Without this, any logged-in EO can read EO B's events/orders/customers/staff
// by swapping the :tenantId param (JWT stays valid).
const requireTenantOwnership = (req, res, next) => {
  try {
    if (!req.user) {
      return res.status(401).json({ success: false, message: 'Token tidak ditemukan' });
    }
    if (req.user.role === 'SUPER_ADMIN') return next();
    const targetTenantId = req.params.tenantId;
    const ownTenantId = req.user.tenant_id || req.user.id;
    if (targetTenantId && targetTenantId !== ownTenantId) {
      return res.status(403).json({
        success: false,
        code: 'TENANT_FORBIDDEN',
        message: 'Akses ditolak: data milik tenant lain.'
      });
    }
    next();
  } catch (error) {
    return res.status(403).json({ success: false, message: 'Akses ditolak' });
  }
};

module.exports = { verifyToken, requireRole, requireTenantOwnership };
