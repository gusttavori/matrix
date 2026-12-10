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

const createAssessmentSchema = z.object({
  classId: z.coerce.number().int().positive(),
  subjectId: z.coerce.number().int().positive(),
  periodId: z.coerce.number().int().positive(),
  name: z.string().trim().min(2, 'O nome da avaliação é obrigatório.').max(120),
  date: z.string().refine((val) => !Number.isNaN(Date.parse(val)), 'Data da avaliação inválida.'),
  maxGrade: z.coerce.number().positive('A nota máxima deve ser maior que zero.').max(1000).optional(),
  isRecovery: z.boolean().optional()
});

const saveGradesSchema = z.object({
  assessmentId: z.coerce.number().int().positive(),
  grades: z.array(
    z.object({
      studentId: z.coerce.number().int().positive(),
      value: z.union([z.coerce.number().min(0).max(1000), z.null()]).optional(),
      recoveryGrade: z.union([z.coerce.number().min(0).max(1000), z.null()]).optional(),
      status: z.string().trim().max(30).optional(),
      observation: z.string().trim().max(500).nullable().optional()
    })
  )
});

router.get('/class/:classId/subject/:subjectId', async (req, res, next) => {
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

    const assessments = await prisma.assessment.findMany({
      where: {
        institutionId,
        classId,
        subjectId,
        periodId
      },
      include: {
        grades: true,
        period: true
      },
      orderBy: { date: 'desc' }
    });

    return successResponse(res, assessments);
  } catch (error) {
    next(error);
  }
});

router.post('/assessment', async (req, res, next) => {
  try {
    const institutionId = req.institutionId;
    const userId = req.user.id;
    const payload = createAssessmentSchema.parse(req.body);

    const teacher = await prisma.teacher.findFirst({ where: { userId, institutionId } });
    if (!teacher) throw new AppError('Perfil de professor não encontrado nesta instituição.', 403);

    await verifyTeacherLink(institutionId, teacher.id, payload.classId, payload.subjectId);
    await checkPeriodClosed(payload.periodId, institutionId);

    const assessment = await prisma.assessment.create({
      data: {
        institutionId,
        teacherId: teacher.id,
        classId: payload.classId,
        subjectId: payload.subjectId,
        periodId: payload.periodId,
        name: payload.name,
        date: new Date(payload.date),
        maxGrade: payload.maxGrade ?? 10,
        isRecovery: payload.isRecovery ?? false
      }
    });

    return successResponse(res, assessment, 'Avaliação criada com sucesso', 201);
  } catch (error) {
    next(error);
  }
});

router.post('/grades', async (req, res, next) => {
  try {
    const institutionId = req.institutionId;
    const userId = req.user.id;
    const { assessmentId, grades } = saveGradesSchema.parse(req.body);

    const teacher = await prisma.teacher.findFirst({ where: { userId, institutionId } });
    if (!teacher) throw new AppError('Perfil de professor não encontrado nesta instituição.', 403);

    const assessment = await prisma.assessment.findFirst({
      where: { id: assessmentId, institutionId }
    });

    if (!assessment) throw new AppError('Avaliação não encontrada.', 404);

    await verifyTeacherLink(institutionId, teacher.id, assessment.classId, assessment.subjectId);
    await checkPeriodClosed(assessment.periodId, institutionId);

    if (grades.length > 0) {
      const uniqueStudentIds = [...new Set(grades.map((g) => g.studentId))];
      const validStudentsCount = await prisma.student.count({
        where: {
          id: { in: uniqueStudentIds },
          institutionId
        }
      });

      if (validStudentsCount !== uniqueStudentIds.length) {
        throw new AppError('Um ou mais alunos informados não pertencem a esta instituição.', 403);
      }

      const maxAllowed = Number(assessment.maxGrade || 10);
      for (const g of grades) {
        if (g.value !== null && g.value !== undefined && g.value > maxAllowed) {
          throw new AppError(`A nota não pode ultrapassar o valor máximo da avaliação (${maxAllowed}).`, 400);
        }
        if (g.recoveryGrade !== null && g.recoveryGrade !== undefined && g.recoveryGrade > maxAllowed) {
          throw new AppError(
            `A nota de recuperação não pode ultrapassar o valor máximo da avaliação (${maxAllowed}).`,
            400
          );
        }
      }
    }

    const result = await prisma.$transaction(async (tx) => {
      await tx.grade.deleteMany({
        where: { assessmentId, institutionId }
      });

      const toInsert = grades.map((g) => ({
        institutionId,
        studentId: g.studentId,
        assessmentId,
        teacherId: teacher.id,
        value: g.value !== null && g.value !== undefined ? Number(g.value) : null,
        recoveryGrade:
          g.recoveryGrade !== null && g.recoveryGrade !== undefined ? Number(g.recoveryGrade) : null,
        status: g.status || 'GRADED',
        observation: g.observation || null
      }));

      if (toInsert.length > 0) {
        await tx.grade.createMany({ data: toInsert });
      }

      return toInsert.length;
    });

    return successResponse(res, { records: result }, 'Notas salvas com sucesso');
  } catch (error) {
    next(error);
  }
});

module.exports = router;