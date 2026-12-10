const express = require('express');
const { z } = require('zod');
const { successResponse } = require('../utils/apiResponse');
const prisma = require('../utils/prisma');
const { AppError } = require('../utils/AppError');
const { verifyTeacherLink } = require('../services/teacherService');
const { checkPeriodClosed } = require('../utils/academicService');
const { authMiddleware } = require('../middlewares/authMiddleware');
const { tenantMiddleware } = require('../middlewares/tenantMiddleware');
const { requireRole } = require('../middlewares/requireRole');

const router = express.Router();

router.use(authMiddleware, tenantMiddleware, requireRole('TEACHER'));

const upsertLessonSchema = z.object({
  id: z.coerce.number().int().positive().optional(),
  classId: z.coerce.number().int().positive(),
  subjectId: z.coerce.number().int().positive(),
  periodId: z.coerce.number().int().positive(),
  title: z.string().trim().min(2, 'O título da aula é obrigatório.').max(200),
  description: z.string().trim().max(2000).nullable().optional(),
  date: z.string().refine((val) => !Number.isNaN(Date.parse(val)), 'Data da aula inválida.'),
  notes: z.string().trim().max(2000).nullable().optional(),
  status: z.enum(['REALIZADA', 'PLANEJADA', 'CANCELADA']).optional()
});

const updateLessonSchema = z.object({
  periodId: z.coerce.number().int().positive().optional(),
  title: z.string().trim().min(2, 'O título da aula é obrigatório.').max(200).optional(),
  description: z.string().trim().max(2000).nullable().optional(),
  date: z
    .string()
    .refine((val) => !Number.isNaN(Date.parse(val)), 'Data da aula inválida.')
    .optional(),
  notes: z.string().trim().max(2000).nullable().optional(),
  status: z.enum(['REALIZADA', 'PLANEJADA', 'CANCELADA']).optional()
});

// Listar aulas de uma turma/disciplina
router.get('/:classId/:subjectId', async (req, res, next) => {
  try {
    const institutionId = req.institutionId;
    const userId = req.user.id;
    const classId = parseInt(req.params.classId, 10);
    const subjectId = parseInt(req.params.subjectId, 10);
    const periodId = req.query.periodId ? parseInt(req.query.periodId, 10) : undefined;

    if (!Number.isInteger(classId) || !Number.isInteger(subjectId)) {
      throw new AppError('Turma ou disciplina inválida.', 400);
    }

    if (periodId !== undefined && !Number.isInteger(periodId)) {
      throw new AppError('Período acadêmico inválido.', 400);
    }

    const teacher = await prisma.teacher.findFirst({ where: { userId, institutionId } });
    if (!teacher) throw new AppError('Perfil de professor não encontrado nesta instituição.', 403);

    await verifyTeacherLink(institutionId, teacher.id, classId, subjectId);

    const lessons = await prisma.lesson.findMany({
      where: {
        institutionId,
        classId,
        subjectId,
        periodId
      },
      include: {
        attendances: {
          select: {
            id: true,
            studentId: true,
            status: true,
            observation: true
          }
        }
      },
      orderBy: { date: 'desc' }
    });

    return successResponse(res, lessons);
  } catch (error) {
    next(error);
  }
});

// Criar (ou atualizar via id no body) uma aula
router.post('/', async (req, res, next) => {
  try {
    const institutionId = req.institutionId;
    const userId = req.user.id;
    const payload = upsertLessonSchema.parse(req.body);

    const teacher = await prisma.teacher.findFirst({ where: { userId, institutionId } });
    if (!teacher) throw new AppError('Perfil de professor não encontrado nesta instituição.', 403);

    let lesson;

    if (payload.id) {
      const existing = await prisma.lesson.findFirst({
        where: { id: payload.id, institutionId }
      });
      if (!existing) throw new AppError('Aula não encontrada.', 404);

      await verifyTeacherLink(institutionId, teacher.id, existing.classId, existing.subjectId);
      await checkPeriodClosed(existing.periodId, institutionId);
      if (payload.periodId !== existing.periodId) {
        await checkPeriodClosed(payload.periodId, institutionId);
      }

      lesson = await prisma.lesson.update({
        where: { id: existing.id },
        data: {
          periodId: payload.periodId,
          title: payload.title,
          description: payload.description ?? existing.description,
          date: new Date(payload.date),
          notes: payload.notes ?? existing.notes,
          status: payload.status || existing.status || 'REALIZADA'
        }
      });
    } else {
      await verifyTeacherLink(institutionId, teacher.id, payload.classId, payload.subjectId);
      await checkPeriodClosed(payload.periodId, institutionId);

      lesson = await prisma.lesson.create({
        data: {
          institutionId,
          teacherId: teacher.id,
          classId: payload.classId,
          subjectId: payload.subjectId,
          periodId: payload.periodId,
          title: payload.title,
          description: payload.description || null,
          date: new Date(payload.date),
          notes: payload.notes || null,
          status: payload.status || 'REALIZADA'
        }
      });
    }

    return successResponse(res, lesson, 'Aula registrada com sucesso', 201);
  } catch (error) {
    next(error);
  }
});

// Atualizar aula por ID
router.put('/:id', async (req, res, next) => {
  try {
    const institutionId = req.institutionId;
    const userId = req.user.id;
    const lessonId = parseInt(req.params.id, 10);

    if (!Number.isInteger(lessonId) || lessonId <= 0) {
      throw new AppError('ID da aula inválido.', 400);
    }

    const payload = updateLessonSchema.parse(req.body);

    const teacher = await prisma.teacher.findFirst({ where: { userId, institutionId } });
    if (!teacher) throw new AppError('Perfil de professor não encontrado nesta instituição.', 403);

    const existing = await prisma.lesson.findFirst({
      where: { id: lessonId, institutionId }
    });
    if (!existing) throw new AppError('Aula não encontrada.', 404);

    await verifyTeacherLink(institutionId, teacher.id, existing.classId, existing.subjectId);

    const targetPeriodId = payload.periodId ?? existing.periodId;
    await checkPeriodClosed(existing.periodId, institutionId);
    if (targetPeriodId !== existing.periodId) {
      await checkPeriodClosed(targetPeriodId, institutionId);
    }

    const updatedLesson = await prisma.lesson.update({
      where: { id: lessonId },
      data: {
        periodId: targetPeriodId,
        title: payload.title !== undefined ? payload.title : existing.title,
        description: payload.description !== undefined ? payload.description : existing.description,
        date: payload.date ? new Date(payload.date) : existing.date,
        notes: payload.notes !== undefined ? payload.notes : existing.notes,
        status: payload.status !== undefined ? payload.status : existing.status
      }
    });

    return successResponse(res, updatedLesson, 'Aula atualizada com sucesso');
  } catch (error) {
    next(error);
  }
});

// Excluir aula
router.delete('/:id', async (req, res, next) => {
  try {
    const institutionId = req.institutionId;
    const userId = req.user.id;
    const lessonId = parseInt(req.params.id, 10);

    if (!Number.isInteger(lessonId) || lessonId <= 0) {
      throw new AppError('ID da aula inválido.', 400);
    }

    const teacher = await prisma.teacher.findFirst({ where: { userId, institutionId } });
    if (!teacher) throw new AppError('Perfil de professor não encontrado nesta instituição.', 403);

    const lesson = await prisma.lesson.findFirst({
      where: { id: lessonId, institutionId }
    });

    if (!lesson) throw new AppError('Aula não encontrada.', 404);

    await verifyTeacherLink(institutionId, teacher.id, lesson.classId, lesson.subjectId);
    await checkPeriodClosed(lesson.periodId, institutionId);

    await prisma.lesson.delete({
      where: { id: lessonId }
    });

    return successResponse(res, null, 'Aula removida com sucesso');
  } catch (error) {
    next(error);
  }
});

module.exports = router;