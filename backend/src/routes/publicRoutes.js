const express = require('express');
const router = express.Router();
const {
  getActiveEvents, getCategories, getTenantByDomain,
  calculatePackagePricing, checkDomainAvailability, getPackages,
  getPublicEventById, getPublicEventTiers, getPublicTicketByQrHash
} = require('../controllers/publicController');

// Public routes (no auth required)
router.get('/events/active', getActiveEvents);
router.get('/events/categories', getCategories);
router.get('/events/:eventId/tiers', getPublicEventTiers);
router.get('/events/:eventId', getPublicEventById);
router.get('/packages', getPackages);
router.get('/tenant/:domain', getTenantByDomain);
router.get('/ticket/:qrCodeHash', getPublicTicketByQrHash);
router.post('/calculate-pricing', calculatePackagePricing);
router.post('/tenant/check-domain', checkDomainAvailability);

module.exports = router;
