const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { AppError } = require('../utils/AppError');

const BCRYPT_ROUNDS = 10;

async function hashPassword(password) {
  return bcrypt.hash(String(password), BCRYPT_ROUNDS);
}

async function verifyPassword(password, hash) {
  if (!password || !hash) return false;
  return bcrypt.compare(String(password), String(hash));
}

function generateToken(user) {
  if (!process.env.JWT_SECRET) {
    throw new AppError('Configuração de segurança ausente no servidor (JWT_SECRET).', 500);
  }

  return jwt.sign(
    {
      id: user.id,
      userId: user.id,
      institutionId: user.institutionId ?? null,
      networkId: user.networkId ?? null,
      role: user.role
    },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
  );
}

module.exports = {
  hashPassword,
  verifyPassword,
  generateToken
};