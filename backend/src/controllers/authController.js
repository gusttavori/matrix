const jwt = require('jsonwebtoken');
const prisma = require('../utils/prisma');
const { AppError } = require('../utils/AppError');
const { verifyPassword, generateToken, hashPassword } = require('../services/authService');

// Hash dummy válido para equalizar tempo de resposta quando usuário não existe
const DUMMY_BCRYPT_HASH = '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy';

const normalizeText = (str) =>
  String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();

const normalizeBirthDate = (raw) => {
  const str = String(raw || '').trim();
  const brMatch = str.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (brMatch) {
    const [, dd, mm, yyyy] = brMatch;
    return `${yyyy}-${mm}-${dd}`;
  }
  return str;
};

const formatCpf = (digits) =>
  digits.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4');

const userAuthInclude = {
  institution: {
    include: {
      subscriptions: {
        orderBy: { createdAt: 'desc' },
        take: 1,
        include: { plan: true }
      }
    }
  },
  network: true
};

const formatAuthSession = (user) => {
  const token = generateToken(user);
  const subscription = user.institution?.subscriptions?.[0];

  return {
    token,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      forcePasswordChange: user.forcePasswordChange,
      permissions: user.permissions
    },
    institution: user.institution
      ? {
          id: user.institution.id,
          name: user.institution.name,
          tradeName: user.institution.tradeName,
          logo: user.institution.logo
        }
      : null,
    subscription: subscription
      ? {
          status: subscription.status,
          plan: subscription.plan.name
        }
      : null,
    network: user.network
      ? {
          id: user.network.id,
          name: user.network.name
        }
      : null
  };
};

const login = async (email, password) => {
  if (!email || !password) {
    throw new AppError('Informe a identificação e a senha.', 400);
  }

  if (!process.env.JWT_SECRET) {
    throw new AppError('Configuração de segurança ausente no servidor (JWT_SECRET).', 500);
  }

  const identifier = String(email).trim();
  let matchedUser = null;

  if (identifier.includes('@')) {
    const candidate = await prisma.user.findFirst({
      where: { email: identifier.toLowerCase() },
      include: userAuthInclude
    });

    if (candidate && candidate.active && candidate.password) {
      const isMatch = await verifyPassword(password, candidate.password);
      if (isMatch) {
        matchedUser = candidate;
      }
    } else {
      await verifyPassword(password, DUMMY_BCRYPT_HASH);
    }
  } else {
    const lowerIdent = identifier.toLowerCase();

    // Suporta múltiplas escolas que possuam alunos com a mesma numeração de matrícula
    const studentMatches = await prisma.student.findMany({
      where: {
        status: 'ACTIVE',
        enrollment: {
          equals: identifier,
          mode: 'insensitive'
        }
      },
      take: 10,
      include: {
        user: {
          include: userAuthInclude
        }
      }
    });

    const candidateUsers = [];
    const seenUserIds = new Set();

    for (const st of studentMatches) {
      if (st.user && st.user.active && st.user.password && !seenUserIds.has(st.user.id)) {
        seenUserIds.add(st.user.id);
        candidateUsers.push(st.user);
      }
    }

    if (candidateUsers.length === 0) {
      const fallbackUsers = await prisma.user.findMany({
        where: {
          active: true,
          OR: [
            { email: `${lowerIdent}@aluno.matrix.com` },
            { email: `${lowerIdent}@aluno.matrix` },
            { email: lowerIdent }
          ]
        },
        take: 5,
        include: userAuthInclude
      });

      for (const u of fallbackUsers) {
        if (u.password && !seenUserIds.has(u.id)) {
          seenUserIds.add(u.id);
          candidateUsers.push(u);
        }
      }
    }

    if (candidateUsers.length === 0) {
      await verifyPassword(password, DUMMY_BCRYPT_HASH);
    } else {
      for (const candidate of candidateUsers) {
        const isMatch = await verifyPassword(password, candidate.password);
        if (isMatch) {
          matchedUser = candidate;
          break;
        }
      }
    }
  }

  if (!matchedUser) {
    throw new AppError('Credenciais inválidas ou usuário inativo.', 401);
  }

  if (matchedUser.institution && !matchedUser.institution.active) {
    throw new AppError('Instituição inativa. Entre em contato com o suporte.', 403);
  }

  if (matchedUser.network && matchedUser.network.active === false) {
    throw new AppError('Rede de ensino inativa. Entre em contato com o suporte.', 403);
  }

  return formatAuthSession(matchedUser);
};

const register = async (data) => {
  const {
    institutionName,
    tradeName,
    document,
    phone,
    state,
    city,
    adminName,
    email,
    password,
    planId
  } = data;

  const parsedPlanId = parseInt(planId, 10);
  if (!Number.isInteger(parsedPlanId) || parsedPlanId <= 0) {
    throw new AppError('Plano inválido.', 400);
  }

  const normalizedAdminEmail = String(email).trim().toLowerCase();

  const [plan, existingUser] = await Promise.all([
    prisma.plan.findUnique({ where: { id: parsedPlanId } }),
    prisma.user.findUnique({ where: { email: normalizedAdminEmail }, select: { id: true } })
  ]);

  if (!plan || !plan.active) {
    throw new AppError('Plano não encontrado ou indisponível.', 404);
  }

  if (existingUser) {
    throw new AppError('E-mail já está em uso.', 409);
  }

  const hashedPassword = await hashPassword(password);

  const result = await prisma.$transaction(async (tx) => {
    const institution = await tx.institution.create({
      data: {
        name: String(institutionName).trim(),
        tradeName: tradeName ? String(tradeName).trim() : String(institutionName).trim(),
        document: document ? String(document).trim() : null,
        phone: phone ? String(phone).trim() : null,
        state: state ? String(state).trim().toUpperCase() : null,
        city: city ? String(city).trim() : null,
        email: normalizedAdminEmail,
        active: true
      }
    });

    const subscription = await tx.subscription.create({
      data: {
        institutionId: institution.id,
        planId: plan.id,
        status: 'TRIAL',
        startDate: new Date(),
        endDate: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000)
      },
      include: { plan: true }
    });

    const user = await tx.user.create({
      data: {
        institutionId: institution.id,
        name: String(adminName).trim(),
        email: normalizedAdminEmail,
        password: hashedPassword,
        role: 'ADMIN',
        forcePasswordChange: false,
        active: true
      }
    });

    return { institution, subscription, user };
  });

  const token = generateToken(result.user);

  return {
    token,
    user: {
      id: result.user.id,
      name: result.user.name,
      email: result.user.email,
      role: result.user.role,
      forcePasswordChange: result.user.forcePasswordChange,
      permissions: result.user.permissions
    },
    institution: {
      id: result.institution.id,
      name: result.institution.name,
      tradeName: result.institution.tradeName,
      logo: result.institution.logo
    },
    subscription: {
      status: result.subscription.status,
      plan: result.subscription.plan.name
    }
  };
};

const changeFirstPassword = async (userId, newPassword) => {
  const parsedUserId = parseInt(userId, 10);
  if (!Number.isInteger(parsedUserId) || parsedUserId <= 0) {
    throw new AppError('Usuário inválido.', 400);
  }

  if (!newPassword || String(newPassword).length < 6) {
    throw new AppError('A nova senha deve ter no mínimo 6 caracteres.', 400);
  }

  const user = await prisma.user.findUnique({
    where: { id: parsedUserId },
    include: {
      student: { select: { enrollment: true } }
    }
  });

  if (!user || !user.active) {
    throw new AppError('Usuário não encontrado ou inativo.', 401);
  }

  const normalizedPass = String(newPassword).trim().toLowerCase();
  if (
    normalizedPass === user.email.toLowerCase() ||
    (user.student?.enrollment && normalizedPass === user.student.enrollment.trim().toLowerCase())
  ) {
    throw new AppError('A nova senha não pode ser igual ao seu e-mail ou matrícula.', 400);
  }

  const hashedPassword = await hashPassword(newPassword);

  await prisma.user.update({
    where: { id: parsedUserId },
    data: {
      password: hashedPassword,
      forcePasswordChange: false
    }
  });

  return true;
};

const getMe = async (userId) => {
  const parsedUserId = parseInt(userId, 10);
  if (!Number.isInteger(parsedUserId) || parsedUserId <= 0) {
    throw new AppError('Sessão inválida.', 401);
  }

  const user = await prisma.user.findUnique({
    where: { id: parsedUserId },
    include: userAuthInclude
  });

  if (!user || !user.active) {
    throw new AppError('Usuário não encontrado ou inativo.', 401);
  }

  if (user.institution && !user.institution.active) {
    throw new AppError('Instituição inativa. Entre em contato com o suporte.', 403);
  }

  const subscription = user.institution?.subscriptions?.[0];

  return {
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      forcePasswordChange: user.forcePasswordChange,
      permissions: user.permissions
    },
    institution: user.institution
      ? {
          id: user.institution.id,
          name: user.institution.name,
          tradeName: user.institution.tradeName,
          logo: user.institution.logo
        }
      : null,
    subscription: subscription
      ? {
          status: subscription.status,
          plan: subscription.plan.name
        }
      : null,
    network: user.network
      ? {
          id: user.network.id,
          name: user.network.name
        }
      : null
  };
};

// ==================== PRIMEIRO ACESSO DO ALUNO (AUTOATENDIMENTO) ====================

const UNIFIED_FIRST_ACCESS_ERROR =
  'Não foi possível validar o primeiro acesso com os dados informados. Verifique as informações ou procure a secretaria escolar.';

const verifyStudentFirstAccess = async ({ identifier, birthDate, motherName }) => {
  if (!identifier || !birthDate || !motherName) {
    throw new AppError(
      'Preencha a matrícula (ou CPF), a data de nascimento e o nome completo da mãe.',
      400
    );
  }

  if (!process.env.JWT_SECRET) {
    throw new AppError('Configuração de segurança ausente no servidor (JWT_SECRET).', 500);
  }

  const rawIdent = String(identifier).trim();
  const digits = rawIdent.replace(/\D/g, '');

  const orConditions = [{ enrollment: { equals: rawIdent, mode: 'insensitive' } }];

  if (digits.length === 11) {
    orConditions.push({ cpf: digits });
    orConditions.push({ cpf: formatCpf(digits) });
  }

  const candidates = await prisma.student.findMany({
    where: {
      status: 'ACTIVE',
      OR: orConditions
    },
    take: 20,
    include: {
      user: true,
      institution: true
    }
  });

  if (candidates.length === 0) {
    throw new AppError(UNIFIED_FIRST_ACCESS_ERROR, 400);
  }

  const targetBirthDate = normalizeBirthDate(birthDate);
  const targetMotherName = normalizeText(motherName);

  const matchedStudent = candidates.find((s) => {
    if (!s.birthDate || !s.motherName) return false;
    const dbBirth = s.birthDate.toISOString().split('T')[0];
    const dbMother = normalizeText(s.motherName);
    return dbBirth === targetBirthDate && dbMother === targetMotherName;
  });

  if (!matchedStudent) {
    throw new AppError(UNIFIED_FIRST_ACCESS_ERROR, 400);
  }

  if (matchedStudent.institution && !matchedStudent.institution.active) {
    throw new AppError(UNIFIED_FIRST_ACCESS_ERROR, 400);
  }

  // Bloqueia contas já ativadas (impede redefinição não autenticada de conta existente)
  if (
    matchedStudent.user &&
    (!matchedStudent.user.active || !matchedStudent.user.forcePasswordChange)
  ) {
    throw new AppError(UNIFIED_FIRST_ACCESS_ERROR, 400);
  }

  let user = matchedStudent.user;
  if (!user) {
    const cleanEnrollment = matchedStudent.enrollment.trim().toLowerCase().replace(/\s+/g, '');
    let generatedEmail = `${cleanEnrollment}@aluno.matrix.com`;

    const emailInUse = await prisma.user.findUnique({ where: { email: generatedEmail } });
    if (emailInUse) {
      generatedEmail = `${cleanEnrollment}.${matchedStudent.institutionId}@aluno.matrix.com`;
    }

    const tempPassword = await hashPassword(matchedStudent.enrollment);

    user = await prisma.$transaction(async (tx) => {
      const createdUser = await tx.user.create({
        data: {
          institutionId: matchedStudent.institutionId,
          name: matchedStudent.name,
          email: generatedEmail,
          password: tempPassword,
          role: 'STUDENT',
          forcePasswordChange: true,
          active: true
        }
      });

      await tx.student.update({
        where: { id: matchedStudent.id },
        data: { userId: createdUser.id }
      });

      return createdUser;
    });
  }

  const verificationToken = jwt.sign(
    {
      purpose: 'STUDENT_FIRST_ACCESS',
      studentId: matchedStudent.id,
      userId: user.id,
      institutionId: matchedStudent.institutionId
    },
    process.env.JWT_SECRET,
    { expiresIn: '15m' }
  );

  return {
    verificationToken,
    studentName: matchedStudent.name,
    enrollment: matchedStudent.enrollment,
    institutionName:
      matchedStudent.institution?.tradeName || matchedStudent.institution?.name || 'Instituição',
    email: user.email,
    alreadyActivated: false
  };
};

const completeStudentFirstAccess = async (verificationToken, newPassword) => {
  if (!verificationToken) {
    throw new AppError('Token de validação ausente. Refaça a verificação dos seus dados.', 400);
  }

  if (!newPassword || String(newPassword).length < 6) {
    throw new AppError('A senha deve ter no mínimo 6 caracteres.', 400);
  }

  let decoded;
  try {
    decoded = jwt.verify(verificationToken, process.env.JWT_SECRET);
  } catch (err) {
    throw new AppError('Sessão de primeiro acesso expirada. Valide seus dados novamente.', 401);
  }

  if (decoded.purpose !== 'STUDENT_FIRST_ACCESS' || !decoded.userId || !decoded.studentId) {
    throw new AppError('Token inválido para esta operação.', 401);
  }

  const existingUser = await prisma.user.findUnique({
    where: { id: Number(decoded.userId) },
    include: {
      institution: { select: { id: true, active: true } },
      student: { select: { id: true, enrollment: true } }
    }
  });

  if (
    !existingUser ||
    !existingUser.active ||
    !existingUser.forcePasswordChange ||
    existingUser.institutionId !== Number(decoded.institutionId) ||
    existingUser.student?.id !== Number(decoded.studentId)
  ) {
    throw new AppError(
      'Este acesso já foi ativado ou está indisponível. Faça login ou procure a secretaria.',
      403
    );
  }

  if (existingUser.institution && !existingUser.institution.active) {
    throw new AppError('Instituição inativa. Entre em contato com o suporte.', 403);
  }

  const normalizedPass = String(newPassword).trim().toLowerCase();
  if (
    normalizedPass === existingUser.email.toLowerCase() ||
    (existingUser.student?.enrollment &&
      normalizedPass === existingUser.student.enrollment.trim().toLowerCase())
  ) {
    throw new AppError('A nova senha não pode ser igual à sua matrícula ou e-mail.', 400);
  }

  const hashedPassword = await hashPassword(newPassword);

  const updatedUser = await prisma.user.update({
    where: { id: existingUser.id },
    data: {
      password: hashedPassword,
      forcePasswordChange: false
    },
    include: userAuthInclude
  });

  return formatAuthSession(updatedUser);
};

module.exports = {
  login,
  register,
  getMe,
  changeFirstPassword,
  verifyStudentFirstAccess,
  completeStudentFirstAccess
};