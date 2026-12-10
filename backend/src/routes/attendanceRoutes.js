const express = require('express');
const { successResponse } = require('../utils/apiResponse');
const { AppError } = require('../utils/AppError');
const prisma = require('../utils/prisma');
const { authMiddleware } = require('../middlewares/authMiddleware');
const { tenantMiddleware } = require('../middlewares/tenantMiddleware');
const { requireRole } = require('../middlewares/requireRole');

const router = express.Router();

const VALID_ATTENDANCE_STATUS = ['PRESENT', 'ABSENT', 'JUSTIFIED', 'LATE'];

router.use(authMiddleware, tenantMiddleware);

async function verifyTeacherLink(institutionId, teacherId, classId, subjectId) {
  if (prisma.classSubject) {
    const link = await prisma.classSubject.findFirst({
      where: { classId, subjectId, teacherId }
    });
    if (!link) {
      throw new AppError('Você não está vinculado a esta turma e disciplina.', 403);
    }
    return;
  }

  if (prisma.teacherSubject) {
    const link = await prisma.teacherSubject.findFirst({
      where: { classId, subjectId, teacherId }
    });
    if (!link) {
      throw new AppError('Você não está vinculado a esta turma e disciplina.', 403);
    }
  }
}

async function validateScope(req, { classId, subjectId, periodId, requireTeacher = false }) {
  const institutionId = req.institutionId;
  const userId = req.user.id;

  if (!Number.isInteger(classId) || !Number.isInteger(subjectId) || !Number.isInteger(periodId)) {
    throw new AppError('Parâmetros de turma, disciplina ou período inválidos.', 400);
  }

  const [classEntity, subjectEntity, periodEntity] = await Promise.all([
    prisma.class.findFirst({ where: { id: classId, institutionId } }),
    prisma.subject.findFirst({ where: { id: subjectId, institutionId } }),
    prisma.academicPeriod.findFirst({ where: { id: periodId, institutionId } })
  ]);

  if (!classEntity || !subjectEntity || !periodEntity) {
    throw new AppError('Turma, disciplina ou período acadêmico não encontrado nesta instituição.', 404);
  }

  let teacher = null;
  if (req.user.role === 'TEACHER' || requireTeacher) {
    teacher = await prisma.teacher.findFirst({
      where: { userId, institutionId }
    });

    if (!teacher) {
      throw new AppError('Perfil de professor não encontrado nesta instituição.', 403);
    }

    await verifyTeacherLink(institutionId, teacher.id, classId, subjectId);
  }

  return { teacher, period: periodEntity };
}

function parseDateRange(dateInput) {
  const targetDate = dateInput ? new Date(dateInput) : new Date();
  if (Number.isNaN(targetDate.getTime())) {
    throw new AppError('Data da aula inválida.', 400);
  }
  targetDate.setUTCHours(0, 0, 0, 0);
  const nextDay = new Date(targetDate);
  nextDay.setUTCDate(targetDate.getUTCDate() + 1);
  return { targetDate, nextDay };
}

router.get(
  '/day/:classId/:subjectId/:periodId',
  requireRole('TEACHER', 'ADMIN', 'SECRETARY'),
  async (req, res, next) => {
    try {
      const institutionId = req.institutionId;
      const classId = parseInt(req.params.classId, 10);
      const subjectId = parseInt(req.params.subjectId, 10);
      const periodId = parseInt(req.params.periodId, 10);

      await validateScope(req, { classId, subjectId, periodId });
      const { targetDate, nextDay } = parseDateRange(req.query.date);

      const lesson = await prisma.lesson.findFirst({
        where: {
          institutionId,
          classId,
          subjectId,
          periodId,
          date: { gte: targetDate, lt: nextDay }
        }
      });

      if (!lesson) {
        return successResponse(res, { lesson: null, attendances: [] });
      }

      const attendances = await prisma.attendance.findMany({
        where: { lessonId: lesson.id, institutionId },
        include: {
          student: {
            select: {
              id: true,
              name: true,
              enrollment: true,
              status: true
            }
          }
        }
      });

      return successResponse(res, { lesson, attendances });
    } catch (error) {
      next(error);
    }
  }
);

router.post('/', requireRole('TEACHER'), async (req, res, next) => {
  try {
    const institutionId = req.institutionId;
    const { classId, subjectId, periodId, date, attendances, title, description } = req.body;

    const cId = parseInt(classId, 10);
    const sId = parseInt(subjectId, 10);
    const pId = parseInt(periodId, 10);

    if (!Array.isArray(attendances) || attendances.length === 0) {
      throw new AppError('A lista de presenças é obrigatória.', 400);
    }

    for (const att of attendances) {
      const studentId = parseInt(att.studentId, 10);
      if (!Number.isInteger(studentId) || !VALID_ATTENDANCE_STATUS.includes(att.status)) {
        throw new AppError('Registro de frequência contém aluno ou status inválido.', 400);
      }
    }

    const { teacher, period } = await validateScope(req, {
      classId: cId,
      subjectId: sId,
      periodId: pId,
      requireTeacher: true
    });

    if (period.isClosed) {
      throw new AppError(
        'Este período acadêmico está fechado. Não é possível registrar ou alterar chamadas.',
        403
      );
    }

    const studentIds = [...new Set(attendances.map((a) => parseInt(a.studentId, 10)))];
    const validStudentsCount = await prisma.student.count({
      where: {
        id: { in: studentIds },
        institutionId
      }
    });

    if (validStudentsCount !== studentIds.length) {
      throw new AppError('Um ou mais alunos informados não pertencem a esta instituição.', 403);
    }

    const { targetDate, nextDay } = parseDateRange(date);

    const result = await prisma.$transaction(async (tx) => {
      let lesson = await tx.lesson.findFirst({
        where: {
          institutionId,
          classId: cId,
          subjectId: sId,
          periodId: pId,
          date: { gte: targetDate, lt: nextDay }
        }
      });

      if (lesson) {
        lesson = await tx.lesson.update({
          where: { id: lesson.id },
          data: {
            title: title ? String(title).trim() : lesson.title || 'Aula Registrada',
            description: description !== undefined ? String(description) : lesson.description
          }
        });
      } else {
        lesson = await tx.lesson.create({
          data: {
            institutionId,
            classId: cId,
            subjectId: sId,
            periodId: pId,
            teacherId: teacher.id,
            date: targetDate,
            title: title ? String(title).trim() : 'Aula Registrada',
            description: description ? String(description) : ''
          }
        });
      }

      const existingAttendances = await tx.attendance.findMany({
        where: { lessonId: lesson.id, institutionId }
      });
      const existingByStudent = new Map(existingAttendances.map((item) => [item.studentId, item]));

      const toCreate = [];
      const toUpdate = [];

      for (const att of attendances) {
        const studentId = parseInt(att.studentId, 10);
        const observation = att.observation ? String(att.observation).trim() : null;
        const existing = existingByStudent.get(studentId);

        if (existing) {
          toUpdate.push(
            tx.attendance.update({
              where: { id: existing.id },
              data: { status: att.status, observation }
            })
          );
        } else {
          toCreate.push({
            institutionId,
            classId: cId,
            subjectId: sId,
            teacherId: teacher.id,
            lessonId: lesson.id,
            studentId,
            status: att.status,
            observation
          });
        }
      }

      if (toCreate.length > 0) {
        await tx.attendance.createMany({ data: toCreate });
      }
      if (toUpdate.length > 0) {
        await Promise.all(toUpdate);
      }

      return lesson;
    });

    return successResponse(res, { message: 'Chamada salva com sucesso!', lesson: result });
  } catch (error) {
    next(error);
  }
});

module.exports = router;