const crypto = require('crypto');
const prisma = require('../utils/prisma');
const { AppError } = require('../utils/AppError');
const { hashPassword } = require('../services/authService');

const generateTempPassword = () => `Mx#${crypto.randomBytes(4).toString('hex')}`;

const verifySuperAdmin = async (req) => {
  const userId = req.userId || req.user?.userId || req.user?.id;

  if (!userId) {
    throw new AppError('Usuário não autenticado.', 401);
  }

  const currentUser = await prisma.user.findUnique({
    where: { id: Number(userId) }
  });

  if (!currentUser || currentUser.role !== 'SUPER_ADMIN' || !currentUser.active) {
    throw new AppError('Acesso negado. Apenas Diretoria Matrix.', 403);
  }

  return currentUser;
};

exports.getMetrics = async (req, res, next) => {
  try {
    const currentUser = await verifySuperAdmin(req);
    const masterInstitutionId = currentUser.institutionId || 0;

    const [institutionsCount, networksCount, studentsCount, teachersCount, activeSubscriptions] =
      await Promise.all([
        prisma.institution.count({
          where: { id: { not: masterInstitutionId }, active: true }
        }),
        prisma.network.count({
          where: { active: true }
        }),
        prisma.student.count(),
        prisma.teacher.count(),
        prisma.subscription.findMany({
          where: { status: 'ACTIVE', institutionId: { not: masterInstitutionId } },
          include: { plan: true }
        })
      ]);

    const mrr = activeSubscriptions.reduce((acc, sub) => acc + Number(sub.plan?.price || 0), 0);

    return res.json({
      success: true,
      data: {
        totalInstitutions: institutionsCount,
        totalNetworks: networksCount,
        totalStudents: studentsCount,
        totalTeachers: teachersCount,
        mrr
      }
    });
  } catch (error) {
    next(error);
  }
};

exports.getAllNetworks = async (req, res, next) => {
  try {
    await verifySuperAdmin(req);

    const networks = await prisma.network.findMany({
      include: {
        users: {
          where: { role: 'NETWORK_ADMIN' },
          select: { id: true, name: true, email: true, active: true }
        },
        _count: {
          select: { institutions: true }
        }
      },
      orderBy: { createdAt: 'desc' }
    });

    return res.json({ success: true, data: networks });
  } catch (error) {
    next(error);
  }
};

exports.createNetwork = async (req, res, next) => {
  try {
    await verifySuperAdmin(req);

    const { networkName, city, state, adminName, adminEmail, adminPassword, maxInstitutions } = req.body;

    if (!networkName || !adminEmail || adminEmail.trim() === '') {
      throw new AppError('O nome da rede e o e-mail de acesso são obrigatórios.', 400);
    }

    const normalizedEmail = adminEmail.trim().toLowerCase();
    const existingUser = await prisma.user.findUnique({ where: { email: normalizedEmail } });
    if (existingUser) {
      throw new AppError('Este e-mail já está em uso.', 400);
    }

    const rawPassword =
      adminPassword && adminPassword.trim().length >= 6 ? adminPassword.trim() : generateTempPassword();
    const hashedPassword = await hashPassword(rawPassword);

    const result = await prisma.$transaction(async (tx) => {
      const network = await tx.network.create({
        data: {
          name: networkName.trim(),
          city: city ? city.trim() : null,
          state: state ? state.trim().toUpperCase() : null,
          active: true,
          maxInstitutions: maxInstitutions ? parseInt(maxInstitutions, 10) : 1
        }
      });

      await tx.user.create({
        data: {
          name: adminName ? adminName.trim() : `Gestor ${networkName.trim()}`,
          email: normalizedEmail,
          password: hashedPassword,
          role: 'NETWORK_ADMIN',
          networkId: network.id,
          forcePasswordChange: true,
          active: true
        }
      });

      return network;
    });

    return res.status(201).json({
      success: true,
      data: result,
      adminCredentials: {
        email: normalizedEmail,
        password: rawPassword
      },
      message: 'Rede e gestor criados com sucesso!'
    });
  } catch (error) {
    next(error);
  }
};

exports.toggleNetworkStatus = async (req, res, next) => {
  try {
    await verifySuperAdmin(req);

    const { id } = req.params;
    const { active } = req.body;

    const network = await prisma.network.update({
      where: { id: Number(id) },
      data: { active: Boolean(active) }
    });

    return res.json({ success: true, data: network });
  } catch (error) {
    next(error);
  }
};

exports.getAllInstitutions = async (req, res, next) => {
  try {
    const currentUser = await verifySuperAdmin(req);
    const masterInstitutionId = currentUser.institutionId || 0;

    const institutions = await prisma.institution.findMany({
      where: { id: { not: masterInstitutionId } },
      include: {
        network: { select: { id: true, name: true } },
        subscriptions: {
          orderBy: { createdAt: 'desc' },
          take: 1,
          include: { plan: true }
        },
        _count: {
          select: { students: true, teachers: true }
        }
      },
      orderBy: { createdAt: 'desc' }
    });

    return res.json({ success: true, data: institutions });
  } catch (error) {
    next(error);
  }
};

exports.createInstitution = async (req, res, next) => {
  try {
    await verifySuperAdmin(req);

    const {
      name,
      tradeName,
      email,
      document,
      phone,
      city,
      state,
      type,
      networkId,
      planId,
      adminName,
      adminEmail,
      adminPassword
    } = req.body;

    if (!name || !name.trim()) {
      throw new AppError('O nome da instituição é obrigatório.', 400);
    }

    const managerEmail = (adminEmail || email || '').trim().toLowerCase();
    if (!managerEmail) {
      throw new AppError('O e-mail institucional / do gestor é obrigatório.', 400);
    }

    const existingUser = await prisma.user.findUnique({ where: { email: managerEmail } });
    if (existingUser) {
      throw new AppError('O e-mail informado para o gestor da escola já está em uso.', 400);
    }

    let selectedPlan = null;
    if (planId) {
      selectedPlan = await prisma.plan.findUnique({ where: { id: Number(planId) } });
    }
    if (!selectedPlan) {
      selectedPlan = await prisma.plan.findFirst({
        where: { active: true },
        orderBy: { id: 'asc' }
      });
    }

    const rawPassword =
      adminPassword && adminPassword.trim().length >= 6 ? adminPassword.trim() : generateTempPassword();
    const hashedPassword = await hashPassword(rawPassword);

    const institution = await prisma.$transaction(async (tx) => {
      const createdInstitution = await tx.institution.create({
        data: {
          name: name.trim(),
          tradeName: tradeName ? tradeName.trim() : name.trim(),
          email: managerEmail,
          document: document ? document.trim() : null,
          phone: phone ? phone.trim() : null,
          city: city ? city.trim() : null,
          state: state ? state.trim().toUpperCase() : null,
          type: type || (networkId ? 'PUBLIC' : 'PRIVATE'),
          networkId: networkId ? Number(networkId) : null,
          active: true
        }
      });

      if (selectedPlan) {
        await tx.subscription.create({
          data: {
            institutionId: createdInstitution.id,
            planId: selectedPlan.id,
            status: 'ACTIVE',
            startDate: new Date()
          }
        });
      }

      await tx.user.create({
        data: {
          institutionId: createdInstitution.id,
          name: adminName ? adminName.trim() : `Direção ${name.trim()}`,
          email: managerEmail,
          password: hashedPassword,
          role: 'ADMIN',
          forcePasswordChange: true,
          active: true
        }
      });

      return createdInstitution;
    });

    return res.status(201).json({
      success: true,
      data: institution,
      adminCredentials: {
        email: managerEmail,
        password: rawPassword
      },
      message: 'Escola e acesso do diretor criados com sucesso!'
    });
  } catch (error) {
    next(error);
  }
};

exports.updateInstitution = async (req, res, next) => {
  try {
    await verifySuperAdmin(req);

    const { id } = req.params;
    const { name, tradeName, email, document, phone, city, state, type, networkId } = req.body;

    if (email !== undefined && (!email || !email.trim())) {
      throw new AppError('O e-mail da instituição não pode ficar vazio.', 400);
    }

    const institution = await prisma.institution.update({
      where: { id: Number(id) },
      data: {
        name: name !== undefined ? name.trim() : undefined,
        tradeName: tradeName !== undefined ? tradeName.trim() : undefined,
        email: email !== undefined ? email.trim().toLowerCase() : undefined,
        document: document !== undefined ? document : undefined,
        phone: phone !== undefined ? phone : undefined,
        city: city !== undefined ? city : undefined,
        state: state !== undefined ? (state ? state.trim().toUpperCase() : null) : undefined,
        type: type !== undefined ? type : undefined,
        networkId: networkId !== undefined ? (networkId ? Number(networkId) : null) : undefined
      }
    });

    return res.json({ success: true, data: institution });
  } catch (error) {
    next(error);
  }
};

exports.toggleInstitutionStatus = async (req, res, next) => {
  try {
    await verifySuperAdmin(req);

    const { id } = req.params;
    const { active } = req.body;

    const institution = await prisma.institution.update({
      where: { id: Number(id) },
      data: { active: Boolean(active) }
    });

    return res.json({ success: true, data: institution });
  } catch (error) {
    next(error);
  }
};