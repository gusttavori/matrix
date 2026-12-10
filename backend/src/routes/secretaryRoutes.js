const express = require('express');
const router = express.Router();
const secretaryController = require('../controllers/secretaryController');
const { AppError } = require('../utils/AppError');
const { authMiddleware } = require('../middlewares/authMiddleware');
const { tenantMiddleware } = require('../middlewares/tenantMiddleware');
const { requireRole } = require('../middlewares/requireRole');

const validateSecretaryIdParam = (req, res, next) => {
  const parsed = parseInt(req.params.id, 10);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    return next(new AppError('ID do secretário inválido.', 400));
  }
  req.params.id = String(parsed);
  return next();
};

router.use(authMiddleware);
router.use(tenantMiddleware);
router.use(requireRole('ADMIN'));

// Rotas principais (Listar e Criar)
router.route('/')
  .get(secretaryController.getSecretaries)
  .post(secretaryController.createSecretary);

// Rotas com ID (Atualizar e Deletar)
router.route('/:id')
  .put(validateSecretaryIdParam, secretaryController.updateSecretary)
  .delete(validateSecretaryIdParam, secretaryController.deleteSecretary);

module.exports = router;