const express = require('express');
const router = express.Router();
const { verifyToken } = require('../middlewares/authMiddleware');
const { requireTenantOwnership } = require('../middlewares/authMiddleware');
const {
  getStaffList, createStaff, deleteStaff,
  checkinTicket, syncOfflineCheckins,
  getStaffProfile, getStaffCheckins, getStaffStats, getStaffEvents,
  getStaffAttendance, markStaffAttendance
} = require('../controllers/staffController');

// Staff mobile app endpoints (JWT auth required — staff token)
router.get('/profile', verifyToken, getStaffProfile);
router.get('/checkins', verifyToken, getStaffCheckins);
router.get('/stats', verifyToken, getStaffStats);
router.get('/events', verifyToken, getStaffEvents);

// Check-in operations
router.post('/checkin', verifyToken, checkinTicket);
router.post('/sync', verifyToken, syncOfflineCheckins);

// Tenant-scoped staff management (EO dashboard) — ownership enforced
router.get('/:tenantId', verifyToken, requireTenantOwnership, getStaffList);
router.post('/:tenantId', verifyToken, requireTenantOwnership, createStaff);
// Attendance must be registered BEFORE /:tenantId/:staffId (else 'attendance' matches :staffId)
router.get('/:tenantId/attendance', verifyToken, requireTenantOwnership, getStaffAttendance);
router.post('/:tenantId/attendance', verifyToken, requireTenantOwnership, markStaffAttendance);
router.delete('/:tenantId/:staffId', verifyToken, requireTenantOwnership, deleteStaff);

module.exports = router;
