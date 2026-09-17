const prisma = require('../utils/prisma');
const { AppError } = require('../utils/AppError');

// ==========================================
// 1. RESUMO FINANCEIRO (DASHBOARD)
// ==========================================
const getFinanceSummary = async (req, res, next) => {
  try {
    const institutionId = req.institutionId || req.user?.institutionId;
    const { month, year } = req.query;

    const targetMonth = month ? parseInt(month) : new Date().getMonth() + 1;
    const targetYear = year ? parseInt(year) : new Date().getFullYear();

    // Primeiro e último dia do mês filtrado
    const startDate = new Date(targetYear, targetMonth - 1, 1);
    const endDate = new Date(targetYear, targetMonth, 0, 23, 59, 59, 999);

    const invoices = await prisma.invoice.findMany({
      where: {
        institutionId: parseInt(institutionId, 10),
        dueDate: {
          gte: startDate,
          lte: endDate,
        },
      },
    });

    let summary = {
      received: 0,
      pending: 0,
      overdue: 0,
      canceled: 0,
      totalExpected: 0
    };

    const today = new Date();

    invoices.forEach(inv => {
      const amount = parseFloat(inv.amount) - (parseFloat(inv.discount) || 0);
      
      summary.totalExpected += amount;

      if (inv.status === 'PAID') {
        summary.received += parseFloat(inv.amountPaid) || amount;
      } else if (inv.status === 'CANCELED') {
        summary.canceled += amount;
        summary.totalExpected -= amount; // Não espera receber de algo cancelado
      } else {
        // Se não está pago nem cancelado, verificamos se está vencido
        if (new Date(inv.dueDate) < today) {
          summary.overdue += amount;
        } else {
          summary.pending += amount;
        }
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
    const institutionId = req.institutionId || req.user?.institutionId;
    const { status, studentId, startDate, endDate } = req.query;

    let whereClause = { institutionId: parseInt(institutionId, 10) };

    if (status) whereClause.status = status;
    if (studentId) whereClause.studentId = parseInt(studentId, 10);
    
    if (startDate || endDate) {
      whereClause.dueDate = {};
      if (startDate) whereClause.dueDate.gte = new Date(startDate);
      if (endDate) whereClause.dueDate.lte = new Date(endDate);
    }

    const invoices = await prisma.invoice.findMany({
      where: whereClause,
      include: {
        student: {
          select: { name: true, enrollment: true, class: { select: { name: true } } }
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
    const institutionId = req.institutionId || req.user?.institutionId;
    const { studentId, title, description, amount, discount, dueDate } = req.body;

    const invoice = await prisma.invoice.create({
      data: {
        institutionId: parseInt(institutionId, 10),
        studentId: parseInt(studentId, 10),
        title,
        description,
        amount: parseFloat(amount),
        discount: discount ? parseFloat(discount) : 0,
        dueDate: new Date(dueDate),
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
    const institutionId = req.institutionId || req.user?.institutionId;
    const { classId, title, description, amount, dueDate } = req.body;

    // Busca alunos ativos da turma selecionada (ou de todas as turmas se não mandar classId)
    let studentWhere = { 
      institutionId: parseInt(institutionId, 10), 
      status: 'ACTIVE' 
    };
    
    if (classId) {
      studentWhere.classId = parseInt(classId, 10);
    }

    const students = await prisma.student.findMany({ where: studentWhere });

    if (students.length === 0) {
      throw new AppError('Nenhum aluno ativo encontrado para gerar cobrança.', 404);
    }

    const invoicesData = students.map(student => ({
      institutionId: parseInt(institutionId, 10),
      studentId: student.id,
      title,
      description,
      amount: parseFloat(amount),
      dueDate: new Date(dueDate),
      status: 'PENDING'
    }));

    const result = await prisma.invoice.createMany({
      data: invoicesData
    });

    res.status(201).json({ 
      success: true, 
      data: result, 
      message: `${result.count} mensalidades geradas com sucesso!` 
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
    const institutionId = req.institutionId || req.user?.institutionId;
    const { id } = req.params;
    const { amountPaid, paidDate, paymentMethod } = req.body;

    const invoice = await prisma.invoice.findFirst({
      where: { id: parseInt(id, 10), institutionId: parseInt(institutionId, 10) }
    });

    if (!invoice) throw new AppError('Cobrança não encontrada.', 404);
    if (invoice.status === 'PAID') throw new AppError('Esta cobrança já consta como paga.', 400);
    if (invoice.status === 'CANCELED') throw new AppError('Não é possível pagar uma cobrança cancelada.', 400);

    const updatedInvoice = await prisma.invoice.update({
      where: { id: parseInt(id, 10) },
      data: {
        status: 'PAID',
        amountPaid: parseFloat(amountPaid),
        paidDate: new Date(paidDate),
        paymentMethod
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
    const institutionId = req.institutionId || req.user?.institutionId;
    const { id } = req.params;

    const invoice = await prisma.invoice.findFirst({
      where: { id: parseInt(id, 10), institutionId: parseInt(institutionId, 10) }
    });

    if (!invoice) throw new AppError('Cobrança não encontrada.', 404);
    if (invoice.status === 'PAID') throw new AppError('Não é possível cancelar uma cobrança que já foi paga.', 400);

    const updatedInvoice = await prisma.invoice.update({
      where: { id: parseInt(id, 10) },
      data: { status: 'CANCELED' }
    });

    res.json({ success: true, data: updatedInvoice, message: 'Cobrança cancelada.' });
  } catch (error) {
    next(error);
  }
};

// ==========================================
// 7. EXCLUIR COBRANÇA (Apenas se houver erro)
// ==========================================
const deleteInvoice = async (req, res, next) => {
  try {
    const institutionId = req.institutionId || req.user?.institutionId;
    const { id } = req.params;

    const invoice = await prisma.invoice.findFirst({
      where: { id: parseInt(id, 10), institutionId: parseInt(institutionId, 10) }
    });

    if (!invoice) throw new AppError('Cobrança não encontrada.', 404);
    if (invoice.status === 'PAID') throw new AppError('Não é possível excluir cobranças já pagas. Faça o estorno (cancelamento) primeiro.', 400);

    await prisma.invoice.delete({
      where: { id: parseInt(id, 10) }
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