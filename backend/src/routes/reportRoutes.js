const express = require('express');
const { successResponse } = require('../utils/apiResponse');
const { AppError } = require('../utils/AppError');
const prisma = require('../utils/prisma');
const { authMiddleware } = require('../middlewares/authMiddleware');
const { requireRole } = require('../middlewares/requireRole');
const { tenantMiddleware } = require('../middlewares/tenantMiddleware');
const {
  getAcademicSettings,
  calculateSubjectGrades,
  summarizeAttendances
} = require('../utils/academicService');

const router = express.Router();

router.use(authMiddleware);
router.use(tenantMiddleware);
router.use(requireRole('ADMIN', 'SECRETARY'));

const parseOptionalPositiveInt = (value, label) => {
  if (value === undefined || value === null || value === '') return undefined;
  const parsed = parseInt(value, 10);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new AppError(`Parâmetro '${label}' inválido.`, 400);
  }
  return parsed;
};

router.get('/academic', async (req, res, next) => {
  try {
    const institutionId = req.institutionId;
    const parsedClassId = parseOptionalPositiveInt(req.query.classId, 'classId');
    const parsedPeriodId = parseOptionalPositiveInt(req.query.periodId, 'periodId');
    const parsedSchoolYear = parseOptionalPositiveInt(req.query.schoolYear, 'schoolYear');

    let resolvedSchoolYear = parsedSchoolYear;

    if (parsedClassId) {
      const targetClass = await prisma.class.findFirst({
        where: { id: parsedClassId, institutionId },
        select: { id: true, schoolYear: true }
      });
      if (!targetClass) {
        throw new AppError('Turma não encontrada nesta instituição.', 404);
      }
      if (!resolvedSchoolYear && targetClass.schoolYear) {
        resolvedSchoolYear = targetClass.schoolYear;
      }
    }

    if (parsedPeriodId) {
      const targetPeriod = await prisma.academicPeriod.findFirst({
        where: { id: parsedPeriodId, institutionId },
        select: { id: true, schoolYear: true }
      });
      if (!targetPeriod) {
        throw new AppError('Período acadêmico não encontrado nesta instituição.', 404);
      }
      if (!resolvedSchoolYear && targetPeriod.schoolYear) {
        resolvedSchoolYear = targetPeriod.schoolYear;
      }
    }

    const activeYear = resolvedSchoolYear || new Date().getUTCFullYear();
    const settings = await getAcademicSettings(institutionId, activeYear);

    const studentsWhere = {
      institutionId,
      status: 'ACTIVE'
    };

    if (parsedClassId) {
      studentsWhere.classId = parsedClassId;
    } else if (parsedSchoolYear) {
      studentsWhere.class = {
        institutionId,
        schoolYear: parsedSchoolYear
      };
    }

    const gradesWhere = { institutionId };
    if (parsedPeriodId) {
      gradesWhere.assessment = { institutionId, periodId: parsedPeriodId };
    } else if (parsedSchoolYear) {
      gradesWhere.assessment = { institutionId, period: { schoolYear: parsedSchoolYear } };
    }

    const attendancesWhere = { institutionId };
    if (parsedPeriodId) {
      attendancesWhere.lesson = { institutionId, periodId: parsedPeriodId };
    } else if (parsedSchoolYear) {
      attendancesWhere.lesson = { institutionId, period: { schoolYear: parsedSchoolYear } };
    }

    const students = await prisma.student.findMany({
      where: studentsWhere,
      select: {
        id: true,
        name: true,
        enrollment: true,
        class: {
          select: {
            id: true,
            name: true,
            grade: true
          }
        },
        grades: {
          where: gradesWhere,
          select: {
            value: true,
            recoveryGrade: true,
            status: true,
            assessment: {
              select: {
                maxGrade: true
              }
            }
          }
        },
        attendances: {
          where: attendancesWhere,
          select: {
            status: true
          }
        }
      },
      orderBy: [{ classId: 'asc' }, { name: 'asc' }]
    });

    const reportData = students.map((student) => {
      const gradeStats = calculateSubjectGrades(student.grades, settings.pointsPerPeriod);
      const attStats = summarizeAttendances(student.attendances);

      let status = 'Em Andamento';
      if (attStats.totalClasses > 0 || gradeStats.gradedCount > 0) {
        if (
          gradeStats.normalizedAverage < settings.minAverage ||
          attStats.attendancePercentage < settings.minAttendance
        ) {
          status = 'Em Risco';
        } else {
          status = 'Bom Desempenho';
        }
      }

      return {
        id: student.id,
        name: student.name,
        enrollment: student.enrollment,
        className: student.class ? `${student.class.name} (${student.class.grade})` : 'Sem Turma',
        average: gradeStats.normalizedAverage,
        attendancePerc: attStats.attendancePercentage,
        totalClasses: attStats.totalClasses,
        absences: attStats.absences,
        status
      };
    });

    return successResponse(res, reportData);
  } catch (error) {
    next(error);
  }
});

module.exports = router;