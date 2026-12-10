const express = require('express');
const { successResponse } = require('../utils/apiResponse');
const prisma = require('../utils/prisma');
const { AppError } = require('../utils/AppError');
const { authMiddleware } = require('../middlewares/authMiddleware');
const { requireRole } = require('../middlewares/requireRole');
const { tenantMiddleware } = require('../middlewares/tenantMiddleware');

const router = express.Router();

router.use(authMiddleware);
router.use(tenantMiddleware);
router.use(requireRole('STUDENT'));

const getStudent = async (userId, institutionId) => {
  const student = await prisma.student.findFirst({
    where: { userId, institutionId },
    select: {
      id: true,
      name: true,
      enrollment: true,
      email: true,
      birthDate: true,
      status: true,
      classId: true,
      institutionId: true,
      class: {
        select: {
          id: true,
          name: true,
          gradeLevel: true,
          shift: true,
          schoolYear: true
        }
      }
    }
  });
  if (!student) throw new AppError('Aluno não encontrado nesta instituição.', 404);
  return student;
};

router.get('/dashboard', async (req, res, next) => {
  try {
    const student = await getStudent(req.user.id, req.institutionId);

    const absences = await prisma.attendance.count({
      where: {
        studentId: student.id,
        institutionId: req.institutionId,
        status: 'ABSENT'
      }
    });

    return successResponse(res, {
      student,
      absencesTotal: absences
    });
  } catch (error) {
    next(error);
  }
});

router.get('/report-card', async (req, res, next) => {
  try {
    const institutionId = req.institutionId;
    const student = await getStudent(req.user.id, institutionId);

    if (!student.classId) {
      return successResponse(res, []);
    }

    const schoolYear = req.query.year
      ? parseInt(req.query.year, 10)
      : student.class?.schoolYear || new Date().getFullYear();

    if (!Number.isInteger(schoolYear) || schoolYear < 2000 || schoolYear > 2100) {
      throw new AppError('Ano letivo inválido.', 400);
    }

    const [subjectsLinks, assessments, attendances] = await Promise.all([
      prisma.teacherClassSubject.findMany({
        where: { classId: student.classId, institutionId },
        include: {
          subject: { select: { id: true, name: true } }
        },
        orderBy: { subject: { name: 'asc' } }
      }),
      prisma.assessment.findMany({
        where: {
          classId: student.classId,
          institutionId,
          period: { schoolYear }
        },
        include: {
          period: { select: { id: true, number: true } },
          grades: {
            where: { studentId: student.id, institutionId },
            select: { value: true, recoveryGrade: true }
          }
        }
      }),
      prisma.attendance.findMany({
        where: {
          studentId: student.id,
          classId: student.classId,
          institutionId,
          lesson: { period: { schoolYear } }
        },
        select: {
          subjectId: true,
          status: true
        }
      })
    ]);

    const assessmentsBySubject = new Map();
    for (const ass of assessments) {
      if (!assessmentsBySubject.has(ass.subjectId)) {
        assessmentsBySubject.set(ass.subjectId, []);
      }
      assessmentsBySubject.get(ass.subjectId).push(ass);
    }

    const attendanceStatsBySubject = new Map();
    for (const att of attendances) {
      const current = attendanceStatsBySubject.get(att.subjectId) || { total: 0, absences: 0 };
      current.total += 1;
      if (att.status === 'ABSENT') {
        current.absences += 1;
      }
      attendanceStatsBySubject.set(att.subjectId, current);
    }

    const seenSubjectIds = new Set();
    const reportCard = [];

    for (const link of subjectsLinks) {
      const subject = link.subject;
      if (!subject || seenSubjectIds.has(subject.id)) continue;
      seenSubjectIds.add(subject.id);

      const subjectAssessments = assessmentsBySubject.get(subject.id) || [];
      const gradesMap = { '1B': 0, '2B': 0, '3B': 0, '4B': 0 };

      for (const ass of subjectAssessments) {
        const grade = ass.grades[0];
        const periodNum = ass.period?.number || 1;
        const key = `${periodNum}B`;

        if (grade && (grade.value !== null || grade.recoveryGrade !== null)) {
          const val = parseFloat(grade.value) || 0;
          const rec = parseFloat(grade.recoveryGrade) || 0;
          const finalGrade = rec > val ? rec : val;

          gradesMap[key] = (gradesMap[key] || 0) + finalGrade;
        }
      }

      const attStats = attendanceStatsBySubject.get(subject.id) || { total: 0, absences: 0 };

      reportCard.push({
        subject: subject.name,
        grades: gradesMap,
        totalClasses: attStats.total,
        totalAbsences: attStats.absences,
        attendancePercentage:
          attStats.total > 0
            ? Math.round(((attStats.total - attStats.absences) / attStats.total) * 100)
            : 100
      });
    }

    return successResponse(res, reportCard);
  } catch (error) {
    next(error);
  }
});

router.get('/grades', async (req, res, next) => {
  try {
    const institutionId = req.institutionId;
    const student = await getStudent(req.user.id, institutionId);

    const grades = await prisma.grade.findMany({
      where: { studentId: student.id, institutionId },
      include: {
        assessment: {
          include: {
            subject: { select: { id: true, name: true } },
            period: { select: { id: true, name: true, number: true, schoolYear: true } }
          }
        }
      },
      orderBy: { createdAt: 'desc' }
    });

    return successResponse(res, grades);
  } catch (error) {
    next(error);
  }
});

router.get('/attendance', async (req, res, next) => {
  try {
    const institutionId = req.institutionId;
    const student = await getStudent(req.user.id, institutionId);

    const attendances = await prisma.attendance.findMany({
      where: { studentId: student.id, institutionId },
      include: {
        lesson: {
          include: {
            subject: { select: { id: true, name: true } },
            teacher: { select: { id: true, name: true } }
          }
        }
      },
      orderBy: { lesson: { date: 'desc' } }
    });

    return successResponse(res, attendances);
  } catch (error) {
    next(error);
  }
});

router.get('/subjects', async (req, res, next) => {
  try {
    const institutionId = req.institutionId;
    const student = await getStudent(req.user.id, institutionId);

    if (!student.classId) {
      return successResponse(res, []);
    }

    const links = await prisma.teacherClassSubject.findMany({
      where: { classId: student.classId, institutionId },
      include: {
        subject: { select: { id: true, name: true, code: true } },
        teacher: { select: { id: true, name: true } }
      }
    });

    return successResponse(res, links);
  } catch (error) {
    next(error);
  }
});

module.exports = router;