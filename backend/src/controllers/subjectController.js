const prisma = require('../utils/prisma');
const { AppError } = require('../utils/AppError');

const parsePositiveInt = (value, label) => {
  const parsed = parseInt(value, 10);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new AppError(`${label} inválido.`, 400);
  }
  return parsed;
};

const sanitizeSubjectPayload = (rawData) => {
  const { id: _id, institutionId: _institutionId, ...rest } = rawData || {};
  const cleaned = { ...rest };

  if (typeof cleaned.name === 'string') {
    cleaned.name = cleaned.name.trim();
  }
  if (typeof cleaned.grade === 'string') {
    cleaned.grade = cleaned.grade.trim();
  }
  if (cleaned.active !== undefined) {
    cleaned.active = Boolean(cleaned.active);
  }

  return cleaned;
};

const getAll = async (institutionId) => {
  const instId = parsePositiveInt(institutionId, 'ID da instituição');

  return prisma.subject.findMany({
    where: { institutionId: instId },
    orderBy: [{ grade: 'asc' }, { name: 'asc' }]
  });
};

const getById = async (institutionId, id) => {
  const instId = parsePositiveInt(institutionId, 'ID da instituição');
  const subjectId = parsePositiveInt(id, 'ID da disciplina');

  const subject = await prisma.subject.findFirst({
    where: { id: subjectId, institutionId: instId }
  });

  if (!subject) {
    throw new AppError('Disciplina não encontrada nesta instituição.', 404);
  }

  return subject;
};

const create = async (institutionId, data) => {
  const instId = parsePositiveInt(institutionId, 'ID da instituição');
  const safeData = sanitizeSubjectPayload(data);

  const exists = await prisma.subject.findFirst({
    where: {
      institutionId: instId,
      name: { equals: safeData.name, mode: 'insensitive' },
      grade: { equals: safeData.grade, mode: 'insensitive' }
    },
    select: { id: true }
  });

  if (exists) {
    throw new AppError('Já existe uma disciplina com este nome nesta série.', 409);
  }

  try {
    return await prisma.subject.create({
      data: {
        ...safeData,
        institutionId: instId
      }
    });
  } catch (error) {
    if (error.code === 'P2002') {
      throw new AppError('Já existe uma disciplina com este nome nesta série.', 409);
    }
    throw error;
  }
};

const createBulk = async (institutionId, data) => {
  const instId = parsePositiveInt(institutionId, 'ID da instituição');
  const cleanName = String(data?.name || '').trim();
  const rawGrades = Array.isArray(data?.grades) ? data.grades : [];

  const uniqueGrades = Array.from(
    new Set(rawGrades.map((g) => String(g || '').trim()).filter(Boolean))
  );

  if (!cleanName || uniqueGrades.length === 0) {
    throw new AppError('Informe o nome da disciplina e selecione ao menos uma série.', 400);
  }

  const existing = await prisma.subject.findMany({
    where: {
      institutionId: instId,
      name: { equals: cleanName, mode: 'insensitive' },
      grade: { in: uniqueGrades }
    },
    select: { grade: true }
  });

  const existingNormalized = new Set(existing.map((e) => e.grade.trim().toLowerCase()));
  const toCreate = uniqueGrades
    .filter((g) => !existingNormalized.has(g.toLowerCase()))
    .map((g) => ({
      institutionId: instId,
      name: cleanName,
      grade: g,
      active: true
    }));

  if (toCreate.length === 0) {
    throw new AppError('Esta disciplina já está cadastrada para todas as séries selecionadas.', 400);
  }

  try {
    return await prisma.subject.createMany({ data: toCreate });
  } catch (error) {
    if (error.code === 'P2002') {
      throw new AppError('Conflito ao cadastrar disciplinas duplicadas.', 409);
    }
    throw error;
  }
};

const update = async (institutionId, id, data) => {
  const instId = parsePositiveInt(institutionId, 'ID da instituição');
  const currentSubject = await getById(instId, id);
  const safeData = sanitizeSubjectPayload(data);

  const targetName = safeData.name !== undefined ? safeData.name : currentSubject.name;
  const targetGrade = safeData.grade !== undefined ? safeData.grade : currentSubject.grade;

  if (safeData.name !== undefined || safeData.grade !== undefined) {
    const exists = await prisma.subject.findFirst({
      where: {
        institutionId: instId,
        name: { equals: targetName, mode: 'insensitive' },
        grade: { equals: targetGrade, mode: 'insensitive' },
        id: { not: currentSubject.id }
      },
      select: { id: true }
    });

    if (exists) {
      throw new AppError('Já existe outra disciplina com este nome nesta série.', 409);
    }
  }

  try {
    await prisma.subject.updateMany({
      where: { id: currentSubject.id, institutionId: instId },
      data: safeData
    });

    return getById(instId, currentSubject.id);
  } catch (error) {
    if (error.code === 'P2002') {
      throw new AppError('Já existe outra disciplina com este nome nesta série.', 409);
    }
    throw error;
  }
};

const remove = async (institutionId, id) => {
  const instId = parsePositiveInt(institutionId, 'ID da instituição');
  const currentSubject = await getById(instId, id);

  const [linksCount, lessonsCount, assessmentsCount] = await Promise.all([
    prisma.teacherClassSubject.count({
      where: { subjectId: currentSubject.id, institutionId: instId }
    }),
    prisma.lesson.count({
      where: { subjectId: currentSubject.id, institutionId: instId }
    }),
    prisma.assessment.count({
      where: { subjectId: currentSubject.id, institutionId: instId }
    })
  ]);

  if (linksCount > 0) {
    throw new AppError(
      'Não é possível excluir uma disciplina que possui professores vinculados. Remova os vínculos primeiro.',
      400
    );
  }

  if (lessonsCount > 0 || assessmentsCount > 0) {
    throw new AppError(
      'Esta disciplina possui aulas ou avaliações registradas no histórico escolar e não pode ser excluída.',
      400
    );
  }

  await prisma.subject.deleteMany({
    where: { id: currentSubject.id, institutionId: instId }
  });
};

module.exports = {
  getAll,
  getById,
  create,
  createBulk,
  update,
  remove
};