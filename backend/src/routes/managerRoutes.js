const express = require('express');
const { successResponse } = require('../utils/apiResponse');
const prisma = require('../utils/prisma');
const { AppError } = require('../utils/AppError');
const jwt = require('jsonwebtoken');

const router = express.Router();

// Middleware de Autenticação Inline
const authMiddleware = (req, res, next) => {
  try {
    let token = req.headers.authorization;
    if (!token || !token.startsWith('Bearer ')) throw new AppError('Não autorizado', 401);
    
    const decoded = jwt.verify(token.split(' ')[1], process.env.JWT_SECRET);
    req.user = decoded;
    req.institutionId = decoded.institutionId;
    next();
  } catch (error) { next(new AppError('Sessão inválida', 401)); }
};

// Middleware de Permissão (Apenas ADMIN e SECRETARY)
const requireManager = (req, res, next) => {
  if (!req.user || !['ADMIN', 'SECRETARY'].includes(req.user.role)) {
    return next(new AppError('Acesso negado: Exclusivo para gestão.', 403));
  }
  next();
};

router.use(authMiddleware);
router.use(requireManager);

// ROTA 1: Visão Global de uma Turma (Notas e Faltas de todas as disciplinas)
router.get('/class/:classId/overview', async (req, res, next) => {
  try {
    const { classId } = req.params;
    const { periodId } = req.query;
    const institutionId = req.institutionId;

    // 1. Busca os alunos da turma em ordem alfabética
    const students = await prisma.student.findMany({
      where: { classId: parseInt(classId, 10), institutionId, status: 'ACTIVE' },
      select: { id: true, name: true, enrollment: true },
      orderBy: { name: 'asc' } 
    });

    // 2. Constrói os filtros de forma segura
    const assessmentFilter = { classId: parseInt(classId, 10) };
    const lessonFilter = { classId: parseInt(classId, 10) };

    // Só aplica o filtro de período se ele realmente existir e for válido
    if (periodId && periodId !== 'undefined' && periodId !== '') {
      assessmentFilter.periodId = parseInt(periodId, 10);
      lessonFilter.periodId = parseInt(periodId, 10);
    }

    // 3. Busca APENAS as disciplinas que pertencem a esta turma específica
    const subjects = await prisma.subject.findMany({
      where: { 
        institutionId,
        teacherClassSubjects: {
          some: { classId: parseInt(classId, 10) }
        }
      },
      select: {
        id: true,
        name: true,
        assessments: {
          where: assessmentFilter,
          select: {
            id: true,
            maxGrade: true,
            isRecovery: true,
            grades: {
              select: { studentId: true, value: true, recoveryGrade: true, status: true }
            }
          }
        },
        lessons: {
          where: lessonFilter,
          select: {
            id: true,
            date: true,
            attendances: {
              select: { studentId: true, status: true }
            }
          }
        }
      },
      orderBy: { name: 'asc' }
    });

    return successResponse(res, {
      students,
      academicData: subjects.map(sub => ({
        subjectId: sub.id,
        subjectName: sub.name,
        assessments: sub.assessments,
        lessons: sub.lessons
      }))
    }, 'Visão global carregada com sucesso.');
  } catch (error) { 
    next(error); 
  }
});

module.exports = router;