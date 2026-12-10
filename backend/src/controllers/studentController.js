const prisma = require('../utils/prisma');
const xlsx = require('xlsx');
const { AppError } = require('../utils/AppError');
const { checkStudentLimit } = require('../services/planLimitService');
const { hashPassword } = require('../services/authService');

const MAX_IMPORT_ROWS = 1000;

const sanitizeCpf = (cpf) => {
  if (!cpf) return null;
  const digits = String(cpf).replace(/\D/g, '');
  if (!digits) return null;
  if (digits.length === 11) {
    return digits.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4');
  }
  return String(cpf).trim().slice(0, 14);
};

const parseDateInput = (raw) => {
  if (!raw) return null;
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) return raw;

  if (typeof raw === 'number') {
    const parsed = xlsx.SSF.parse_date_code(raw);
    if (parsed && parsed.y && parsed.m && parsed.d) {
      return new Date(Date.UTC(parsed.y, parsed.m - 1, parsed.d));
    }
    return null;
  }

  const str = String(raw).trim();
  const brMatch = str.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (brMatch) {
    const [, dd, mm, yyyy] = brMatch;
    return new Date(`${yyyy}-${mm}-${dd}T00:00:00.000Z`);
  }

  const d = new Date(str);
  return Number.isNaN(d.getTime()) ? null : d;
};

const buildStudentEmail = async (tx, enrollment, institutionId, providedEmail) => {
  if (providedEmail && String(providedEmail).trim()) {
    const normalized = String(providedEmail).trim().toLowerCase();
    const exists = await tx.user.findUnique({ where: { email: normalized } });
    if (exists) throw new AppError('E-mail já está em uso.', 400);
    return normalized;
  }

  const cleanEnrollment = String(enrollment).trim().toLowerCase().replace(/\s+/g, '');
  let generated = `${cleanEnrollment}@aluno.matrix.com`;

  const exists = await tx.user.findUnique({ where: { email: generated } });
  if (exists) {
    generated = `${cleanEnrollment}.${institutionId}@aluno.matrix.com`;
    const fallbackExists = await tx.user.findUnique({ where: { email: generated } });
    if (fallbackExists) {
      generated = `${cleanEnrollment}.${institutionId}.${Date.now()}@aluno.matrix.com`;
    }
  }
  return generated;
};

const getAll = async (institutionId) => {
  return await prisma.student.findMany({
    where: { institutionId },
    include: {
      user: { select: { email: true, active: true, forcePasswordChange: true } },
      class: { select: { id: true, name: true, grade: true } }
    },
    orderBy: { name: 'asc' }
  });
};

const getById = async (institutionId, id) => {
  const studentId = parseInt(id, 10);
  if (!Number.isInteger(studentId) || studentId <= 0) {
    throw new AppError('ID do aluno inválido.', 400);
  }

  const s = await prisma.student.findFirst({
    where: { id: studentId, institutionId },
    include: {
      user: { select: { email: true, active: true, forcePasswordChange: true } },
      class: true
    }
  });
  if (!s) throw new AppError('Aluno não encontrado', 404);
  return s;
};

const create = async (institutionId, data) => {
  await checkStudentLimit(institutionId);

  const enrollment = String(data.enrollment).trim();
  if (!enrollment) {
    throw new AppError('A matrícula do aluno é obrigatória.', 400);
  }

  const existingEnrollment = await prisma.student.findUnique({
    where: {
      institutionId_enrollment: {
        institutionId,
        enrollment
      }
    }
  });
  if (existingEnrollment) {
    throw new AppError('Já existe um aluno cadastrado com esta matrícula nesta escola.', 400);
  }

  if (data.classId) {
    const classExists = await prisma.class.findFirst({
      where: { id: Number(data.classId), institutionId }
    });
    if (!classExists) throw new AppError('Turma não encontrada', 404);
  }

  const hashedPassword = await hashPassword(enrollment);

  return await prisma.$transaction(async (tx) => {
    const studentEmail = await buildStudentEmail(tx, enrollment, institutionId, data.email);

    const user = await tx.user.create({
      data: {
        institutionId,
        name: data.name.trim(),
        email: studentEmail,
        password: hashedPassword,
        role: 'STUDENT',
        forcePasswordChange: true,
        active: true
      }
    });

    const student = await tx.student.create({
      data: {
        institutionId,
        userId: user.id,
        name: data.name.trim(),
        enrollment,
        cpf: sanitizeCpf(data.cpf),
        motherName: data.motherName ? data.motherName.trim() : null,
        birthDate: parseDateInput(data.birthDate),
        classId: data.classId ? Number(data.classId) : null,
        shift: data.shift || 'Manhã',
        status: 'ACTIVE'
      },
      include: {
        user: { select: { email: true, active: true, forcePasswordChange: true } },
        class: { select: { id: true, name: true, grade: true } }
      }
    });

    return {
      ...student,
      generatedEmail: studentEmail,
      defaultPassword: enrollment
    };
  });
};

const update = async (institutionId, id, data) => {
  const student = await getById(institutionId, id);

  if (data.enrollment && data.enrollment.trim() !== student.enrollment) {
    const duplicate = await prisma.student.findUnique({
      where: {
        institutionId_enrollment: {
          institutionId,
          enrollment: data.enrollment.trim()
        }
      }
    });
    if (duplicate) {
      throw new AppError('Já existe outro aluno com esta matrícula nesta escola.', 400);
    }
  }

  if (data.classId) {
    const classExists = await prisma.class.findFirst({
      where: { id: Number(data.classId), institutionId }
    });
    if (!classExists) throw new AppError('Turma não encontrada', 404);
  }

  return await prisma.$transaction(async (tx) => {
    if (student.userId && (data.name !== undefined || data.status !== undefined)) {
      const activeStatus = data.status ? data.status === 'ACTIVE' : undefined;
      await tx.user.update({
        where: { id: student.userId },
        data: {
          name: data.name !== undefined ? data.name.trim() : undefined,
          active: activeStatus !== undefined ? activeStatus : undefined
        }
      });
    }

    return await tx.student.update({
      where: { id: student.id },
      data: {
        name: data.name !== undefined ? data.name.trim() : undefined,
        enrollment: data.enrollment !== undefined ? data.enrollment.trim() : undefined,
        cpf: data.cpf !== undefined ? sanitizeCpf(data.cpf) : undefined,
        motherName:
          data.motherName !== undefined
            ? data.motherName
              ? data.motherName.trim()
              : null
            : undefined,
        birthDate: data.birthDate !== undefined ? parseDateInput(data.birthDate) : undefined,
        classId: data.classId !== undefined ? (data.classId ? Number(data.classId) : null) : undefined,
        shift: data.shift !== undefined ? data.shift : undefined,
        status: data.status !== undefined ? data.status : undefined
      },
      include: {
        user: { select: { email: true, active: true, forcePasswordChange: true } },
        class: { select: { id: true, name: true, grade: true } }
      }
    });
  });
};

const remove = async (institutionId, id) => {
  const student = await getById(institutionId, id);

  const [attendanceCount, gradesCount, invoiceCount] = await Promise.all([
    prisma.attendance.count({ where: { studentId: student.id, institutionId } }),
    prisma.grade.count({ where: { studentId: student.id, institutionId } }),
    prisma.invoice.count({ where: { studentId: student.id, institutionId } })
  ]);

  if (attendanceCount > 0 || gradesCount > 0 || invoiceCount > 0) {
    throw new AppError(
      'Não é possível excluir um aluno que possui registros de notas, faltas ou cobranças financeiras.',
      400
    );
  }

  return await prisma.$transaction(async (tx) => {
    await tx.student.delete({ where: { id: student.id } });
    if (student.userId) {
      await tx.user.delete({ where: { id: student.userId } });
    }
  });
};

const importStudents = async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'Nenhum arquivo de planilha foi enviado.' });
    }

    const institutionId = req.institutionId;
    await checkStudentLimit(institutionId);

    const workbook = xlsx.read(req.file.buffer, { type: 'buffer' });
    const sheetName = workbook.SheetNames[0];
    if (!sheetName) {
      throw new AppError('A planilha enviada não possui abas válidas.', 400);
    }

    const rawData = xlsx.utils.sheet_to_json(workbook.Sheets[sheetName]);

    if (!rawData || rawData.length === 0) {
      return res
        .status(400)
        .json({ success: false, message: 'A planilha está vazia ou os dados são inválidos.' });
    }

    if (rawData.length > MAX_IMPORT_ROWS) {
      throw new AppError(`O limite máximo por importação é de ${MAX_IMPORT_ROWS} alunos por vez.`, 400);
    }

    const [existingStudents, activeCount, subscription] = await Promise.all([
      prisma.student.findMany({
        where: { institutionId },
        select: { enrollment: true }
      }),
      prisma.student.count({
        where: { institutionId, status: 'ACTIVE' }
      }),
      prisma.subscription.findFirst({
        where: { institutionId, status: 'ACTIVE' },
        include: { plan: true },
        orderBy: { createdAt: 'desc' }
      })
    ]);

    const existingEnrollments = new Set(existingStudents.map((s) => s.enrollment.toLowerCase()));
    const validRows = [];
    let skippedCount = 0;

    for (const row of rawData) {
      const name = String(row['NOME'] || row['Nome'] || row['nome'] || '').trim();
      if (!name) continue;

      const rawEnrollment =
        row['MATRICULA'] ||
        row['Matrícula'] ||
        row['matricula'] ||
        Math.floor(100000 + Math.random() * 900000);
      const enrollment = String(rawEnrollment).trim();

      if (existingEnrollments.has(enrollment.toLowerCase())) {
        skippedCount += 1;
        continue;
      }

      existingEnrollments.add(enrollment.toLowerCase());

      const rawCpf = row['CPF'] || row['Cpf'] || row['cpf'] || null;
      const rawMother =
        row['NOME_MAE'] ||
        row['NOME DA MAE'] ||
        row['Nome da Mãe'] ||
        row['MAE'] ||
        row['Mãe'] ||
        row['mae'] ||
        null;
      const rawBirth =
        row['DATA_NASCIMENTO'] ||
        row['DATA DE NASCIMENTO'] ||
        row['Data de Nascimento'] ||
        row['NASCIMENTO'] ||
        row['nascimento'] ||
        null;
      const shift = String(row['TURNO'] || row['Turno'] || row['turno'] || 'Manhã').trim();

      validRows.push({
        name,
        enrollment,
        cpf: sanitizeCpf(rawCpf),
        motherName: rawMother ? String(rawMother).trim() : null,
        birthDate: parseDateInput(rawBirth),
        shift
      });
    }

    const studentLimit = subscription?.plan?.studentLimit;
    if (studentLimit && activeCount + validRows.length > studentLimit) {
      const availableSlots = Math.max(0, studentLimit - activeCount);
      throw new AppError(
        `Limite do plano excedido. Sua escola possui ${availableSlots} vaga(s) disponível(is) para ${validRows.length} novo(s) aluno(s) na planilha.`,
        403
      );
    }

    for (const item of validRows) {
      const hashedPassword = await hashPassword(item.enrollment);

      await prisma.$transaction(async (tx) => {
        const studentEmail = await buildStudentEmail(tx, item.enrollment, institutionId, null);

        const user = await tx.user.create({
          data: {
            institutionId,
            name: item.name,
            email: studentEmail,
            password: hashedPassword,
            role: 'STUDENT',
            forcePasswordChange: true,
            active: true
          }
        });

        await tx.student.create({
          data: {
            institutionId,
            userId: user.id,
            name: item.name,
            enrollment: item.enrollment,
            cpf: item.cpf,
            motherName: item.motherName,
            birthDate: item.birthDate,
            shift: item.shift,
            status: 'ACTIVE'
          }
        });
      });
    }

    return res.status(200).json({
      success: true,
      message: `${validRows.length} aluno(s) importado(s) com acesso criado!${
        skippedCount > 0 ? ` (${skippedCount} matrícula(s) duplicada(s) ignorada(s))` : ''
      }`
    });
  } catch (error) {
    if (error instanceof AppError) {
      return next(error);
    }
    console.error('Erro na importação de alunos:', error);
    return res
      .status(500)
      .json({ success: false, message: 'Falha ao processar a planilha. Verifique o formato do arquivo.' });
  }
};

module.exports = {
  getAll,
  getById,
  create,
  update,
  remove,
  importStudents
};