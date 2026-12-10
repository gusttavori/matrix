const prisma = require('../utils/prisma');
const { AppError } = require('../utils/AppError');

const VALID_INVOICE_STATUSES = ['PENDING', 'PAID', 'OVERDUE', 'CANCELED'];

const parseValidDate = (value, fieldLabel) => {
  const parsed = new Date(value);
  if (!value || Number.isNaN(parsed.getTime())) {
    throw new AppError(`${fieldLabel} inválida.`, 400);
  }
  return parsed;
};

// ==========================================
// 1. RESUMO FINANCEIRO (DASHBOARD)
// ==========================================
const getFinanceSummary = async (req, res, next) => {
  try {
    const institutionId = req.institutionId;
    const { month, year } = req.query;

    const now = new Date();
    const targetMonth = month !== undefined ? parseInt(month, 10) : now.getUTCMonth() + 1;
    const targetYear = year !== undefined ? parseInt(year, 10) : now.getUTCFullYear();

    if (!Number.isInteger(targetMonth) || targetMonth < 1 || targetMonth > 12) {
      throw new AppError('Mês de referência inválido.', 400);
    }

    if (!Number.isInteger(targetYear) || targetYear < 2000 || targetYear > 2100) {
      throw new AppError('Ano de referência inválido.', 400);
    }

    const startDate = new Date(Date.UTC(targetYear, targetMonth - 1, 1, 0, 0, 0, 0));
    const endDate = new Date(Date.UTC(targetYear, targetMonth, 0, 23, 59, 59, 999));

    const invoices = await prisma.invoice.findMany({
      where: {
        institutionId,
        dueDate: {
          gte: startDate,
          lte: endDate
        }
      }
    });

    const summary = {
      received: 0,
      pending: 0,
      overdue: 0,
      canceled: 0,
      totalExpected: 0
    };

    const startOfTodayUTC = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0, 0)
    );

    invoices.forEach((inv) => {
      const netAmount = Math.max(0, Number(inv.amount) - (Number(inv.discount) || 0));

      if (inv.status === 'CANCELED') {
        summary.canceled += netAmount;
        return;
      }

      summary.totalExpected += netAmount;

      if (inv.status === 'PAID') {
        summary.received += inv.amountPaid !== null ? Number(inv.amountPaid) : netAmount;
      } else if (new Date(inv.dueDate) < startOfTodayUTC) {
        summary.overdue += netAmount;
      } else {
        summary.pending += netAmount;
      }
    });

    res.json({ success: true, data: summary });
  } catch (error) {
    next(error);
  }
};

// ==========================================
// 2. LISTAR FATURAS (COM FILTROS)
// ==========================================
const getAllInvoices = async (req, res, next) => {
  try {
    const institutionId = req.institutionId;
    const { status, studentId, startDate, endDate } = req.query;

    const whereClause = { institutionId };

    if (status) {
      if (!VALID_INVOICE_STATUSES.includes(status)) {
        throw new AppError('Status de cobrança inválido.', 400);
      }
      whereClause.status = status;
    }

    if (studentId) {
      const parsedStudentId = parseInt(studentId, 10);
      if (!Number.isInteger(parsedStudentId) || parsedStudentId <= 0) {
        throw new AppError('ID do aluno inválido.', 400);
      }
      whereClause.studentId = parsedStudentId;
    }

    if (startDate || endDate) {
      whereClause.dueDate = {};
      if (startDate) {
        whereClause.dueDate.gte = parseValidDate(startDate, 'Data inicial');
      }
      if (endDate) {
        whereClause.dueDate.lte = parseValidDate(endDate, 'Data final');
      }
    }

    const invoices = await prisma.invoice.findMany({
      where: whereClause,
      include: {
        student: {
          select: {
            id: true,
            name: true,
            enrollment: true,
            class: { select: { id: true, name: true } }
          }
        }
      },
      orderBy: { dueDate: 'asc' }
    });

    res.json({ success: true, data: invoices });
  } catch (error) {
    next(error);
  }
};

// ==========================================
// 3. CRIAR FATURA INDIVIDUAL
// ==========================================
const createInvoice = async (req, res, next) => {
  try {
    const institutionId = req.institutionId;
    const { studentId, title, description, amount, discount, dueDate } = req.body;

    const parsedStudentId = parseInt(studentId, 10);
    if (!Number.isInteger(parsedStudentId) || parsedStudentId <= 0) {
      throw new AppError('Aluno inválido.', 400);
    }

    const cleanTitle = String(title || description || '').trim();
    if (!cleanTitle) {
      throw new AppError('O título da cobrança é obrigatório.', 400);
    }

    const parsedAmount = Number(amount);
    const parsedDiscount = discount ? Number(discount) : 0;

    if (Number.isNaN(parsedAmount) || parsedAmount <= 0) {
      throw new AppError('O valor da cobrança deve ser maior que zero.', 400);
    }

    if (Number.isNaN(parsedDiscount) || parsedDiscount < 0 || parsedDiscount > parsedAmount) {
      throw new AppError('O desconto informado é inválido.', 400);
    }

    const parsedDueDate = parseValidDate(dueDate, 'Data de vencimento');

    const student = await prisma.student.findFirst({
      where: { id: parsedStudentId, institutionId }
    });

    if (!student) {
      throw new AppError('Aluno não encontrado nesta instituição.', 404);
    }

    const invoice = await prisma.invoice.create({
      data: {
        institutionId,
        studentId: student.id,
        title: cleanTitle,
        description: description ? String(description).trim() : null,
        amount: parsedAmount,
        discount: parsedDiscount,
        dueDate: parsedDueDate,
        status: 'PENDING'
      }
    });

    res.status(201).json({ success: true, data: invoice, message: 'Cobrança gerada com sucesso.' });
  } catch (error) {
    next(error);
  }
};

// ==========================================
// 4. GERAÇÃO EM MASSA (MENSALIDADES)
// ==========================================
const createBulkInvoices = async (req, res, next) => {
  try {
    const institutionId = req.institutionId;
    const { classId, studentIds, title, description, amount, discount, dueDate } = req.body;

    const cleanTitle = String(title || description || '').trim();
    if (!cleanTitle) {
      throw new AppError('O título da cobrança em lote é obrigatório.', 400);
    }

    const parsedAmount = Number(amount);
    const parsedDiscount = discount ? Number(discount) : 0;

    if (Number.isNaN(parsedAmount) || parsedAmount <= 0) {
      throw new AppError('O valor da cobrança deve ser maior que zero.', 400);
    }

    if (Number.isNaN(parsedDiscount) || parsedDiscount < 0 || parsedDiscount > parsedAmount) {
      throw new AppError('O desconto informado é inválido.', 400);
    }

    const parsedDueDate = parseValidDate(dueDate, 'Data de vencimento');

    const studentWhere = {
      institutionId,
      status: 'ACTIVE'
    };

    if (classId) {
      const parsedClassId = parseInt(classId, 10);
      if (!Number.isInteger(parsedClassId) || parsedClassId <= 0) {
        throw new AppError('Turma inválida.', 400);
      }

      const classEntity = await prisma.class.findFirst({
        where: { id: parsedClassId, institutionId }
      });

      if (!classEntity) {
        throw new AppError('Turma não encontrada nesta instituição.', 404);
      }

      studentWhere.classId = parsedClassId;
    }

    if (Array.isArray(studentIds) && studentIds.length > 0) {
      const uniqueIds = [...new Set(studentIds.map((id) => parseInt(id, 10)))];
      studentWhere.id = { in: uniqueIds };
    }

    const students = await prisma.student.findMany({
      where: studentWhere,
      select: { id: true }
    });

    if (students.length === 0) {
      throw new AppError('Nenhum aluno ativo encontrado para gerar cobrança.', 404);
    }

    const invoicesData = students.map((student) => ({
      institutionId,
      studentId: student.id,
      title: cleanTitle,
      description: description ? String(description).trim() : null,
      amount: parsedAmount,
      discount: parsedDiscount,
      dueDate: parsedDueDate,
      status: 'PENDING'
    }));

    const result = await prisma.invoice.createMany({
      data: invoicesData
    });

    res.status(201).json({
      success: true,
      data: result,
      message: `${result.count} mensalidade(s) gerada(s) com sucesso!`
    });
  } catch (error) {
    next(error);
  }
};

// ==========================================
// 5. REGISTRAR PAGAMENTO (DAR BAIXA)
// ==========================================
const registerPayment = async (req, res, next) => {
  try {
    const institutionId = req.institutionId;
    const invoiceId = parseInt(req.params.id, 10);
    const { amountPaid, paidDate, paidAt, paymentMethod } = req.body;

    if (!Number.isInteger(invoiceId) || invoiceId <= 0) {
      throw new AppError('ID da cobrança inválido.', 400);
    }

    const invoice = await prisma.invoice.findFirst({
      where: { id: invoiceId, institutionId }
    });

    if (!invoice) throw new AppError('Cobrança não encontrada.', 404);
    if (invoice.status === 'PAID') throw new AppError('Esta cobrança já consta como paga.', 400);
    if (invoice.status === 'CANCELED') {
      throw new AppError('Não é possível pagar uma cobrança cancelada.', 400);
    }

    const defaultExpected = Math.max(0, Number(invoice.amount) - (Number(invoice.discount) || 0));
    const parsedAmountPaid =
      amountPaid !== undefined && amountPaid !== null ? Number(amountPaid) : defaultExpected;

    if (Number.isNaN(parsedAmountPaid) || parsedAmountPaid < 0) {
      throw new AppError('O valor pago informado é inválido.', 400);
    }

    const rawDate = paidDate || paidAt;
    const resolvedPaidDate = rawDate ? parseValidDate(rawDate, 'Data de pagamento') : new Date();

    if (!paymentMethod || !String(paymentMethod).trim()) {
      throw new AppError('A forma de pagamento é obrigatória.', 400);
    }

    const updatedInvoice = await prisma.invoice.update({
      where: { id: invoice.id },
      data: {
        status: 'PAID',
        amountPaid: parsedAmountPaid,
        paidDate: resolvedPaidDate,
        paymentMethod: String(paymentMethod).trim()
      }
    });

    res.json({ success: true, data: updatedInvoice, message: 'Pagamento registrado com sucesso!' });
  } catch (error) {
    next(error);
  }
};

// ==========================================
// 6. CANCELAR COBRANÇA
// ==========================================
const cancelInvoice = async (req, res, next) => {
  try {
    const institutionId = req.institutionId;
    const invoiceId = parseInt(req.params.id, 10);

    if (!Number.isInteger(invoiceId) || invoiceId <= 0) {
      throw new AppError('ID da cobrança inválido.', 400);
    }

    const invoice = await prisma.invoice.findFirst({
      where: { id: invoiceId, institutionId }
    });

    if (!invoice) throw new AppError('Cobrança não encontrada.', 404);
    if (invoice.status === 'PAID') {
      throw new AppError('Não é possível cancelar uma cobrança que já foi paga.', 400);
    }

    const updatedInvoice = await prisma.invoice.update({
      where: { id: invoice.id },
      data: { status: 'CANCELED' }
    });

    res.json({ success: true, data: updatedInvoice, message: 'Cobrança cancelada.' });
  } catch (error) {
    next(error);
  }
};

// ==========================================
// 7. EXCLUIR COBRANÇA
// ==========================================
const deleteInvoice = async (req, res, next) => {
  try {
    const institutionId = req.institutionId;
    const invoiceId = parseInt(req.params.id, 10);

    if (!Number.isInteger(invoiceId) || invoiceId <= 0) {
      throw new AppError('ID da cobrança inválido.', 400);
    }

    const invoice = await prisma.invoice.findFirst({
      where: { id: invoiceId, institutionId }
    });

    if (!invoice) throw new AppError('Cobrança não encontrada.', 404);
    if (invoice.status === 'PAID') {
      throw new AppError(
        'Não é possível excluir cobranças já pagas. Faça o estorno (cancelamento) primeiro.',
        400
      );
    }

    await prisma.invoice.delete({
      where: { id: invoice.id }
    });

    res.json({ success: true, message: 'Registro financeiro excluído definitivamente.' });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getFinanceSummary,
  getAllInvoices,
  createInvoice,
  createBulkInvoices,
  registerPayment,
  cancelInvoice,
  deleteInvoice
};