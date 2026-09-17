const express = require('express');
const router = express.Router();
const secretaryController = require('../controllers/secretaryController');
const jwt = require('jsonwebtoken');
const { AppError } = require('../utils/AppError');

// 1. Middleware de Autenticação (Garante que o usuário está logado)
const protect = (req, res, next) => {
  try {
    let token = req.headers.authorization;
    if (!token || !token.startsWith('Bearer ')) throw new AppError('Não autorizado', 401);
    
    const decoded = jwt.verify(token.split(' ')[1], process.env.JWT_SECRET);
    req.user = decoded;
    req.institutionId = decoded.institutionId;
    next();
  } catch (error) { 
    next(new AppError('Sessão inválida', 401)); 
  }
};

// 2. Middleware de Permissão (Garante que APENAS o Diretor acesse)
const restrictToAdmin = (req, res, next) => {
  if (!req.user || req.user.role !== 'ADMIN') {
    return next(new AppError('Acesso negado: Exclusivo para a direção.', 403));
  }
  next();
};

// Aplica as proteções em todas as rotas de secretaria abaixo
router.use(protect);
router.use(restrictToAdmin);

// Rotas principais (Listar e Criar)
router.route('/')
  .get(secretaryController.getSecretaries)
  .post(secretaryController.createSecretary);

// Rotas com ID (Atualizar e Deletar)
router.route('/:id')
  .put(secretaryController.updateSecretary)
  .delete(secretaryController.deleteSecretary);

module.exports = router;