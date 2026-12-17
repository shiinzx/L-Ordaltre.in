const express = require('express');
const router = express.Router();
const { verifyToken } = require('../middlewares/authMiddleware');
const { requireTenantOwnership } = require('../middlewares/authMiddleware');
const { checkTenantStatus } = require('../middlewares/tenantMiddleware');
const {
  getEvents, createEvent, updateEvent, deleteEvent,
  getTiers, createTier, updateTier, deleteTier,
  getDashboardStats
} = require('../controllers/eventController');

// Event CRUD — ownership enforced: EO can only read/write their own tenant
router.get('/:tenantId', verifyToken, requireTenantOwnership, getEvents);
router.get('/:tenantId/dashboard/stats', verifyToken, requireTenantOwnership, getDashboardStats);
router.post('/:tenantId', verifyToken, requireTenantOwnership, checkTenantStatus, createEvent);
router.put('/:tenantId/:eventId', verifyToken, requireTenantOwnership, checkTenantStatus, updateEvent);
router.delete('/:tenantId/:eventId', verifyToken, requireTenantOwnership, checkTenantStatus, deleteEvent);

// Ticket Tiers
router.get('/:tenantId/:eventId/tiers', verifyToken, requireTenantOwnership, getTiers);
router.post('/:tenantId/:eventId/tiers', verifyToken, requireTenantOwnership, checkTenantStatus, createTier);
router.put('/:tenantId/:eventId/tiers/:tierId', verifyToken, requireTenantOwnership, checkTenantStatus, updateTier);
router.delete('/:tenantId/:eventId/tiers/:tierId', verifyToken, requireTenantOwnership, checkTenantStatus, deleteTier);

module.exports = router;
