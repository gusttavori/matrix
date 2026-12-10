const express = require('express');
const { successResponse } = require('../utils/apiResponse');
const prisma = require('../utils/prisma');
const { AppError } = require('../utils/AppError');
const { verifyTeacherLink } = require('../services/teacherService');
const {
  roundNumber,
  getAcademicSettings,
  calculateSubjectGrades,
  summarizeAttendances,
  evaluateAcademicStatus
} = require('../utils/academicService');
const { authMiddleware } = require('../middlewares/authMiddleware');
const { tenantMiddleware } = require('../middlewares/tenantMiddleware');
const { requireRole } = require('../middlewares/requireRole');

const router = express.Router();

router.use(authMiddleware, tenantMiddleware, requireRole('TEACHER'));

// GET: Relatório Individual do Aluno na Disciplina
router.get('/student/:studentId/class/:classId/subject/:subjectId', async (req, res, next) => {
  try {
    const institutionId = req.institutionId;
    const sId = parseInt(req.params.studentId, 10);
    const cId = parseInt(req.params.classId, 10);
    const subId = parseInt(req.params.subjectId, 10);
    const pId = req.query.periodId ? parseInt(req.query.periodId, 10) : undefined;

    if (
      !Number.isInteger(sId) || sId <= 0 ||
      !Number.isInteger(cId) || cId <= 0 ||
      !Number.isInteger(subId) || subId <= 0
    ) {
      throw new AppError('Parâmetros de aluno, turma ou disciplina inválidos.', 400);
    }

    if (pId !== undefined && (!Number.isInteger(pId) || pId <= 0)) {
      throw new AppError('Período acadêmico inválido.', 400);
    }

    const teacher = await prisma.teacher.findFirst({
      where: { userId: req.user.id, institutionId },
      select: { id: true }
    });
    if (!teacher) {
      throw new AppError('Perfil de professor não encontrado nesta instituição.', 403);
    }

    await verifyTeacherLink(institutionId, teacher.id, cId, subId);

    const [student, targetPeriod] = await Promise.all([
      prisma.student.findFirst({
        where: { id: sId, institutionId },
        select: {
          id: true,
          name: true,
          enrollment: true,
          status: true,
          classId: true,
          class: {
            select: {
              id: true,
              name: true,
              schoolYear: true
            }
          }
        }
      }),
      pId
        ? prisma.academicPeriod.findFirst({
            where: { id: pId, institutionId },
            select: { id: true, schoolYear: true }
          })
        : Promise.resolve(null)
    ]);

    if (!student) {
      throw new AppError('Aluno não encontrado nesta instituição.', 404);
    }

    if (student.classId !== cId) {
      throw new AppError('O aluno informado não pertence a esta turma.', 403);
    }

    if (pId && !targetPeriod) {
      throw new AppError('Período acadêmico não encontrado nesta instituição.', 404);
    }

    const periodFilter = pId ? { periodId: pId } : {};
    const resolvedSchoolYear =
      targetPeriod?.schoolYear || student.class?.schoolYear || new Date().getUTCFullYear();

    const [grades, attendances, settings] = await Promise.all([
      prisma.grade.findMany({
        where: {
          institutionId,
          studentId: sId,
          assessment: {
            institutionId,
            classId: cId,
            subjectId: subId,
            ...periodFilter
          }
        },
        select: {
          id: true,
          value: true,
          recoveryGrade: true,
          status: true,
          assessment: {
            select: {
              id: true,
              name: true,
              title: true,
              maxGrade: true,
              isRecovery: true,
              date: true,
              periodId: true,
              period: {
                select: {
                  id: true,
                  name: true,
                  number: true,
                  schoolYear: true
                }
              }
            }
          }
        },
        orderBy: { assessment: { date: 'asc' } }
      }),
      prisma.attendance.findMany({
        where: {
          institutionId,
          studentId: sId,
          classId: cId,
          subjectId: subId,
          lesson: {
            institutionId,
            ...periodFilter
          }
        },
        select: {
          id: true,
          status: true,
          justification: true,
          lesson: {
            select: {
              id: true,
              date: true,
              title: true,
              periodId: true,
              period: {
                select: {
                  id: true,
                  name: true,
                  number: true
                }
              }
            }
          }
        },
        orderBy: { lesson: { date: 'asc' } }
      }),
      getAcademicSettings(institutionId, resolvedSchoolYear)
    ]);

    const gradeStats = calculateSubjectGrades(grades, settings.pointsPerPeriod);
    const attStats = summarizeAttendances(attendances);
    const statusCode = evaluateAcademicStatus({
      average: gradeStats.normalizedAverage,
      attendancePercentage: attStats.attendancePercentage,
      minAverage: settings.minAverage,
      minAttendance: settings.minAttendance
    });

    return successResponse(res, {
      student,
      metrics: {
        totalScore: gradeStats.rawScore,
        maxPossibleScore: gradeStats.maxPossibleScore,
        average: gradeStats.normalizedAverage,
        presentClasses: attStats.attendedClasses,
        absences: attStats.absences,
        totalClasses: attStats.totalClasses,
        attendancePerc: attStats.attendancePercentage,
        status: statusCode === 'APROVADO' ? 'APROVADO' : 'EM RECUPERAÇÃO/REPROVADO'
      },
      grades,
      attendances
    });
  } catch (error) {
    next(error);
  }
});

// GET: Status de pendências para fechar o bimestre
router.get('/closing-status/:classId/:subjectId/:periodId', async (req, res, next) => {
  try {
    const institutionId = req.institutionId;
    const cId = parseInt(req.params.classId, 10);
    const subId = parseInt(req.params.subjectId, 10);
    const pId = parseInt(req.params.periodId, 10);

    if (
      !Number.isInteger(cId) || cId <= 0 ||
      !Number.isInteger(subId) || subId <= 0 ||
      !Number.isInteger(pId) || pId <= 0
    ) {
      throw new AppError('Parâmetros de turma, disciplina ou período inválidos.', 400);
    }

    const teacher = await prisma.teacher.findFirst({
      where: { userId: req.user.id, institutionId },
      select: { id: true }
    });
    if (!teacher) {
      throw new AppError('Perfil de professor não encontrado nesta instituição.', 403);
    }

    await verifyTeacherLink(institutionId, teacher.id, cId, subId);

    const period = await prisma.academicPeriod.findFirst({
      where: { id: pId, institutionId }
    });
    if (!period) {
      throw new AppError('Período não encontrado nesta instituição.', 404);
    }

    const [students, lessons, assessments, submission, settings] = await Promise.all([
      prisma.student.findMany({
        where: { classId: cId, institutionId, status: 'ACTIVE' },
        select: { id: true, name: true }
      }),
      prisma.lesson.findMany({
        where: { institutionId, classId: cId, subjectId: subId, periodId: pId },
        select: {
          id: true,
          date: true,
          title: true,
          attendances: {
            where: { institutionId },
            select: { id: true, studentId: true }
          }
        },
        orderBy: { date: 'asc' }
      }),
      prisma.assessment.findMany({
        where: { institutionId, classId: cId, subjectId: subId, periodId: pId },
        select: {
          id: true,
          name: true,
          title: true,
          maxGrade: true,
          grades: {
            where: { institutionId },
            select: { id: true, studentId: true }
          }
        },
        orderBy: { date: 'asc' }
      }),
      prisma.teacherDiarySubmission.findFirst({
        where: {
          institutionId,
          teacherId: teacher.id,
          classId: cId,
          subjectId: subId,
          periodId: pId
        }
      }),
      getAcademicSettings(institutionId, period.schoolYear)
    ]);

    const isSubmitted = Boolean(submission);
    const pendencies = [];

    const now = new Date();
    const currentUTC = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());

    if (lessons.length === 0) {
      pendencies.push({ type: 'LESSON', message: 'Nenhuma aula registrada neste bimestre.' });
    } else {
      lessons.forEach((lesson) => {
        const lessonDate = new Date(lesson.date);
        const lessonUTC = Date.UTC(
          lessonDate.getUTCFullYear(),
          lessonDate.getUTCMonth(),
          lessonDate.getUTCDate()
        );

        if (lessonUTC > currentUTC) return;

        const formattedDate = lessonDate.toLocaleDateString('pt-BR', { timeZone: 'UTC' });

        if (!lesson.title || !lesson.title.trim()) {
          pendencies.push({
            type: 'LESSON',
            message: `Aula do dia ${formattedDate} não tem conteúdo registrado.`
          });
        }

        if (lesson.attendances.length === 0) {
          pendencies.push({
            type: 'ATTENDANCE',
            message: `Chamada não realizada para a aula do dia ${formattedDate}.`
          });
        } else {
          const recordedStudentIds = new Set(lesson.attendances.map((a) => a.studentId));
          const missingStudentsCount = students.filter((s) => !recordedStudentIds.has(s.id)).length;

          if (missingStudentsCount > 0) {
            pendencies.push({
              type: 'ATTENDANCE',
              message: `Chamada incompleta para a aula do dia ${formattedDate} (faltam ${missingStudentsCount} aluno(s)).`
            });
          }
        }
      });
    }

    if (assessments.length === 0) {
      pendencies.push({ type: 'ASSESSMENT', message: 'Nenhuma avaliação cadastrada neste bimestre.' });
    } else {
      assessments.forEach((assessment) => {
        const assessmentLabel = assessment.name || assessment.title || `#${assessment.id}`;

        if (assessment.grades.length === 0) {
          pendencies.push({
            type: 'GRADE',
            message: `Nenhuma nota lançada para a avaliação: ${assessmentLabel}.`
          });
        } else {
          const gradedStudentIds = new Set(assessment.grades.map((g) => g.studentId));
          const missingCount = students.filter((s) => !gradedStudentIds.has(s.id)).length;
          if (missingCount > 0) {
            pendencies.push({
              type: 'GRADE',
              message: `Faltam notas para ${missingCount} aluno(s) na avaliação: ${assessmentLabel}.`
            });
          }
        }
      });
    }

    const totalPoints = roundNumber(
      assessments.reduce((acc, curr) => acc + (parseFloat(curr.maxGrade) || 0), 0),
      2
    );
    const configuredPoints = roundNumber(parseFloat(settings.pointsPerPeriod) || 0, 2);

    if (totalPoints !== configuredPoints) {
      pendencies.push({
        type: 'WARNING',
        message: `A soma das notas (${totalPoints} pts) é diferente do configurado para o bimestre (${configuredPoints} pts).`
      });
    }

    return successResponse(res, {
      period,
      isSubmitted,
      isReady: !isSubmitted && pendencies.filter((p) => p.type !== 'WARNING').length === 0,
      pendencies,
      stats: {
        totalStudents: students.length,
        totalLessons: lessons.length,
        totalAssessments: assessments.length,
        totalPoints
      }
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;