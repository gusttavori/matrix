const express = require('express');
const router = express.Router();
const { 
  getMetrics, 
  createNetwork, 
  getAllInstitutions, 
  createInstitution, 
  updateInstitution, 
  toggleInstitutionStatus 
} = require('../controllers/superAdminController');
const { authMiddleware } = require('../middlewares/authMiddleware'); 

// Todas as rotas aqui precisam de autenticação
router.use(authMiddleware);

// Métricas e B2G
router.get('/metrics', getMetrics);
router.post('/networks', createNetwork);

// --- NOVAS ROTAS: GESTÃO DE ESCOLAS (CLIENTES) ---
router.get('/institutions', getAllInstitutions);
router.post('/institutions', createInstitution);
router.put('/institutions/:id', updateInstitution);
router.patch('/institutions/:id/status', toggleInstitutionStatus);

module.exports = router;