const express = require('express');
const router = express.Router();
const { verifyCustomerToken } = require('../middlewares/customerAuthMiddleware');
const {
  getAuthorizeUrl,
  oauthCallback,
  getMe,
  updateMe,
  getMyOrders,
} = require('../controllers/customerAuthController');

// Public: start OAuth flow (returns official provider authorize URL + signed state)
router.get('/auth/:provider/url', getAuthorizeUrl);

// Public: OAuth callback (validates state, exchanges code server-side, redirects to SPA)
router.get('/auth/:provider/callback', oauthCallback);

// Customer-scoped (own data only)
router.get('/me', verifyCustomerToken, getMe);
router.patch('/me', verifyCustomerToken, updateMe);
router.get('/orders', verifyCustomerToken, getMyOrders);

module.exports = router;
