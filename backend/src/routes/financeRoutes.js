const express = require('express');
const { z } = require('zod');
const financeController = require('../controllers/financeController');
const { authMiddleware } = require('../middlewares/authMiddleware');
const { requireRole } = require('../middlewares/requireRole');
const { tenantMiddleware } = require('../middlewares/tenantMiddleware');
const { AppError } = require('../utils/AppError');

const router = express.Router();

router.use(authMiddleware);
router.use(tenantMiddleware);
router.use(requireRole('ADMIN', 'SECRETARY'));

const validateIdParam = (req, res, next) => {
  const id = parseInt(req.params.id, 10);
  if (!Number.isInteger(id) || id <= 0) {
    return next(new AppError('ID da fatura inválido.', 400));
  }
  req.params.id = String(id);
  return next();
};

const createInvoiceSchema = z
  .object({
    studentId: z.coerce.number().int().positive('Aluno inválido.'),
    description: z.string().trim().min(2, 'A descrição é obrigatória.').max(200).optional(),
    amount: z.coerce.number().positive('O valor deve ser maior que zero.').max(1000000),
    discount: z.coerce.number().min(0, 'O desconto não pode ser negativo.').optional(),
    dueDate: z.string().refine((val) => !Number.isNaN(Date.parse(val)), 'Data de vencimento inválida.'),
    paymentMethod: z.string().trim().max(50).nullable().optional()
  })
  .passthrough()
  .refine((data) => data.discount === undefined || data.discount <= data.amount, {
    message: 'O desconto não pode ser maior que o valor da cobrança.',
    path: ['discount']
  });

const bulkInvoiceSchema = z
  .object({
    classId: z.coerce.number().int().positive('Turma inválida.').optional(),
    studentIds: z.array(z.coerce.number().int().positive()).optional(),
    description: z.string().trim().min(2, 'A descrição é obrigatória.').max(200).optional(),
    amount: z.coerce.number().positive('O valor deve ser maior que zero.').max(1000000),
    discount: z.coerce.number().min(0, 'O desconto não pode ser negativo.').optional(),
    dueDate: z.string().refine((val) => !Number.isNaN(Date.parse(val)), 'Data de vencimento inválida.')
  })
  .passthrough()
  .refine((data) => data.discount === undefined || data.discount <= data.amount, {
    message: 'O desconto não pode ser maior que o valor da cobrança.',
    path: ['discount']
  });

const registerPaymentSchema = z
  .object({
    paymentMethod: z.string().trim().min(2, 'Forma de pagamento inválida.').max(50).optional(),
    paidAt: z
      .string()
      .refine((val) => !Number.isNaN(Date.parse(val)), 'Data de pagamento inválida.')
      .optional(),
    discount: z.coerce.number().min(0, 'O desconto não pode ser negativo.').optional()
  })
  .passthrough();

const validateBody = (schema) => (req, res, next) => {
  try {
    req.body = schema.parse(req.body);
    return next();
  } catch (error) {
    return next(error);
  }
};

router.get('/summary', financeController.getFinanceSummary);
router.get('/', financeController.getAllInvoices);
router.post('/', validateBody(createInvoiceSchema), financeController.createInvoice);
router.post('/bulk', validateBody(bulkInvoiceSchema), financeController.createBulkInvoices);
router.patch('/:id/pay', validateIdParam, validateBody(registerPaymentSchema), financeController.registerPayment);
router.patch('/:id/cancel', validateIdParam, financeController.cancelInvoice);
router.delete('/:id', validateIdParam, financeController.deleteInvoice);

module.exports = router;