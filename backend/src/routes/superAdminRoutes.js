const express = require('express');
const router = express.Router();
const {
  getMetrics,
  getAllNetworks,
  createNetwork,
  toggleNetworkStatus,
  getAllInstitutions,
  createInstitution,
  updateInstitution,
  toggleInstitutionStatus
} = require('../controllers/superAdminController');
const { authMiddleware } = require('../middlewares/authMiddleware');

// Todas as rotas exigem autenticação
router.use(authMiddleware);

// Métricas e Gestão de Redes (B2G)
router.get('/metrics', getMetrics);
router.get('/networks', getAllNetworks);
router.post('/networks', createNetwork);
router.patch('/networks/:id/status', toggleNetworkStatus);

// Gestão de Escolas (Clientes)
router.get('/institutions', getAllInstitutions);
router.post('/institutions', createInstitution);
router.put('/institutions/:id', updateInstitution);
router.patch('/institutions/:id/status', toggleInstitutionStatus);

module.exports = router;