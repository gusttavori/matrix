const express = require('express');
const {
  getDashboardData,
  getInstitutionDeepDetails,
  createNetworkSchool
} = require('../controllers/networkController');
const { AppError } = require('../utils/AppError');
const { authMiddleware } = require('../middlewares/authMiddleware');
const { networkMiddleware } = require('../middlewares/networkMiddleware');

const router = express.Router();

const validateInstitutionIdParam = (req, res, next) => {
  const parsed = parseInt(req.params.institutionId, 10);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    return next(new AppError('ID da instituição inválido.', 400));
  }
  req.params.institutionId = String(parsed);
  return next();
};

router.use(authMiddleware);
router.use(networkMiddleware);

router.get('/dashboard', getDashboardData);
router.get(
  '/institutions/:institutionId/details',
  validateInstitutionIdParam,
  getInstitutionDeepDetails
);
router.post('/institutions', createNetworkSchool);

module.exports = router;