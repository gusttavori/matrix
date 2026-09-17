const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const { hashPassword } = require('../services/authService');

exports.getMetrics = async (req, res, next) => {
  try {
    const userId = req.userId;

    if (!userId) {
      return res.status(401).json({ success: false, message: 'Usuário não autenticado.' });
    }

    const currentUser = await prisma.user.findUnique({
      where: { id: Number(userId) }
    });

    if (!currentUser || currentUser.email !== 'mestre@educacaomatrix.com.br') {
      return res.status(403).json({ success: false, message: 'Acesso negado. Apenas Diretoria Matrix.' });
    }

    const masterInstitutionId = currentUser.institutionId || 0;

    const institutionsCount = await prisma.institution.count({
      where: { id: { not: masterInstitutionId }, active: true }
    });

    const studentsCount = await prisma.student.count();
    const teachersCount = await prisma.teacher.count();

    const activeSubscriptions = await prisma.subscription.findMany({
      where: { status: 'ACTIVE', institutionId: { not: masterInstitutionId } },
      include: { plan: true }
    });

    const mrr = activeSubscriptions.reduce((acc, sub) => acc + Number(sub.plan.price), 0);

    res.json({
      success: true,
      data: {
        totalInstitutions: institutionsCount,
        totalStudents: studentsCount,
        totalTeachers: teachersCount,
        mrr: mrr
      }
    });
  } catch (error) {
    next(error);
  }
};

exports.createNetwork = async (req, res, next) => {
  try {
    const userId = req.userId;

    const currentUser = await prisma.user.findUnique({
      where: { id: Number(userId) }
    });

    if (!currentUser || currentUser.email !== 'mestre@educacaomatrix.com.br') {
      return res.status(403).json({ success: false, message: 'Acesso negado. Apenas Diretoria Matrix.' });
    }

    const { networkName, city, state, adminName, adminEmail, adminPassword, maxInstitutions } = req.body;

    if (!adminEmail || adminEmail.trim() === '') {
      return res.status(400).json({ success: false, message: 'O e-mail de acesso é obrigatório.' });
    }

    const existingUser = await prisma.user.findUnique({ where: { email: adminEmail } });
    if (existingUser) {
      return res.status(400).json({ success: false, message: 'Este e-mail já está em uso.' });
    }

    const hashedPassword = await hashPassword(adminPassword);

    const result = await prisma.$transaction(async (tx) => {
      const network = await tx.network.create({
        data: {
          name: networkName,
          city,
          state,
          active: true,
          maxInstitutions: maxInstitutions ? parseInt(maxInstitutions, 10) : 1
        }
      });

      await tx.user.create({
        data: {
          name: adminName,
          email: adminEmail,
          password: hashedPassword,
          role: 'NETWORK_ADMIN',
          networkId: network.id,
          forcePasswordChange: true,
          active: true,
        }
      });

      return network;
    });

    return res.status(201).json({ success: true, data: result, message: 'Rede e gestor criados com sucesso!' });
  } catch (error) {
    next(error);
  }
};

// ==========================================
// MÓDULO: GESTÃO DE ESCOLAS (CLIENTES)
// ==========================================

exports.getAllInstitutions = async (req, res, next) => {
  try {
    const currentUser = await prisma.user.findUnique({ where: { id: Number(req.userId) } });
    if (!currentUser || currentUser.email !== 'mestre@educacaomatrix.com.br') return res.status(403).json({ success: false, message: 'Acesso negado.' });

    const institutions = await prisma.institution.findMany({
      orderBy: { createdAt: 'desc' }
    });

    res.json({ success: true, data: institutions });
  } catch (error) {
    next(error);
  }
};

exports.createInstitution = async (req, res, next) => {
  try {
    const currentUser = await prisma.user.findUnique({ where: { id: Number(req.userId) } });
    if (!currentUser || currentUser.email !== 'mestre@educacaomatrix.com.br') return res.status(403).json({ success: false, message: 'Acesso negado.' });

    const { name, email, document, city, state, type } = req.body;
    
    const institution = await prisma.institution.create({
      data: {
        name,
        email,
        document,
        city,
        state,
        type: type || 'PRIVATE',
        active: true
      }
    });

    res.status(201).json({ success: true, data: institution });
  } catch (error) {
    next(error);
  }
};

exports.updateInstitution = async (req, res, next) => {
  try {
    const currentUser = await prisma.user.findUnique({ where: { id: Number(req.userId) } });
    if (!currentUser || currentUser.email !== 'mestre@educacaomatrix.com.br') return res.status(403).json({ success: false, message: 'Acesso negado.' });

    const { id } = req.params;
    const { name, email, document, city, state, type } = req.body;
    
    const institution = await prisma.institution.update({
      where: { id: Number(id) },
      data: { name, email, document, city, state, type }
    });

    res.json({ success: true, data: institution });
  } catch (error) {
    next(error);
  }
};

exports.toggleInstitutionStatus = async (req, res, next) => {
  try {
    const currentUser = await prisma.user.findUnique({ where: { id: Number(req.userId) } });
    if (!currentUser || currentUser.email !== 'mestre@educacaomatrix.com.br') return res.status(403).json({ success: false, message: 'Acesso negado.' });

    const { id } = req.params;
    const { active } = req.body;
    
    const institution = await prisma.institution.update({
      where: { id: Number(id) },
      data: { active }
    });

    res.json({ success: true, data: institution });
  } catch (error) {
    next(error);
  }
};