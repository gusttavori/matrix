const express = require('express');
const { successResponse } = require('../utils/apiResponse');
const prisma = require('../utils/prisma');
const { AppError } = require('../utils/AppError');
const { authMiddleware } = require('../middlewares/authMiddleware');
const { tenantMiddleware } = require('../middlewares/tenantMiddleware');
const { requireRole } = require('../middlewares/requireRole');

const router = express.Router();

router.use(authMiddleware, tenantMiddleware);

// 1. Listar períodos acadêmicos da instituição
router.get('/periods', requireRole('ADMIN', 'SECRETARY', 'TEACHER'), async (req, res, next) => {
  try {
    const institutionId = req.institutionId;
    const { schoolYear } = req.query;
    const year = schoolYear ? parseInt(schoolYear, 10) : new Date().getFullYear();

    if (Number.isNaN(year)) {
      throw new AppError('Ano letivo inválido.', 400);
    }

    const periods = await prisma.academicPeriod.findMany({
      where: {
        institutionId,
        schoolYear: year
      },
      orderBy: { number: 'asc' }
    });

    return successResponse(res, periods);
  } catch (error) {
    next(error);
  }
});

// 2. Entrega do diário pelo professor (ou registro administrativo)
router.post('/submit-diary', requireRole('TEACHER', 'ADMIN', 'SECRETARY'), async (req, res, next) => {
  try {
    const institutionId = req.institutionId;
    const userId = req.user.id;
    const cId = parseInt(req.body.classId, 10);
    const sId = parseInt(req.body.subjectId, 10);
    const pId = parseInt(req.body.periodId, 10);

    if (!Number.isInteger(cId) || !Number.isInteger(sId) || !Number.isInteger(pId)) {
      throw new AppError('Informações inválidas ou incompletas para entrega do diário.', 400);
    }

    const [classEntity, subjectEntity, periodEntity] = await Promise.all([
      prisma.class.findFirst({ where: { id: cId, institutionId } }),
      prisma.subject.findFirst({ where: { id: sId, institutionId } }),
      prisma.academicPeriod.findFirst({ where: { id: pId, institutionId } })
    ]);

    if (!classEntity || !subjectEntity || !periodEntity) {
      throw new AppError('Turma, disciplina ou período não encontrado nesta instituição.', 404);
    }

    if (periodEntity.isClosed) {
      throw new AppError('Este período acadêmico já está fechado.', 403);
    }

    let teacherId = null;

    if (req.user.role === 'TEACHER') {
      const teacher = await prisma.teacher.findFirst({
        where: { userId, institutionId }
      });

      if (!teacher) {
        throw new AppError('Perfil de professor não encontrado nesta instituição.', 403);
      }

      if (prisma.classSubject) {
        const link = await prisma.classSubject.findFirst({
          where: { classId: cId, subjectId: sId, teacherId: teacher.id }
        });
        if (!link) {
          throw new AppError('Você não está vinculado a esta turma e disciplina.', 403);
        }
      } else if (prisma.teacherSubject) {
        const link = await prisma.teacherSubject.findFirst({
          where: { classId: cId, subjectId: sId, teacherId: teacher.id }
        });
        if (!link) {
          throw new AppError('Você não está vinculado a esta turma e disciplina.', 403);
        }
      }

      teacherId = teacher.id;
    } else if (req.body.teacherId) {
      const targetTeacher = await prisma.teacher.findFirst({
        where: { id: parseInt(req.body.teacherId, 10), institutionId }
      });
      if (!targetTeacher) {
        throw new AppError('Professor informado não pertence a esta instituição.', 404);
      }
      teacherId = targetTeacher.id;
    }

    if (teacherId) {
      const existing = await prisma.teacherDiarySubmission.findFirst({
        where: {
          institutionId,
          teacherId,
          classId: cId,
          subjectId: sId,
          periodId: pId
        }
      });

      if (!existing) {
        await prisma.teacherDiarySubmission.create({
          data: {
            institutionId,
            teacherId,
            classId: cId,
            subjectId: sId,
            periodId: pId
          }
        });
      }
    }

    return successResponse(
      res,
      {
        submitted: true,
        submittedAt: new Date(),
        submittedBy: userId
      },
      'Diário entregue com sucesso à secretaria!'
    );
  } catch (error) {
    next(error);
  }
});

// 3. Ação da Secretaria / Admin: Fechar ou Reabrir a Unidade Globalmente
router.post('/periods/:id/toggle-status', requireRole('ADMIN', 'SECRETARY'), async (req, res, next) => {
  try {
    const institutionId = req.institutionId;
    const periodId = parseInt(req.params.id, 10);

    if (!Number.isInteger(periodId)) {
      throw new AppError('ID de período inválido.', 400);
    }

    let { isClosed } = req.body;
    if (typeof isClosed === 'string') {
      isClosed = isClosed === 'true';
    }

    if (typeof isClosed !== 'boolean') {
      throw new AppError('O status isClosed deve ser um booleano (true ou false).', 400);
    }

    const period = await prisma.academicPeriod.findFirst({
      where: {
        id: periodId,
        institutionId
      }
    });

    if (!period) {
      throw new AppError('Período acadêmico não encontrado.', 404);
    }

    const updatedPeriod = await prisma.academicPeriod.update({
      where: { id: period.id },
      data: {
        isClosed,
        closedAt: isClosed ? new Date() : null,
        closedBy: isClosed ? req.user.id : null
      }
    });

    const statusMsg = isClosed ? 'fechada globalmente' : 'reaberta';
    return successResponse(res, updatedPeriod, `Unidade ${statusMsg} com sucesso!`);
  } catch (error) {
    next(error);
  }
});

module.exports = router;