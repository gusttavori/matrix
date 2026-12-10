const express = require('express');
const prisma = require('../utils/prisma');
const { successResponse } = require('../utils/apiResponse');
const { AppError } = require('../utils/AppError');
const { authMiddleware } = require('../middlewares/authMiddleware');
const planController = require('../controllers/planController');

const router = express.Router();

const requireSuperAdmin = async (req, res, next) => {
  try {
    const userId = req.userId || req.user?.userId || req.user?.id;
    if (!userId) {
      return next(new AppError('Usuário não autenticado.', 401));
    }

    const currentUser = await prisma.user.findUnique({
      where: { id: Number(userId) }
    });

    if (!currentUser || currentUser.role !== 'SUPER_ADMIN' || !currentUser.active) {
      return next(new AppError('Acesso negado. Apenas Diretoria Matrix.', 403));
    }

    req.superAdmin = currentUser;
    return next();
  } catch (error) {
    return next(error);
  }
};

router.get('/', async (req, res, next) => {
  try {
    const data = await planController.getPlans();
    return successResponse(res, data, 'Planos recuperados com sucesso.');
  } catch (error) {
    next(error);
  }
});

router.get('/all', authMiddleware, requireSuperAdmin, async (req, res, next) => {
  try {
    const plans = await prisma.plan.findMany({
      include: {
        _count: {
          select: { subscriptions: true }
        }
      },
      orderBy: { price: 'asc' }
    });
    return successResponse(res, plans, 'Todos os planos recuperados com sucesso.');
  } catch (error) {
    next(error);
  }
});

router.post('/', authMiddleware, requireSuperAdmin, async (req, res, next) => {
  try {
    const {
      name,
      price,
      studentLimit,
      teacherLimit,
      classLimit,
      maxStudents,
      maxTeachers,
      maxClasses,
      active
    } = req.body;

    if (!name || price === undefined || price === null || Number(price) < 0) {
      throw new AppError('Nome e valor válido do plano são obrigatórios.', 400);
    }

    const sLimit = parseInt(studentLimit ?? maxStudents ?? 100, 10);
    const tLimit = parseInt(teacherLimit ?? maxTeachers ?? 15, 10);
    const cLimit = parseInt(classLimit ?? maxClasses ?? 10, 10);

    if (Number.isNaN(sLimit) || sLimit < 1 || Number.isNaN(tLimit) || tLimit < 1 || Number.isNaN(cLimit) || cLimit < 1) {
      throw new AppError('Os limites de alunos, professores e turmas devem ser maiores que zero.', 400);
    }

    const created = await prisma.plan.create({
      data: {
        name: String(name).trim(),
        price: Number(price),
        studentLimit: sLimit,
        teacherLimit: tLimit,
        classLimit: cLimit,
        active: active !== undefined ? Boolean(active) : true
      }
    });

    return successResponse(res, created, 'Plano criado com sucesso.', 201);
  } catch (error) {
    next(error);
  }
});

router.put('/:id', authMiddleware, requireSuperAdmin, async (req, res, next) => {
  try {
    const planId = parseInt(req.params.id, 10);
    const existing = await prisma.plan.findUnique({ where: { id: planId } });
    if (!existing) throw new AppError('Plano não encontrado.', 404);

    const {
      name,
      price,
      studentLimit,
      teacherLimit,
      classLimit,
      maxStudents,
      maxTeachers,
      maxClasses,
      active
    } = req.body;

    const updateData = {};
    if (name !== undefined) updateData.name = String(name).trim();
    if (price !== undefined) {
      if (Number(price) < 0) throw new AppError('O valor do plano não pode ser negativo.', 400);
      updateData.price = Number(price);
    }

    const sLimit = studentLimit !== undefined ? studentLimit : maxStudents;
    const tLimit = teacherLimit !== undefined ? teacherLimit : maxTeachers;
    const cLimit = classLimit !== undefined ? classLimit : maxClasses;

    if (sLimit !== undefined) updateData.studentLimit = parseInt(sLimit, 10);
    if (tLimit !== undefined) updateData.teacherLimit = parseInt(tLimit, 10);
    if (cLimit !== undefined) updateData.classLimit = parseInt(cLimit, 10);
    if (active !== undefined) updateData.active = Boolean(active);

    const updated = await prisma.plan.update({
      where: { id: planId },
      data: updateData
    });

    return successResponse(res, updated, 'Plano atualizado com sucesso.');
  } catch (error) {
    next(error);
  }
});

router.patch('/:id/status', authMiddleware, requireSuperAdmin, async (req, res, next) => {
  try {
    const planId = parseInt(req.params.id, 10);
    const { active } = req.body;

    const updated = await prisma.plan.update({
      where: { id: planId },
      data: { active: Boolean(active) }
    });

    return successResponse(res, updated, 'Status do plano atualizado.');
  } catch (error) {
    next(error);
  }
});

router.delete('/:id', authMiddleware, requireSuperAdmin, async (req, res, next) => {
  try {
    const planId = parseInt(req.params.id, 10);
    const subsCount = await prisma.subscription.count({ where: { planId } });

    if (subsCount > 0) {
      throw new AppError(
        'Não é possível excluir um plano que possui escolas vinculadas. Desative-o em vez de excluir.',
        400
      );
    }

    await prisma.plan.delete({ where: { id: planId } });
    return successResponse(res, null, 'Plano excluído com sucesso.');
  } catch (error) {
    next(error);
  }
});

module.exports = router;