const crypto = require('crypto');
const prisma = require('../utils/prisma');
const { AppError } = require('../utils/AppError');
const { checkTeacherLimit } = require('./planLimitService');
const { hashPassword } = require('./authService');

const parsePositiveInt = (value, label) => {
  const parsed = parseInt(value, 10);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new AppError(`${label} inválido.`, 400);
  }
  return parsed;
};

/**
 * Garante que o professor pertence à instituição e possui vínculo ativo
 * com a turma e disciplina informadas (proteção contra IDOR docente).
 */
const verifyTeacherLink = async (institutionId, teacherId, classId, subjectId) => {
  const instId = parsePositiveInt(institutionId, 'ID da instituição');
  const tId = parsePositiveInt(teacherId, 'ID do professor');
  const cId = parsePositiveInt(classId, 'ID da turma');
  const subId = parsePositiveInt(subjectId, 'ID da disciplina');

  const link = await prisma.teacherClassSubject.findFirst({
    where: {
      institutionId: instId,
      teacherId: tId,
      classId: cId,
      subjectId: subId
    },
    select: { id: true }
  });

  if (!link) {
    throw new AppError(
      'Acesso negado: você não possui vínculo docente com esta turma e disciplina.',
      403
    );
  }

  return link;
};

const getAll = async (institutionId) => {
  const instId = parsePositiveInt(institutionId, 'ID da instituição');

  return prisma.teacher.findMany({
    where: { institutionId: instId },
    select: {
      id: true,
      institutionId: true,
      userId: true,
      name: true,
      identification: true,
      active: true,
      createdAt: true,
      user: {
        select: {
          email: true,
          role: true,
          active: true,
          forcePasswordChange: true
        }
      },
      teacherClassSubjects: {
        where: { institutionId: instId },
        select: {
          id: true,
          classId: true,
          subjectId: true,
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
              name: true
            }
          }
        }
      }
    },
    orderBy: { name: 'asc' }
  });
};

const getById = async (institutionId, id) => {
  const instId = parsePositiveInt(institutionId, 'ID da instituição');
  const teacherId = parsePositiveInt(id, 'ID do professor');

  const teacher = await prisma.teacher.findFirst({
    where: { id: teacherId, institutionId: instId },
    select: {
      id: true,
      institutionId: true,
      userId: true,
      name: true,
      identification: true,
      active: true,
      createdAt: true,
      user: {
        select: {
          email: true,
          active: true,
          forcePasswordChange: true
        }
      }
    }
  });

  if (!teacher) {
    throw new AppError('Professor não encontrado nesta instituição.', 404);
  }

  return teacher;
};

const create = async (institutionId, data) => {
  const instId = parsePositiveInt(institutionId, 'ID da instituição');
  await checkTeacherLimit(instId);

  const name = String(data?.name || '').trim();
  const normalizedEmail = String(data?.email || '').trim().toLowerCase();
  const identification =
    data?.identification !== undefined && data?.identification !== null
      ? String(data.identification).trim() || null
      : null;

  if (name.length < 3) {
    throw new AppError('O nome do professor deve ter pelo menos 3 caracteres.', 400);
  }

  if (!normalizedEmail || !normalizedEmail.includes('@')) {
    throw new AppError('Informe um e-mail válido para o professor.', 400);
  }

  const [existingUser, existingIdentification] = await Promise.all([
    prisma.user.findUnique({
      where: { email: normalizedEmail },
      select: { id: true }
    }),
    identification
      ? prisma.teacher.findFirst({
          where: { institutionId: instId, identification },
          select: { id: true }
        })
      : Promise.resolve(null)
  ]);

  if (existingUser) {
    throw new AppError('Este e-mail já está em uso no sistema.', 409);
  }

  if (existingIdentification) {
    throw new AppError('Já existe um professor cadastrado com esta identificação nesta escola.', 409);
  }

  // Gera senha provisória criptograficamente segura de 6 dígitos
  const generatedPassword = crypto.randomInt(100000, 1000000).toString();
  const hashedPassword = await hashPassword(generatedPassword);

  try {
    return await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          institutionId: instId,
          name,
          email: normalizedEmail,
          password: hashedPassword,
          role: 'TEACHER',
          active: true,
          forcePasswordChange: true
        }
      });

      const newTeacher = await tx.teacher.create({
        data: {
          institutionId: instId,
          userId: user.id,
          name,
          identification,
          active: true
        },
        select: {
          id: true,
          institutionId: true,
          userId: true,
          name: true,
          identification: true,
          active: true,
          createdAt: true,
          user: {
            select: {
              email: true,
              active: true,
              forcePasswordChange: true
            }
          }
        }
      });

      return { ...newTeacher, generatedPassword };
    });
  } catch (error) {
    if (error.code === 'P2002') {
      throw new AppError('Já existe um cadastro com este e-mail ou identificação.', 409);
    }
    throw error;
  }
};

const update = async (institutionId, id, data) => {
  const instId = parsePositiveInt(institutionId, 'ID da instituição');
  const teacher = await getById(instId, id);

  const nextName =
    data?.name !== undefined ? String(data.name).trim() : undefined;

  if (nextName !== undefined && nextName.length < 3) {
    throw new AppError('O nome do professor deve ter pelo menos 3 caracteres.', 400);
  }

  const nextIdentification =
    data?.identification !== undefined
      ? (data.identification === null ? null : String(data.identification).trim() || null)
      : undefined;

  if (nextIdentification) {
    const duplicateIdent = await prisma.teacher.findFirst({
      where: {
        institutionId: instId,
        identification: nextIdentification,
        id: { not: teacher.id }
      },
      select: { id: true }
    });

    if (duplicateIdent) {
      throw new AppError('Já existe outro professor com esta identificação nesta escola.', 409);
    }
  }

  const nextActive =
    data?.active !== undefined ? Boolean(data.active) : undefined;

  return prisma.$transaction(async (tx) => {
    if (teacher.userId && (nextName !== undefined || nextActive !== undefined)) {
      await tx.user.updateMany({
        where: { id: teacher.userId, institutionId: instId },
        data: {
          ...(nextName !== undefined ? { name: nextName } : {}),
          ...(nextActive !== undefined ? { active: nextActive } : {})
        }
      });
    }

    await tx.teacher.updateMany({
      where: { id: teacher.id, institutionId: instId },
      data: {
        ...(nextName !== undefined ? { name: nextName } : {}),
        ...(nextIdentification !== undefined ? { identification: nextIdentification } : {}),
        ...(nextActive !== undefined ? { active: nextActive } : {})
      }
    });

    return tx.teacher.findFirst({
      where: { id: teacher.id, institutionId: instId },
      select: {
        id: true,
        institutionId: true,
        userId: true,
        name: true,
        identification: true,
        active: true,
        createdAt: true,
        user: {
          select: {
            email: true,
            active: true,
            forcePasswordChange: true
          }
        }
      }
    });
  });
};

const remove = async (institutionId, id) => {
  const instId = parsePositiveInt(institutionId, 'ID da instituição');
  const teacher = await getById(instId, id);

  const [linksCount, lessonsCount, assessmentsCount, submissionsCount] = await Promise.all([
    prisma.teacherClassSubject.count({
      where: { teacherId: teacher.id, institutionId: instId }
    }),
    prisma.lesson.count({
      where: { teacherId: teacher.id, institutionId: instId }
    }),
    prisma.assessment.count({
      where: { teacherId: teacher.id, institutionId: instId }
    }),
    prisma.teacherDiarySubmission.count({
      where: { teacherId: teacher.id, institutionId: instId }
    })
  ]);

  if (linksCount > 0) {
    throw new AppError(
      'Não é possível excluir um professor que possui turmas/disciplinas vinculadas. Remova os vínculos primeiro.',
      400
    );
  }

  if (lessonsCount > 0 || assessmentsCount > 0 || submissionsCount > 0) {
    throw new AppError(
      'Este professor possui aulas, avaliações ou diários registrados no histórico escolar e não pode ser excluído. Desative o cadastro para bloquear o acesso.',
      400
    );
  }

  return prisma.$transaction(async (tx) => {
    await tx.teacher.deleteMany({
      where: { id: teacher.id, institutionId: instId }
    });

    if (teacher.userId) {
      await tx.user.deleteMany({
        where: { id: teacher.userId, institutionId: instId }
      });
    }
  });
};

module.exports = {
  verifyTeacherLink,
  getAll,
  getById,
  create,
  update,
  remove
};