const prisma = require('../utils/prisma');
const { AppError } = require('../utils/AppError');

const parsePositiveInt = (value, label) => {
  const parsed = parseInt(value, 10);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new AppError(`${label} inválido.`, 400);
  }
  return parsed;
};

const getAll = async (institutionId) => {
  const instId = parsePositiveInt(institutionId, 'ID da instituição');

  return prisma.teacherClassSubject.findMany({
    where: { institutionId: instId },
    select: {
      id: true,
      institutionId: true,
      teacherId: true,
      classId: true,
      subjectId: true,
      createdAt: true,
      teacher: {
        select: {
          id: true,
          name: true,
          identification: true,
          active: true
        }
      },
      class: {
        select: {
          id: true,
          name: true,
          grade: true,
          shift: true,
          schoolYear: true
        }
      },
      subject: {
        select: {
          id: true,
          name: true,
          grade: true,
          active: true
        }
      }
    },
    orderBy: [
      { class: { schoolYear: 'desc' } },
      { class: { grade: 'asc' } },
      { class: { name: 'asc' } },
      { subject: { name: 'asc' } }
    ]
  });
};

const create = async (institutionId, data) => {
  const instId = parsePositiveInt(institutionId, 'ID da instituição');
  const teacherId = parsePositiveInt(data?.teacherId, 'ID do professor');
  const classId = parsePositiveInt(data?.classId, 'ID da turma');
  const subjectId = parsePositiveInt(data?.subjectId, 'ID da disciplina');

  const [teacher, cls, subject] = await Promise.all([
    prisma.teacher.findFirst({
      where: { id: teacherId, institutionId: instId },
      select: { id: true, active: true }
    }),
    prisma.class.findFirst({
      where: { id: classId, institutionId: instId },
      select: { id: true }
    }),
    prisma.subject.findFirst({
      where: { id: subjectId, institutionId: instId },
      select: { id: true, active: true }
    })
  ]);

  if (!teacher) {
    throw new AppError('Professor não encontrado nesta instituição.', 404);
  }
  if (teacher.active === false) {
    throw new AppError('Não é possível vincular um professor inativo.', 400);
  }

  if (!cls) {
    throw new AppError('Turma não encontrada nesta instituição.', 404);
  }

  if (!subject) {
    throw new AppError('Disciplina não encontrada nesta instituição.', 404);
  }
  if (subject.active === false) {
    throw new AppError('Não é possível vincular uma disciplina inativa.', 400);
  }

  const exists = await prisma.teacherClassSubject.findFirst({
    where: { institutionId: instId, classId, subjectId },
    select: { id: true, teacherId: true }
  });

  if (exists) {
    if (exists.teacherId === teacherId) {
      throw new AppError('Este professor já está vinculado a esta turma e disciplina.', 409);
    }
    throw new AppError('Outro professor já está vinculado a esta turma e disciplina.', 409);
  }

  try {
    return await prisma.teacherClassSubject.create({
      data: {
        institutionId: instId,
        teacherId,
        classId,
        subjectId
      },
      select: {
        id: true,
        institutionId: true,
        teacherId: true,
        classId: true,
        subjectId: true,
        createdAt: true,
        teacher: {
          select: {
            id: true,
            name: true,
            identification: true,
            active: true
          }
        },
        class: {
          select: {
            id: true,
            name: true,
            grade: true,
            shift: true,
            schoolYear: true
          }
        },
        subject: {
          select: {
            id: true,
            name: true,
            grade: true,
            active: true
          }
        }
      }
    });
  } catch (error) {
    if (error.code === 'P2002') {
      throw new AppError('Já existe um vínculo cadastrado para esta turma e disciplina.', 409);
    }
    throw error;
  }
};

const remove = async (institutionId, id) => {
  const instId = parsePositiveInt(institutionId, 'ID da instituição');
  const linkId = parsePositiveInt(id, 'ID do vínculo');

  const link = await prisma.teacherClassSubject.findFirst({
    where: { id: linkId, institutionId: instId },
    select: {
      id: true,
      teacherId: true,
      classId: true,
      subjectId: true
    }
  });

  if (!link) {
    throw new AppError('Vínculo não encontrado nesta instituição.', 404);
  }

  const [lessonsCount, assessmentsCount, submissionsCount] = await Promise.all([
    prisma.lesson.count({
      where: {
        institutionId: instId,
        teacherId: link.teacherId,
        classId: link.classId,
        subjectId: link.subjectId
      }
    }),
    prisma.assessment.count({
      where: {
        institutionId: instId,
        teacherId: link.teacherId,
        classId: link.classId,
        subjectId: link.subjectId
      }
    }),
    prisma.teacherDiarySubmission.count({
      where: {
        institutionId: instId,
        teacherId: link.teacherId,
        classId: link.classId,
        subjectId: link.subjectId
      }
    })
  ]);

  if (lessonsCount > 0 || assessmentsCount > 0 || submissionsCount > 0) {
    throw new AppError(
      'Não é possível excluir este vínculo pois já existem aulas, avaliações ou diários registrados para este professor nesta turma e disciplina.',
      400
    );
  }

  await prisma.teacherClassSubject.deleteMany({
    where: { id: link.id, institutionId: instId }
  });
};

module.exports = {
  getAll,
  create,
  remove
};