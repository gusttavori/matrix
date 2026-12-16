const express = require('express');
const { successResponse } = require('../utils/apiResponse');
const prisma = require('../utils/prisma');
const { AppError } = require('../utils/AppError');
const { authMiddleware } = require('../middlewares/authMiddleware');
const { tenantMiddleware } = require('../middlewares/tenantMiddleware');
const { requireRole } = require('../middlewares/requireRole');
const {
  getAcademicSettings,
  calculateSubjectGrades,
  summarizeAttendances,
  evaluateAcademicStatus
} = require('../utils/academicService');

const router = express.Router();

router.use(authMiddleware);
router.use(tenantMiddleware);
router.use(requireRole('ADMIN', 'SECRETARY'));

// ROTA 1: Visão Global de uma Turma (Notas e Faltas de todas as disciplinas)
router.get('/class/:classId/overview', async (req, res, next) => {
  try {
    const institutionId = req.institutionId;
    const parsedClassId = parseInt(req.params.classId, 10);

    if (!Number.isInteger(parsedClassId) || parsedClassId <= 0) {
      throw new AppError('ID da turma inválido.', 400);
    }

    const rawPeriodId = req.query.periodId;
    let parsedPeriodId;
    if (
      rawPeriodId !== undefined &&
      rawPeriodId !== null &&
      rawPeriodId !== '' &&
      rawPeriodId !== 'undefined' &&
      rawPeriodId !== 'null'
    ) {
      parsedPeriodId = parseInt(rawPeriodId, 10);
      if (!Number.isInteger(parsedPeriodId) || parsedPeriodId <= 0) {
        throw new AppError('ID do período acadêmico inválido.', 400);
      }
    }

    // 1. Valida se a turma (e o período, se informado) pertence à instituição autenticada
    const [targetClass, targetPeriod] = await Promise.all([
      prisma.class.findFirst({
        where: { id: parsedClassId, institutionId },
        select: {
          id: true,
          name: true,
          grade: true,
          shift: true,
          schoolYear: true
        }
      }),
      parsedPeriodId
        ? prisma.academicPeriod.findFirst({
            where: { id: parsedPeriodId, institutionId },
            select: {
              id: true,
              name: true,
              number: true,
              schoolYear: true,
              isClosed: true
            }
          })
        : Promise.resolve(null)
    ]);

    if (!targetClass) {
      throw new AppError('Turma não encontrada nesta instituição.', 404);
    }

    if (parsedPeriodId && !targetPeriod) {
      throw new AppError('Período acadêmico não encontrado nesta instituição.', 404);
    }

    const resolvedSchoolYear =
      targetPeriod?.schoolYear || targetClass.schoolYear || new Date().getUTCFullYear();

    const assessmentFilter = {
      classId: parsedClassId,
      institutionId,
      ...(parsedPeriodId ? { periodId: parsedPeriodId } : {})
    };

    const lessonFilter = {
      classId: parsedClassId,
      institutionId,
      ...(parsedPeriodId ? { periodId: parsedPeriodId } : {})
    };

    // 2. Busca alunos ativos, disciplinas da turma e parâmetros acadêmicos em paralelo
    const [students, subjects, settings] = await Promise.all([
      prisma.student.findMany({
        where: { classId: parsedClassId, institutionId, status: 'ACTIVE' },
        select: { id: true, name: true, enrollment: true },
        orderBy: { name: 'asc' }
      }),
      prisma.subject.findMany({
        where: {
          institutionId,
          teacherClassSubjects: {
            some: { classId: parsedClassId, institutionId }
          }
        },
        select: {
          id: true,
          name: true,
          assessments: {
            where: assessmentFilter,
            select: {
              id: true,
              name: true,
              maxGrade: true,
              isRecovery: true,
              periodId: true,
              grades: {
                where: { institutionId },
                select: {
                  studentId: true,
                  value: true,
                  recoveryGrade: true,
                  status: true
                }
              }
            },
            orderBy: { date: 'asc' }
          },
          lessons: {
            where: lessonFilter,
            select: {
              id: true,
              date: true,
              periodId: true,
              attendances: {
                where: { institutionId },
                select: {
                  studentId: true,
                  status: true
                }
              }
            },
            orderBy: { date: 'asc' }
          }
        },
        orderBy: { name: 'asc' }
      }),
      getAcademicSettings(institutionId, resolvedSchoolYear)
    ]);

    // 3. Consolida indicadores padronizados por disciplina e aluno usando o motor central
    const academicData = subjects.map((sub) => {
      const gradesByStudent = new Map();
      for (const ass of sub.assessments) {
        for (const g of ass.grades) {
          if (!gradesByStudent.has(g.studentId)) {
            gradesByStudent.set(g.studentId, []);
          }
          gradesByStudent.get(g.studentId).push({
            value: g.value,
            recoveryGrade: g.recoveryGrade,
            status: g.status,
            assessment: { maxGrade: ass.maxGrade }
          });
        }
      }

      const attendancesByStudent = new Map();
      for (const lesson of sub.lessons) {
        for (const att of lesson.attendances) {
          if (!attendancesByStudent.has(att.studentId)) {
            attendancesByStudent.set(att.studentId, []);
          }
          attendancesByStudent.get(att.studentId).push({ status: att.status });
        }
      }

      const studentSummaries = {};
      for (const student of students) {
        const studentGrades = gradesByStudent.get(student.id) || [];
        const studentAttendances = attendancesByStudent.get(student.id) || [];

        const gradeStats = calculateSubjectGrades(studentGrades, settings.pointsPerPeriod);
        const attStats = summarizeAttendances(studentAttendances);

        studentSummaries[student.id] = {
          rawScore: gradeStats.rawScore,
          maxPossibleScore: gradeStats.maxPossibleScore,
          periodPoints: gradeStats.periodPoints,
          average: gradeStats.normalizedAverage,
          totalClasses: attStats.totalClasses,
          attendedClasses: attStats.attendedClasses,
          absences: attStats.absences,
          attendancePercentage: attStats.attendancePercentage,
          status: evaluateAcademicStatus({
            average: gradeStats.normalizedAverage,
            attendancePercentage: attStats.attendancePercentage,
            minAverage: settings.minAverage,
            minAttendance: settings.minAttendance
          })
        };
      }

      const normalizedAssessments = sub.assessments.map((ass) => ({
        ...ass,
        title: ass.name
      }));

      return {
        subjectId: sub.id,
        subjectName: sub.name,
        assessments: normalizedAssessments,
        lessons: sub.lessons,
        studentSummaries
      };
    });

    return successResponse(
      res,
      {
        classInfo: targetClass,
        period: targetPeriod,
        settings: {
          bimestersCount: settings.bimestersCount,
          pointsPerPeriod: settings.pointsPerPeriod,
          minAverage: settings.minAverage,
          minAttendance: settings.minAttendance
        },
        students,
        academicData
      },
      'Visão global carregada com sucesso.'
    );
  } catch (error) {
    next(error);
  }
});

module.exports = router;