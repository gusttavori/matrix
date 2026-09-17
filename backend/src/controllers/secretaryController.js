const prisma = require('../utils/prisma');
const bcrypt = require('bcryptjs');
const { successResponse } = require('../utils/apiResponse');
const { AppError } = require('../utils/AppError');

exports.getSecretaries = async (req, res, next) => {
  try {
    const institutionId = req.institutionId;
    const secretaries = await prisma.user.findMany({
      where: { 
        institutionId, 
        role: 'SECRETARY' 
      },
      select: {
        id: true,
        name: true,
        email: true,
        active: true,
        createdAt: true
      }
    });
    return successResponse(res, secretaries, 'Secretários listados com sucesso.');
  } catch (error) {
    next(error);
  }
};

exports.createSecretary = async (req, res, next) => {
  try {
    const institutionId = req.institutionId;
    const { name, email, password } = req.body;

    if (!name || !email || !password) {
      throw new AppError('Nome, email e senha são obrigatórios.', 400);
    }

    const existingUser = await prisma.user.findUnique({ where: { email } });
    if (existingUser) {
      throw new AppError('Este email já está em uso.', 400);
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const secretary = await prisma.user.create({
      data: {
        institutionId,
        name,
        email,
        password: hashedPassword,
        role: 'SECRETARY',
        forcePasswordChange: true // Obriga a trocar a senha no primeiro login
      },
      select: { id: true, name: true, email: true }
    });

    return successResponse(res, secretary, 'Perfil de secretaria criado com sucesso.', 201);
  } catch (error) {
    next(error);
  }
};

exports.updateSecretary = async (req, res, next) => {
  try {
    const institutionId = req.institutionId;
    const { id } = req.params;
    const { name, email, password, active } = req.body;

    // Garante que o usuário pertence à instituição e é SECRETARY
    const secretary = await prisma.user.findFirst({
      where: { id: parseInt(id), institutionId, role: 'SECRETARY' }
    });

    if (!secretary) throw new AppError('Secretário não encontrado.', 404);

    const dataToUpdate = { name, email, active };
    if (password) {
      dataToUpdate.password = await bcrypt.hash(password, 10);
    }

    const updated = await prisma.user.update({
      where: { id: parseInt(id) },
      data: dataToUpdate,
      select: { id: true, name: true, email: true, active: true }
    });

    return successResponse(res, updated, 'Perfil atualizado com sucesso.');
  } catch (error) {
    next(error);
  }
};

exports.deleteSecretary = async (req, res, next) => {
  try {
    const institutionId = req.institutionId;
    const { id } = req.params;

    const secretary = await prisma.user.findFirst({
      where: { id: parseInt(id), institutionId, role: 'SECRETARY' }
    });

    if (!secretary) throw new AppError('Secretário não encontrado.', 404);

    await prisma.user.delete({ where: { id: parseInt(id) } });

    return successResponse(res, null, 'Perfil de secretaria excluído com sucesso.');
  } catch (error) {
    next(error);
  }
};