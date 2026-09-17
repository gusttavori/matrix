const express = require('express');
const financeController = require('../controllers/financeController');
const { authMiddleware } = require('../middlewares/authMiddleware');
const { requireRole } = require('../middlewares/requireRole');
const { tenantMiddleware } = require('../middlewares/tenantMiddleware');

const router = express.Router();

// Todas as rotas financeiras requerem autenticação e vínculo institucional
router.use(authMiddleware);
router.use(tenantMiddleware);

// Apenas Administradores e Secretários podem acessar e manipular o financeiro
router.use(requireRole('ADMIN', 'SECRETARY'));

// Rotas do Módulo Financeiro
router.get('/summary', financeController.getFinanceSummary);
router.get('/', financeController.getAllInvoices);
router.post('/', financeController.createInvoice);
router.post('/bulk', financeController.createBulkInvoices);
router.patch('/:id/pay', financeController.registerPayment);
router.patch('/:id/cancel', financeController.cancelInvoice);
router.delete('/:id', financeController.deleteInvoice);

module.exports = router;