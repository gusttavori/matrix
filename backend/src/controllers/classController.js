const prisma = require('../utils/prisma');
const { AppError } = require('../utils/AppError');
const { checkClassLimit } = require('../services/planLimitService');

const parsePositiveInt = (value, label) => {
  const parsed = parseInt(value, 10);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new AppError(`${label} inválido.`, 400);
  }
  return parsed;
};

const sanitizeClassPayload = (rawData) => {
  const { id: _id, institutionId: _institutionId, ...rest } = rawData || {};
  const cleaned = { ...rest };

  if (typeof cleaned.name === 'string') {
    cleaned.name = cleaned.name.trim();
  }
  if (typeof cleaned.grade === 'string') {
    cleaned.grade = cleaned.grade.trim();
  }
  if (typeof cleaned.shift === 'string') {
    cleaned.shift = cleaned.shift.trim();
  }
  if (cleaned.schoolYear !== undefined) {
    cleaned.schoolYear = parsePositiveInt(cleaned.schoolYear, 'Ano letivo');
  }

  return cleaned;
};

const getAll = async (institutionId) => {
  const instId = parsePositiveInt(institutionId, 'ID da instituição');

  return prisma.class.findMany({
    where: { institutionId: instId },
    include: {
      _count: {
        select: { students: true }
      }
    },
    orderBy: [{ schoolYear: 'desc' }, { grade: 'asc' }, { name: 'asc' }]
  });
};

const getById = async (institutionId, id) => {
  const instId = parsePositiveInt(institutionId, 'ID da instituição');
  const classId = parsePositiveInt(id, 'ID da turma');

  const targetClass = await prisma.class.findFirst({
    where: { id: classId, institutionId: instId },
    include: {
      _count: {
        select: { students: true }
      }
    }
  });

  if (!targetClass) {
    throw new AppError('Turma não encontrada nesta instituição.', 404);
  }

  return targetClass;
};

const create = async (institutionId, data) => {
  const instId = parsePositiveInt(institutionId, 'ID da instituição');
  await checkClassLimit(instId);

  const safeData = sanitizeClassPayload(data);

  const exists = await prisma.class.findFirst({
    where: {
      institutionId: instId,
      name: { equals: safeData.name, mode: 'insensitive' },
      schoolYear: safeData.schoolYear
    },
    select: { id: true }
  });

  if (exists) {
    throw new AppError('Já existe uma turma com este nome neste ano letivo.', 409);
  }

  try {
    return await prisma.class.create({
      data: {
        ...safeData,
        institutionId: instId
      }
    });
  } catch (error) {
    if (error.code === 'P2002') {
      throw new AppError('Já existe uma turma com este nome neste ano letivo.', 409);
    }
    throw error;
  }
};

const update = async (institutionId, id, data) => {
  const instId = parsePositiveInt(institutionId, 'ID da instituição');
  const currentClass = await getById(instId, id);
  const safeData = sanitizeClassPayload(data);

  const targetName = safeData.name !== undefined ? safeData.name : currentClass.name;
  const targetSchoolYear =
    safeData.schoolYear !== undefined ? safeData.schoolYear : currentClass.schoolYear;

  if (safeData.name !== undefined || safeData.schoolYear !== undefined) {
    const exists = await prisma.class.findFirst({
      where: {
        institutionId: instId,
        name: { equals: targetName, mode: 'insensitive' },
        schoolYear: targetSchoolYear,
        id: { not: currentClass.id }
      },
      select: { id: true }
    });

    if (exists) {
      throw new AppError('Já existe outra turma com este nome neste ano letivo.', 409);
    }
  }

  try {
    await prisma.class.updateMany({
      where: { id: currentClass.id, institutionId: instId },
      data: safeData
    });

    return getById(instId, currentClass.id);
  } catch (error) {
    if (error.code === 'P2002') {
      throw new AppError('Já existe outra turma com este nome neste ano letivo.', 409);
    }
    throw error;
  }
};

const remove = async (institutionId, id) => {
  const instId = parsePositiveInt(institutionId, 'ID da instituição');
  const currentClass = await getById(instId, id);

  const [studentsCount, linksCount, lessonsCount, assessmentsCount] = await Promise.all([
    prisma.student.count({
      where: { classId: currentClass.id, institutionId: instId }
    }),
    prisma.teacherClassSubject.count({
      where: { classId: currentClass.id, institutionId: instId }
    }),
    prisma.lesson.count({
      where: { classId: currentClass.id, institutionId: instId }
    }),
    prisma.assessment.count({
      where: { classId: currentClass.id, institutionId: instId }
    })
  ]);

  if (studentsCount > 0) {
    throw new AppError(
      'Não é possível excluir uma turma que possui alunos vinculados. Transfira ou desvincule os alunos primeiro.',
      400
    );
  }

  if (linksCount > 0) {
    throw new AppError(
      'Não é possível excluir uma turma que possui disciplinas/professores vinculados. Remova os vínculos primeiro.',
      400
    );
  }

  if (lessonsCount > 0 || assessmentsCount > 0) {
    throw new AppError(
      'Esta turma possui aulas ou avaliações registradas no histórico escolar e não pode ser excluída.',
      400
    );
  }

  await prisma.class.deleteMany({
    where: { id: currentClass.id, institutionId: instId }
  });
};

module.exports = {
  getAll,
  getById,
  create,
  update,
  remove
};