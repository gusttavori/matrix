const { z } = require('zod');
const prisma = require('../utils/prisma');
const { successResponse } = require('../utils/apiResponse');
const { AppError } = require('../utils/AppError');
const { hashPassword } = require('../services/authService');

const createSecretarySchema = z.object({
  name: z.string().trim().min(3, 'O nome deve ter pelo menos 3 caracteres.'),
  email: z.string().trim().email('Informe um e-mail válido.').transform((v) => v.toLowerCase()),
  password: z.string().min(6, 'A senha provisória deve ter pelo menos 6 caracteres.')
});

const updateSecretarySchema = z.object({
  name: z.string().trim().min(3, 'O nome deve ter pelo menos 3 caracteres.').optional(),
  email: z
    .string()
    .trim()
    .email('Informe um e-mail válido.')
    .transform((v) => v.toLowerCase())
    .optional(),
  password: z.string().min(6, 'A nova senha deve ter pelo menos 6 caracteres.').optional(),
  active: z.boolean().optional()
});

const parsePositiveInt = (value, label) => {
  const parsed = parseInt(value, 10);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new AppError(`${label} inválido.`, 400);
  }
  return parsed;
};

exports.getSecretaries = async (req, res, next) => {
  try {
    const institutionId = parsePositiveInt(req.institutionId, 'ID da instituição');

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
        forcePasswordChange: true,
        createdAt: true
      },
      orderBy: { name: 'asc' }
    });

    return successResponse(res, secretaries, 'Secretários listados com sucesso.');
  } catch (error) {
    next(error);
  }
};

exports.createSecretary = async (req, res, next) => {
  try {
    const institutionId = parsePositiveInt(req.institutionId, 'ID da instituição');
    const { name, email, password } = createSecretarySchema.parse(req.body);

    const existingUser = await prisma.user.findUnique({
      where: { email },
      select: { id: true }
    });

    if (existingUser) {
      throw new AppError('Este e-mail já está em uso no sistema.', 409);
    }

    const hashedPassword = await hashPassword(password);

    const secretary = await prisma.user.create({
      data: {
        institutionId,
        name,
        email,
        password: hashedPassword,
        role: 'SECRETARY',
        active: true,
        forcePasswordChange: true
      },
      select: {
        id: true,
        name: true,
        email: true,
        active: true,
        forcePasswordChange: true,
        createdAt: true
      }
    });

    return successResponse(res, secretary, 'Perfil de secretaria criado com sucesso.', 201);
  } catch (error) {
    if (error.code === 'P2002') {
      return next(new AppError('Este e-mail já está em uso no sistema.', 409));
    }
    next(error);
  }
};

exports.updateSecretary = async (req, res, next) => {
  try {
    const institutionId = parsePositiveInt(req.institutionId, 'ID da instituição');
    const secretaryId = parsePositiveInt(req.params.id, 'ID do secretário');
    const validated = updateSecretarySchema.parse(req.body);

    const secretary = await prisma.user.findFirst({
      where: {
        id: secretaryId,
        institutionId,
        role: 'SECRETARY'
      },
      select: { id: true, email: true }
    });

    if (!secretary) {
      throw new AppError('Secretário não encontrado nesta instituição.', 404);
    }

    if (validated.email && validated.email !== secretary.email) {
      const emailInUse = await prisma.user.findFirst({
        where: {
          email: validated.email,
          id: { not: secretary.id }
        },
        select: { id: true }
      });

      if (emailInUse) {
        throw new AppError('Este e-mail já está em uso por outro usuário.', 409);
      }
    }

    const dataToUpdate = {};
    if (validated.name !== undefined) dataToUpdate.name = validated.name;
    if (validated.email !== undefined) dataToUpdate.email = validated.email;
    if (validated.active !== undefined) dataToUpdate.active = validated.active;
    if (validated.password !== undefined) {
      dataToUpdate.password = await hashPassword(validated.password);
      dataToUpdate.forcePasswordChange = true;
    }

    await prisma.user.updateMany({
      where: {
        id: secretary.id,
        institutionId,
        role: 'SECRETARY'
      },
      data: dataToUpdate
    });

    const updated = await prisma.user.findFirst({
      where: {
        id: secretary.id,
        institutionId,
        role: 'SECRETARY'
      },
      select: {
        id: true,
        name: true,
        email: true,
        active: true,
        forcePasswordChange: true,
        createdAt: true
      }
    });

    return successResponse(res, updated, 'Perfil atualizado com sucesso.');
  } catch (error) {
    if (error.code === 'P2002') {
      return next(new AppError('Este e-mail já está em uso por outro usuário.', 409));
    }
    next(error);
  }
};

exports.deleteSecretary = async (req, res, next) => {
  try {
    const institutionId = parsePositiveInt(req.institutionId, 'ID da instituição');
    const secretaryId = parsePositiveInt(req.params.id, 'ID do secretário');

    if (secretaryId === req.userId) {
      throw new AppError('Você não pode excluir o próprio usuário conectado.', 400);
    }

    const secretary = await prisma.user.findFirst({
      where: {
        id: secretaryId,
        institutionId,
        role: 'SECRETARY'
      },
      select: { id: true }
    });

    if (!secretary) {
      throw new AppError('Secretário não encontrado nesta instituição.', 404);
    }

    await prisma.user.deleteMany({
      where: {
        id: secretary.id,
        institutionId,
        role: 'SECRETARY'
      }
    });

    return successResponse(res, null, 'Perfil de secretaria excluído com sucesso.');
  } catch (error) {
    if (error.code === 'P2003') {
      return next(
        new AppError(
          'Este secretário possui registros históricos vinculados no sistema e não pode ser excluído. Desative o acesso.',
          400
        )
      );
    }
    next(error);
  }
};