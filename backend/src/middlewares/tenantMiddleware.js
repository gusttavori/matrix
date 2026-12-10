const { AppError } = require('../utils/AppError');

/**
 * Middleware que garante isolamento multi-tenant.
 * Valida req.institutionId (injetado pelo authMiddleware a partir do banco)
 * e neutraliza tentativas de spoofing via body ou query string.
 */
function tenantMiddleware(req, res, next) {
  const institutionId = parseInt(req.institutionId, 10);

  if (!Number.isInteger(institutionId) || institutionId <= 0) {
    return next(new AppError('Instituição não identificada para esta sessão.', 403));
  }

  req.institutionId = institutionId;

  if (req.body && typeof req.body === 'object' && 'institutionId' in req.body) {
    req.body.institutionId = institutionId;
  }

  if (req.query && typeof req.query === 'object' && 'institutionId' in req.query) {
    delete req.query.institutionId;
  }

  return next();
}

module.exports = { tenantMiddleware };