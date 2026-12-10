function errorHandler(err, req, res, next) {
  const isProd = process.env.NODE_ENV === 'production';

  console.error('Error caught in errorHandler:', {
    name: err.name,
    code: err.code,
    statusCode: err.statusCode,
    message: isProd && !err.isOperational ? 'Internal error' : err.message,
    stack: !isProd ? err.stack : undefined,
    path: req.path,
    method: req.method
  });

  // Erros operacionais controlados (AppError)
  if (err.isOperational) {
    return res.status(err.statusCode || 400).json({
      success: false,
      message: err.message
    });
  }

  // JSON malformado no corpo da requisição
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({
      success: false,
      message: 'JSON inválido no corpo da requisição.'
    });
  }

  // Erros de validação Zod
  if (
    err.name === 'ZodError' ||
    (err.errors && Array.isArray(err.errors)) ||
    (err.issues && Array.isArray(err.issues))
  ) {
    const errorList = err.errors || err.issues || [];
    const messages = errorList.map((e) => e.message || 'Erro de validação').join(', ');
    return res.status(422).json({
      success: false,
      message: messages || 'Dados inválidos.',
      error: messages
    });
  }

  if (typeof err.message === 'string' && err.message.trim().startsWith('[')) {
    try {
      const parsed = JSON.parse(err.message);
      if (Array.isArray(parsed)) {
        const messages = parsed.map((e) => e.message || 'Erro').join(', ');
        return res.status(422).json({
          success: false,
          message: messages,
          error: messages
        });
      }
    } catch (parseErr) {
      // Ignora se não for JSON válido
    }
  }

  // Erros conhecidos do Prisma ORM
  if (err.code === 'P2002') {
    const field = Array.isArray(err.meta?.target) ? err.meta.target.join(', ') : 'campo';
    return res.status(409).json({
      success: false,
      message: `Já existe um registro com este ${field}.`
    });
  }

  if (err.code === 'P2003') {
    return res.status(400).json({
      success: false,
      message: 'Referência inválida: um dos registros vinculados não existe.'
    });
  }

  if (err.code === 'P2025') {
    return res.status(404).json({
      success: false,
      message: 'Registro não encontrado.'
    });
  }

  if (err.name === 'PrismaClientValidationError') {
    return res.status(400).json({
      success: false,
      message: 'Parâmetros de consulta ou gravação inválidos.'
    });
  }

  // Erros de autenticação JWT
  if (err.name === 'JsonWebTokenError') {
    return res.status(401).json({
      success: false,
      message: 'Token inválido.'
    });
  }

  if (err.name === 'TokenExpiredError') {
    return res.status(401).json({
      success: false,
      message: 'Token expirado.'
    });
  }

  return res.status(500).json({
    success: false,
    message: isProd
      ? 'Erro interno do servidor.'
      : err.message || 'Erro interno do servidor.'
  });
}

module.exports = { errorHandler };