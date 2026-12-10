const express = require('express');
const path = require('path');
const multer = require('multer');
const { successResponse } = require('../utils/apiResponse');
const { AppError } = require('../utils/AppError');
const studentController = require('../controllers/studentController');
const occurrenceController = require('../controllers/occurrenceController');
const { createStudentSchema, updateStudentSchema } = require('../schemas/adminSchemas');
const { authMiddleware } = require('../middlewares/authMiddleware');
const { requireRole } = require('../middlewares/requireRole');
const { tenantMiddleware } = require('../middlewares/tenantMiddleware');

const router = express.Router();

const ALLOWED_EXTENSIONS = new Set(['.xlsx', '.xls', '.csv']);
const ALLOWED_MIMETYPES = new Set([
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-excel',
  'text/csv',
  'application/csv',
  'application/octet-stream'
]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024, // 5 MB
    files: 1
  },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext) || !ALLOWED_MIMETYPES.has(file.mimetype)) {
      return cb(new AppError('Formato inválido. Envie apenas planilhas .xlsx, .xls ou .csv.', 400));
    }
    return cb(null, true);
  }
});

const handleSpreadsheetUpload = (req, res, next) => {
  upload.single('file')(req, res, (err) => {
    if (!err) return next();

    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return next(new AppError('A planilha excede o tamanho máximo permitido de 5 MB.', 400));
      }
      return next(new AppError(`Erro no upload do arquivo: ${err.message}`, 400));
    }

    return next(err);
  });
};

const validateIdParam = (paramName) => (req, res, next) => {
  const parsed = parseInt(req.params[paramName], 10);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    return next(new AppError(`Parâmetro '${paramName}' inválido.`, 400));
  }
  req.params[paramName] = String(parsed);
  return next();
};

router.use(authMiddleware);
router.use(tenantMiddleware);
router.use(requireRole('ADMIN', 'SECRETARY'));

// Rota de importação em lote (deve preceder /:id)
router.post('/import', handleSpreadsheetUpload, studentController.importStudents);

// Ocorrências pedagógicas/disciplinares do aluno
router.post('/:studentId/occurrences', validateIdParam('studentId'), occurrenceController.createOccurrence);
router.get('/:studentId/occurrences', validateIdParam('studentId'), occurrenceController.getStudentOccurrences);

// CRUD de Alunos
router.get('/', async (req, res, next) => {
  try {
    const data = await studentController.getAll(req.institutionId);
    return successResponse(res, data);
  } catch (error) {
    next(error);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const validated = createStudentSchema.parse(req.body);
    const data = await studentController.create(req.institutionId, validated);
    return successResponse(res, data, 'Aluno criado com sucesso', 201);
  } catch (error) {
    next(error);
  }
});

router.put('/:id', validateIdParam('id'), async (req, res, next) => {
  try {
    const validated = updateStudentSchema.parse(req.body);
    const data = await studentController.update(req.institutionId, req.params.id, validated);
    return successResponse(res, data, 'Aluno atualizado com sucesso');
  } catch (error) {
    next(error);
  }
});

router.delete('/:id', validateIdParam('id'), async (req, res, next) => {
  try {
    await studentController.remove(req.institutionId, req.params.id);
    return successResponse(res, null, 'Aluno excluído com sucesso');
  } catch (error) {
    next(error);
  }
});

module.exports = router;