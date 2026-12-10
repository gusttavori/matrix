const express = require('express');
const { successResponse } = require('../utils/apiResponse');
const prisma = require('../utils/prisma');
const { AppError } = require('../utils/AppError');
const { verifyTeacherLink } = require('../services/teacherService');
const { authMiddleware } = require('../middlewares/authMiddleware');
const { tenantMiddleware } = require('../middlewares/tenantMiddleware');
const { requireRole } = require('../middlewares/requireRole');

const router = express.Router();

router.use(authMiddleware, tenantMiddleware, requireRole('TEACHER'));

async function getAuthenticatedTeacher(userId, institutionId) {
  const teacher = await prisma.teacher.findFirst({
    where: { userId, institutionId }
  });
  if (!teacher) {
    throw new AppError('Perfil de professor não encontrado nesta instituição.', 403);
  }
  return teacher;
}

// 1. Dashboard: Turmas do Professor
router.get('/classes', async (req, res, next) => {
  try {
    const teacher = await prisma.teacher.findFirst({
      where: { userId: req.user.id, institutionId: req.institutionId }
    });
    if (!teacher) return successResponse(res, []);

    const classes = await prisma.teacherClassSubject.findMany({
      where: { teacherId: teacher.id, institutionId: req.institutionId },
      include: { class: true, subject: true }
    });
    return successResponse(res, classes);
  } catch (error) {
    next(error);
  }
});

// 2. Caderneta: Lista de Alunos da Turma (com verificação de vínculo e minimização LGPD)
router.get('/class/:classId/students', async (req, res, next) => {
  try {
    const institutionId = req.institutionId;
    const classId = parseInt(req.params.classId, 10);

    if (!Number.isInteger(classId) || classId <= 0) {
      throw new AppError('ID da turma inválido.', 400);
    }

    const teacher = await getAuthenticatedTeacher(req.user.id, institutionId);

    const hasClassLink = await prisma.teacherClassSubject.findFirst({
      where: {
        institutionId,
        teacherId: teacher.id,
        classId
      }
    });

    if (!hasClassLink) {
      throw new AppError('Você não possui vínculo docente com esta turma.', 403);
    }

    const students = await prisma.student.findMany({
      where: {
        classId,
        institutionId,
        status: 'ACTIVE'
      },
      select: {
        id: true,
        name: true,
        enrollment: true,
        status: true,
        birthDate: true
      },
      orderBy: { name: 'asc' }
    });

    return successResponse(res, students);
  } catch (error) {
    next(error);
  }
});

// 3. Caderneta: Bimestres
router.get('/periods', async (req, res, next) => {
  try {
    const institutionId = req.institutionId;
    const { schoolYear } = req.query;

    let yearFilter;
    if (schoolYear !== undefined) {
      yearFilter = parseInt(schoolYear, 10);
      if (!Number.isInteger(yearFilter)) {
        throw new AppError('Ano letivo inválido.', 400);
      }
    }

    const periods = await prisma.academicPeriod.findMany({
      where: {
        institutionId,
        schoolYear: yearFilter
      },
      orderBy: { number: 'asc' }
    });

    return successResponse(res, periods);
  } catch (error) {
    next(error);
  }
});

// 4. Caderneta (Aba Aulas): Aulas registradas
router.get('/class/:classId/subject/:subjectId/lessons', async (req, res, next) => {
  try {
    const institutionId = req.institutionId;
    const classId = parseInt(req.params.classId, 10);
    const subjectId = parseInt(req.params.subjectId, 10);
    const periodId = req.query.periodId ? parseInt(req.query.periodId, 10) : undefined;

    if (!Number.isInteger(classId) || !Number.isInteger(subjectId)) {
      throw new AppError('Turma ou disciplina inválida.', 400);
    }

    if (periodId !== undefined && !Number.isInteger(periodId)) {
      throw new AppError('Período acadêmico inválido.', 400);
    }

    const teacher = await getAuthenticatedTeacher(req.user.id, institutionId);
    await verifyTeacherLink(institutionId, teacher.id, classId, subjectId);

    const lessons = await prisma.lesson.findMany({
      where: {
        institutionId,
        classId,
        subjectId,
        periodId
      },
      orderBy: { date: 'desc' }
    });

    return successResponse(res, lessons);
  } catch (error) {
    next(error);
  }
});

// 5. Caderneta (Aba Notas): Avaliações cadastradas
router.get('/class/:classId/subject/:subjectId/assessments', async (req, res, next) => {
  try {
    const institutionId = req.institutionId;
    const classId = parseInt(req.params.classId, 10);
    const subjectId = parseInt(req.params.subjectId, 10);
    const periodId = req.query.periodId ? parseInt(req.query.periodId, 10) : undefined;

    if (!Number.isInteger(classId) || !Number.isInteger(subjectId)) {
      throw new AppError('Turma ou disciplina inválida.', 400);
    }

    if (periodId !== undefined && !Number.isInteger(periodId)) {
      throw new AppError('Período acadêmico inválido.', 400);
    }

    const teacher = await getAuthenticatedTeacher(req.user.id, institutionId);
    await verifyTeacherLink(institutionId, teacher.id, classId, subjectId);

    const assessments = await prisma.assessment.findMany({
      where: {
        institutionId,
        classId,
        subjectId,
        periodId
      },
      include: { grades: true },
      orderBy: { date: 'asc' }
    });

    return successResponse(res, assessments);
  } catch (error) {
    next(error);
  }
});

module.exports = router;