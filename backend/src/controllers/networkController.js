const { z } = require('zod');
const prisma = require('../utils/prisma');
const { successResponse } = require('../utils/apiResponse');
const { hashPassword } = require('../services/authService');
const { AppError } = require('../utils/AppError');

const createNetworkSchoolSchema = z.object({
  name: z.string().trim().min(3, 'O nome oficial da escola deve ter pelo menos 3 caracteres.'),
  tradeName: z.string().trim().optional().nullable(),
  document: z.string().trim().optional().nullable(),
  email: z.string().trim().email('E-mail institucional inválido.').optional().nullable().or(z.literal('')),
  phone: z.string().trim().optional().nullable(),
  city: z.string().trim().min(2, 'A cidade é obrigatória.').optional().nullable(),
  state: z.string().trim().max(2, 'UF inválida.').optional().nullable(),
  type: z.enum(['PUBLIC', 'PRIVATE']).optional().default('PUBLIC'),
  adminName: z.string().trim().min(3, 'O nome do diretor/gestor deve ter pelo menos 3 caracteres.'),
  adminEmail: z.string().trim().email('O e-mail do diretor/gestor é inválido.'),
  adminPassword: z.string().min(6, 'A senha provisória do gestor deve ter no mínimo 6 caracteres.')
});

const getDashboardData = async (req, res, next) => {
  try {
    const networkId = parseInt(req.networkId, 10);
    if (!Number.isInteger(networkId) || networkId <= 0) {
      throw new AppError('Rede de ensino não identificada.', 403);
    }

    const schoolsList = await prisma.institution.findMany({
      where: { networkId, active: true },
      select: {
        id: true,
        name: true,
        tradeName: true,
        city: true,
        state: true,
        type: true,
        _count: {
          select: {
            students: { where: { status: 'ACTIVE' } },
            teachers: { where: { active: true } }
          }
        }
      },
      orderBy: { name: 'asc' }
    });

    let totalStudents = 0;
    let totalTeachers = 0;

    const mappedSchools = schoolsList.map((school) => {
      const studentsCount = school._count.students;
      const teachersCount = school._count.teachers;

      totalStudents += studentsCount;
      totalTeachers += teachersCount;

      return {
        id: school.id,
        name: school.name,
        tradeName: school.tradeName,
        city: school.city,
        state: school.state,
        type: school.type,
        totalStudents: studentsCount,
        totalTeachers: teachersCount
      };
    });

    return successResponse(res, {
      overview: {
        totalInstitutions: schoolsList.length,
        totalStudents,
        totalTeachers
      },
      schools: mappedSchools
    });
  } catch (error) {
    next(error);
  }
};

const getInstitutionDeepDetails = async (req, res, next) => {
  try {
    const networkId = parseInt(req.networkId, 10);
    const institutionId = parseInt(req.params.institutionId, 10);

    if (!Number.isInteger(networkId) || networkId <= 0) {
      throw new AppError('Rede de ensino não identificada.', 403);
    }

    if (!Number.isInteger(institutionId) || institutionId <= 0) {
      throw new AppError('ID da instituição inválido.', 400);
    }

    const institution = await prisma.institution.findFirst({
      where: {
        id: institutionId,
        networkId
      },
      select: {
        id: true,
        networkId: true,
        name: true,
        tradeName: true,
        document: true,
        email: true,
        phone: true,
        city: true,
        state: true,
        type: true,
        active: true,
        createdAt: true,
        students: {
          select: {
            id: true,
            name: true,
            enrollment: true,
            shift: true,
            status: true,
            classId: true,
            class: {
              select: {
                id: true,
                name: true,
                grade: true,
                shift: true,
                schoolYear: true
              }
            }
          },
          orderBy: { name: 'asc' }
        },
        teachers: {
          select: {
            id: true,
            name: true,
            identification: true,
            active: true,
            user: {
              select: { email: true }
            },
            teacherClassSubjects: {
              select: {
                id: true,
                subject: {
                  select: { id: true, name: true }
                },
                class: {
                  select: { id: true, name: true, grade: true, schoolYear: true }
                }
              }
            }
          },
          orderBy: { name: 'asc' }
        },
        classes: {
          select: {
            id: true,
            name: true,
            grade: true,
            shift: true,
            schoolYear: true,
            _count: {
              select: {
                students: { where: { status: 'ACTIVE' } }
              }
            }
          },
          orderBy: [{ schoolYear: 'desc' }, { name: 'asc' }]
        },
        academicPeriods: {
          select: {
            id: true,
            name: true,
            number: true,
            schoolYear: true,
            startDate: true,
            endDate: true,
            isClosed: true
          },
          orderBy: [{ schoolYear: 'desc' }, { number: 'asc' }]
        },
        subscriptions: {
          select: {
            id: true,
            status: true,
            createdAt: true,
            plan: {
              select: {
                id: true,
                name: true,
                studentLimit: true
              }
            }
          },
          orderBy: { createdAt: 'desc' }
        }
      }
    });

    if (!institution) {
      throw new AppError('Instituição não encontrada ou não pertence à sua rede.', 404);
    }

    return successResponse(res, institution);
  } catch (error) {
    next(error);
  }
};

const createNetworkSchool = async (req, res, next) => {
  try {
    const networkId = parseInt(req.networkId, 10);
    if (!Number.isInteger(networkId) || networkId <= 0) {
      throw new AppError('Rede de ensino não identificada.', 403);
    }

    const validated = createNetworkSchoolSchema.parse(req.body);
    const normalizedAdminEmail = validated.adminEmail.toLowerCase();
    const normalizedSchoolEmail = validated.email ? validated.email.toLowerCase() : null;

    const [network, existingUser, defaultPlan] = await Promise.all([
      prisma.network.findUnique({
        where: { id: networkId },
        include: {
          _count: { select: { institutions: true } }
        }
      }),
      prisma.user.findUnique({
        where: { email: normalizedAdminEmail },
        select: { id: true }
      }),
      prisma.plan.findFirst({
        where: { active: true },
        orderBy: { id: 'asc' }
      })
    ]);

    if (!network) {
      throw new AppError('Rede de Ensino não encontrada.', 404);
    }

    if (
      typeof network.maxInstitutions === 'number' &&
      network._count.institutions >= network.maxInstitutions
    ) {
      throw new AppError(
        `Limite de unidades excedido. Sua rede atingiu o máximo de ${network.maxInstitutions} escolas contratadas.`,
        403
      );
    }

    if (existingUser) {
      throw new AppError('O e-mail do gestor/diretor já está em uso.', 400);
    }

    if (!defaultPlan) {
      throw new AppError('Nenhum plano ativo configurado no sistema.', 400);
    }

    const hashedPassword = await hashPassword(validated.adminPassword);

    const result = await prisma.$transaction(async (tx) => {
      const school = await tx.institution.create({
        data: {
          networkId,
          name: validated.name,
          tradeName: validated.tradeName || null,
          document: validated.document || null,
          email: normalizedSchoolEmail,
          phone: validated.phone || null,
          city: validated.city || null,
          state: validated.state ? validated.state.toUpperCase() : null,
          type: validated.type,
          active: true
        }
      });

      await tx.user.create({
        data: {
          institutionId: school.id,
          name: validated.adminName,
          email: normalizedAdminEmail,
          password: hashedPassword,
          role: 'ADMIN',
          forcePasswordChange: true,
          active: true
        }
      });

      await tx.subscription.create({
        data: {
          institutionId: school.id,
          planId: defaultPlan.id,
          status: 'ACTIVE'
        }
      });

      return school;
    });

    return successResponse(res, result, 'Unidade Escolar e Gestor criados com sucesso!', 201);
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getDashboardData,
  getInstitutionDeepDetails,
  createNetworkSchool
};