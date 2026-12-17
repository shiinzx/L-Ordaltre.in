const express = require('express');
const router = express.Router();
const { verifyToken, requireRole } = require('../middlewares/authMiddleware');
const {
  getDashboardStats,
  getPendingTenants,
  provisionTenant,
  resendApprovalEmail,
  rejectTenant,
  getTenantDetail,
  getAllTenants,
  updateTenantStatus,
  updateTenantPackage,
  getBuyersAudit,
  createTenantAccount,
  resetTenantPassword
} = require('../controllers/adminController');

// All admin routes require SUPER_ADMIN role
router.use(verifyToken, requireRole('SUPER_ADMIN'));

router.get('/stats', getDashboardStats);
router.get('/pending', getPendingTenants);
router.get('/buyers-audit', getBuyersAudit);
router.post('/tenants/create-account', createTenantAccount);
router.post('/tenants/:tenantId/reset-password', resetTenantPassword);
router.post('/tenants/:tenantId/provision', provisionTenant);
router.post('/tenants/:tenantId/resend-approval', resendApprovalEmail);
router.post('/tenants/:tenantId/reject', rejectTenant);
router.get('/tenants/:tenantId', getTenantDetail);
router.get('/tenants', getAllTenants);
router.put('/tenants/:tenantId/status', updateTenantStatus);
router.put('/tenants/:tenantId/package', updateTenantPackage);

module.exports = router;
