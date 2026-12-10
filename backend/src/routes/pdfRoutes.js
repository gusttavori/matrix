const express = require('express');
const router = express.Router();
const pdfController = require('../controllers/pdfController');
const { AppError } = require('../utils/AppError');
const { authMiddleware } = require('../middlewares/authMiddleware');
const { tenantMiddleware } = require('../middlewares/tenantMiddleware');
const { requireRole } = require('../middlewares/requireRole');

const validateStudentIdParam = (req, res, next) => {
  const parsed = parseInt(req.params.studentId, 10);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    return next(new AppError('ID do aluno inválido.', 400));
  }
  req.params.studentId = String(parsed);
  return next();
};

router.use(authMiddleware);
router.use(tenantMiddleware);
router.use(requireRole('ADMIN', 'SECRETARY', 'TEACHER', 'STUDENT'));

// Rota para baixar o boletim oficial em PDF de um aluno específico
router.get('/student/:studentId/pdf', validateStudentIdParam, pdfController.generateStudentReportCardPDF);

module.exports = router;