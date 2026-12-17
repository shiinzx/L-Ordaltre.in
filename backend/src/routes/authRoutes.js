const express = require('express');
const router = express.Router();
const {
  unifiedLogin,
  onboardTenant,
  tenantLogin,
  adminLogin,
  staffLogin
} = require('../controllers/authController');

// Unified Login Endpoint (Auto-detects Super Admin vs Tenant EO)
router.post('/login', unifiedLogin);

// Public Onboarding (Budi ONLY fills name, email, whatsapp, package, duration)
router.post('/onboard', onboardTenant);
router.post('/tenant/register', onboardTenant); // Alias for backwards compatibility

// Specific role logins
router.post('/tenant/login', tenantLogin);
router.post('/admin/login', adminLogin);
router.post('/staff/login', staffLogin);

module.exports = router;
