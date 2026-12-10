const express = require('express');
const { z } = require('zod');
const { successResponse } = require('../utils/apiResponse');
const { AppError } = require('../utils/AppError');
const institutionController = require('../controllers/institutionController');
const { authMiddleware } = require('../middlewares/authMiddleware');
const { requireRole } = require('../middlewares/requireRole');
const { tenantMiddleware } = require('../middlewares/tenantMiddleware');

const router = express.Router();

router.use(authMiddleware);
router.use(tenantMiddleware);

const updateSchema = z.object({
  name: z.string().min(3, 'O nome deve ter no mínimo 3 caracteres.').optional(),
  tradeName: z.string().min(3, 'O nome fantasia deve ter no mínimo 3 caracteres.').optional(),
  phone: z.string().optional(),
  address: z.string().optional(),
  city: z.string().optional(),
  state: z.string().max(2).optional()
});

// Resumo gerencial restrito à gestão escolar
router.get(
  '/dashboard-summary',
  requireRole('ADMIN', 'SECRETARY'),
  institutionController.getDashboardSummary
);

// Dados da própria instituição para usuários autenticados do tenant
router.get('/me', async (req, res, next) => {
  try {
    const data = await institutionController.getMyInstitution(req.institutionId);
    return successResponse(res, data, 'Instituição recuperada com sucesso.');
  } catch (error) {
    next(error);
  }
});

router.get('/academic-settings', institutionController.getAcademicSettings);
router.get('/academic-periods', institutionController.getAcademicPeriods);

// Fechamento/reabertura de período e parâmetros acadêmicos restritos ao Diretor (ADMIN)
router.patch(
  '/academic-periods/:periodId/status',
  requireRole('ADMIN'),
  (req, res, next) => {
    const periodId = parseInt(req.params.periodId, 10);
    if (!Number.isInteger(periodId) || periodId <= 0) {
      return next(new AppError('ID do período acadêmico inválido.', 400));
    }
    return next();
  },
  institutionController.togglePeriodStatus
);

router.put(
  '/academic-settings',
  requireRole('ADMIN'),
  institutionController.updateAcademicSettings
);

// Apenas ADMIN pode atualizar dados cadastrais da instituição
router.put('/', requireRole('ADMIN'), async (req, res, next) => {
  try {
    const validated = updateSchema.parse(req.body);
    const data = await institutionController.updateInstitution(req.institutionId, validated);
    return successResponse(res, data, 'Instituição atualizada com sucesso.');
  } catch (error) {
    next(error);
  }
});

module.exports = router;