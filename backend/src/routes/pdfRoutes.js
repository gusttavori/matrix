const express = require('express');
const router = express.Router();
const pdfController = require('../controllers/pdfController');
const { authMiddleware } = require('../middlewares/authMiddleware');
const { tenantMiddleware } = require('../middlewares/tenantMiddleware');

// Usando os middlewares padrão que você já tem no sistema
router.use(authMiddleware);
router.use(tenantMiddleware);

// Rota para baixar o boletim em PDF de um aluno específico
router.get('/student/:studentId/pdf', pdfController.generateStudentReportCardPDF);

module.exports = router;