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
  resetTenantPassword,
  getAdminHistory
} = require('../controllers/adminController');

const {
  getWaitingRoomConfig,
  updateWaitingRoomConfig
} = require('../controllers/waitingRoomController');

// All admin routes require SUPER_ADMIN role
router.use(verifyToken, requireRole('SUPER_ADMIN'));

router.get('/waiting-room/config', getWaitingRoomConfig);
router.put('/waiting-room/config', updateWaitingRoomConfig);

router.get('/stats', getDashboardStats);
router.get('/pending', getPendingTenants);
router.get('/buyers-audit', getBuyersAudit);
router.get('/history', getAdminHistory);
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
