const express = require('express');
const router = express.Router();
const { verifyToken, requireTenantOwnership } = require('../middlewares/authMiddleware');
const { getTenantProfile, updateSettings, updatePaymentConfig, topupDeposit, getDepositLog, getInvoices, changePassword } = require('../controllers/tenantController');

router.get('/:tenantId/profile', verifyToken, requireTenantOwnership, getTenantProfile);
router.put('/:tenantId/settings', verifyToken, requireTenantOwnership, updateSettings);
router.put('/:tenantId/password', verifyToken, requireTenantOwnership, changePassword);
router.put('/:tenantId/payment-config', verifyToken, requireTenantOwnership, updatePaymentConfig);
router.post('/:tenantId/topup', verifyToken, requireTenantOwnership, topupDeposit);
router.get('/:tenantId/deposit-log', verifyToken, requireTenantOwnership, getDepositLog);
router.get('/:tenantId/invoices', verifyToken, requireTenantOwnership, getInvoices);

module.exports = router;
