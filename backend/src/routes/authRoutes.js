const express = require('express');
const { rateLimit, ipKeyGenerator } = require('express-rate-limit');
const { successResponse } = require('../utils/apiResponse');
const { AppError } = require('../utils/AppError');
const {
  loginSchema,
  registerSchema,
  changeFirstPasswordSchema,
  verifyStudentFirstAccessSchema,
  completeStudentFirstAccessSchema
} = require('../schemas/authSchemas');
const authController = require('../controllers/authController');
const { authMiddleware } = require('../middlewares/authMiddleware');

const router = express.Router();

const buildAuthLimiter = ({ windowMs, max, message, getIdentifier }) =>
  rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => {
      const ipKey = ipKeyGenerator(req.ip || '');
      if (!getIdentifier) return ipKey;
      const ident = String(getIdentifier(req) || '').trim().toLowerCase();
      return ident ? `${ipKey}:${ident}` : ipKey;
    },
    message: { success: false, message }
  });

const buildIdentifierOnlyLimiter = ({ windowMs, max, message, getIdentifier }) =>
  rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => {
      const ident = String(getIdentifier(req) || '').trim().toLowerCase();
      return ident ? `ident:${ident}` : ipKeyGenerator(req.ip || '');
    },
    message: { success: false, message }
  });

const loginIpLimiter = buildAuthLimiter({
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: 'Muitas tentativas de login a partir deste IP. Tente novamente em 15 minutos.'
});

const loginIdentLimiter = buildAuthLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: 'Muitas tentativas de login para esta conta. Tente novamente em 15 minutos.',
  getIdentifier: (req) => req.body?.email
});

const registerIpLimiter = buildAuthLimiter({
  windowMs: 60 * 60 * 1000,
  max: 8,
  message: 'Limite de cadastros de instituições atingido para este IP. Tente novamente mais tarde.'
});

const verifyIpLimiter = buildAuthLimiter({
  windowMs: 15 * 60 * 1000,
  max: 15,
  message: 'Muitas tentativas de verificação. Aguarde 15 minutos e tente novamente.'
});

const verifyIdentLimiter = buildIdentifierOnlyLimiter({
  windowMs: 15 * 60 * 1000,
  max: 8,
  message: 'Muitas tentativas de verificação para este aluno. Aguarde 15 minutos e tente novamente.',
  getIdentifier: (req) => req.body?.identifier
});

const completeIpLimiter = buildAuthLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: 'Muitas tentativas de ativação. Aguarde 15 minutos e tente novamente.'
});

router.post('/login', loginIpLimiter, loginIdentLimiter, async (req, res, next) => {
  try {
    const validated = loginSchema.parse(req.body);
    const data = await authController.login(validated.email, validated.password);
    return successResponse(res, data, 'Login realizado com sucesso.');
  } catch (error) {
    next(error);
  }
});

router.post('/register', registerIpLimiter, async (req, res, next) => {
  try {
    const validated = registerSchema.parse(req.body);
    const data = await authController.register(validated);
    return successResponse(res, data, 'Instituição criada com sucesso.', 201);
  } catch (error) {
    next(error);
  }
});

// Retorna dados da sessão atual (permitido mesmo com forcePasswordChange = true)
router.get('/me', authMiddleware, async (req, res, next) => {
  try {
    const userId = req.user?.id || req.userId;
    if (!userId) throw new AppError('Sessão inválida.', 401);
    const data = await authController.getMe(userId);
    return successResponse(res, data, 'Sessão validada.');
  } catch (error) {
    next(error);
  }
});

// Rota para Escola/Professor trocar senha provisória (exige JWT)
router.post('/change-first-password', authMiddleware, completeIpLimiter, async (req, res, next) => {
  try {
    const userId = req.user?.id || req.userId;
    if (!userId) throw new AppError('Sessão inválida.', 401);
    const validated = changeFirstPasswordSchema.parse(req.body);
    await authController.changeFirstPassword(userId, validated.newPassword);
    return successResponse(res, null, 'Senha atualizada com sucesso. Refaça o login.');
  } catch (error) {
    next(error);
  }
});

// Etapa 1 (Aluno): Valida Matrícula/CPF + Data de Nascimento + Nome da Mãe e revela o e-mail
router.post('/student-first-access/verify', verifyIpLimiter, verifyIdentLimiter, async (req, res, next) => {
  try {
    const validated = verifyStudentFirstAccessSchema.parse(req.body);
    const data = await authController.verifyStudentFirstAccess(validated);
    return successResponse(res, data, 'Dados confirmados com sucesso.');
  } catch (error) {
    next(error);
  }
});

// Etapa 2 (Aluno): Define a senha pessoal usando o verificationToken e já retorna a sessão autenticada
router.post('/student-first-access/complete', completeIpLimiter, async (req, res, next) => {
  try {
    const validated = completeStudentFirstAccessSchema.parse(req.body);
    const data = await authController.completeStudentFirstAccess(
      validated.verificationToken,
      validated.newPassword
    );
    return successResponse(res, data, 'Senha cadastrada e acesso liberado com sucesso.');
  } catch (error) {
    next(error);
  }
});

module.exports = router;