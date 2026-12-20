const express = require('express');
const router = express.Router();
const { verifyToken } = require('../middlewares/authMiddleware');
const { requireTenantOwnership } = require('../middlewares/authMiddleware');
const { resolveCustomerAuth } = require('../middlewares/customerAuthMiddleware');
const { checkTenantStatus } = require('../middlewares/tenantMiddleware');
const {
  createOrder,
  processPaymentWebhook,
  requestRefund,
  getTicketDetails,
  getPublicOrderStatus,
  getOrders,
  getUserOrders,
  getTenantCustomers,
  resendTicketEmail
} = require('../controllers/orderController');

// Refund request (must be before /:tenantId)
router.post('/refund', requestRefund);

// Public order status for buyer polling (must be before /:tenantId)
router.get('/status/:orderId', getPublicOrderStatus);

// Ticket detail with QR hash (must be before /:tenantId)
router.get('/ticket/:ticketId', getTicketDetails);

// Webhook (unauthenticated - called by Midtrans or payment gateway)
router.post('/webhook/payment', processPaymentWebhook);
router.post('/webhook/midtrans', processPaymentWebhook);

// Buyer orders
router.get('/user/:userId', verifyToken, getUserOrders);

// Tenant customers / attendees list (protected, ownership enforced)
router.get('/customers/:tenantId', verifyToken, requireTenantOwnership, getTenantCustomers);

// Order creation - requires active tenant status (checks deposit for PACKAGE_1)
// resolveCustomerAuth is OPTIONAL: attaches customer_id when buyer used social login,
// guest checkout keeps working with customer_id = NULL.
router.post('/:tenantId', resolveCustomerAuth, checkTenantStatus, createOrder);

// Tenant orders listing (protected, ownership enforced)
router.get('/:tenantId', verifyToken, requireTenantOwnership, getOrders);
// Resend ticket email endpoint (public)
router.post('/resend-email', resendTicketEmail);


module.exports = router;
