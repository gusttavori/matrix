const { AppError } = require('../utils/AppError');

/**
 * Middleware factory que verifica se o usuário autenticado possui uma das roles permitidas.
 * Suporta argumentos variados ou array: requireRole('ADMIN', 'SECRETARY') ou requireRole(['ADMIN'])
 */
function requireRole(...allowedRoles) {
  const roles = allowedRoles.flat();

  return (req, res, next) => {
    const currentRole = req.userRole || req.user?.role;

    if (!currentRole) {
      return next(new AppError('Usuário não autenticado.', 401));
    }

    if (!roles.includes(currentRole)) {
      return next(new AppError('Você não tem permissão para acessar este recurso.', 403));
    }

    return next();
  };
}

module.exports = { requireRole };