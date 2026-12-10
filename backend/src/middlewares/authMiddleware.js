const jwt = require('jsonwebtoken');
const prisma = require('../utils/prisma');
const { AppError } = require('../utils/AppError');

async function authMiddleware(req, res, next) {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new AppError('Token não fornecido.', 401);
    }

    if (!process.env.JWT_SECRET) {
      throw new AppError('Configuração de segurança ausente no servidor (JWT_SECRET).', 500);
    }

    const token = authHeader.split(' ')[1];
    if (!token) {
      throw new AppError('Token malformado.', 401);
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const decodedUserId = parseInt(decoded.userId || decoded.id, 10);

    if (!Number.isInteger(decodedUserId) || decodedUserId <= 0) {
      throw new AppError('Token inválido.', 401);
    }

    // Busca apenas os campos necessários no banco (nunca carrega o hash de senha)
    const user = await prisma.user.findUnique({
      where: { id: decodedUserId },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        active: true,
        forcePasswordChange: true,
        permissions: true,
        institutionId: true,
        networkId: true,
        institution: { select: { active: true } },
        network: { select: { active: true } }
      }
    });

    if (!user) {
      throw new AppError('Usuário não encontrado.', 401);
    }

    if (!user.active) {
      throw new AppError('Usuário desativado.', 403);
    }

    if (user.role !== 'SUPER_ADMIN' && user.institution && !user.institution.active) {
      throw new AppError('Instituição inativa. Entre em contato com o suporte.', 403);
    }

    if (user.role === 'NETWORK_ADMIN' && user.network && !user.network.active) {
      throw new AppError('Rede de ensino inativa. Entre em contato com o suporte.', 403);
    }

    if (user.forcePasswordChange) {
      const requestPath = (req.originalUrl || req.url || '').split('?')[0].replace(/\/+$/, '');
      const isAllowedRoute =
        (req.method === 'POST' && requestPath === '/api/auth/change-first-password') ||
        (req.method === 'GET' && requestPath === '/api/auth/me');

      if (!isAllowedRoute) {
        return res.status(403).json({
          success: false,
          code: 'FORCE_PASSWORD_CHANGE',
          message: 'Troca de senha obrigatória antes de acessar o sistema.'
        });
      }
    }

    // Injeta contexto confiável do banco na requisição
    req.userId = user.id;
    req.institutionId = user.institutionId;
    req.networkId = user.networkId;
    req.userRole = user.role;
    req.userName = user.name;
    req.forcePasswordChange = user.forcePasswordChange;
    req.user = {
      id: user.id,
      userId: user.id,
      institutionId: user.institutionId,
      networkId: user.networkId,
      role: user.role,
      name: user.name,
      email: user.email,
      permissions: user.permissions,
      forcePasswordChange: user.forcePasswordChange
    };

    return next();
  } catch (error) {
    if (error.isOperational || error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') {
      return next(error);
    }
    return next(error);
  }
}

module.exports = { authMiddleware };