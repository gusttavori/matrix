const PDFDocument = require('pdfkit');
const prisma = require('../utils/prisma');
const { AppError } = require('../utils/AppError');
const {
  roundNumber,
  getAcademicSettings,
  calculateSubjectGrades,
  summarizeAttendances,
  evaluateAcademicStatus
} = require('../utils/academicService');

const sanitizeFilename = (rawName) => {
  const cleaned = String(rawName || 'Aluno')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return cleaned || 'Aluno';
};

exports.generateStudentReportCardPDF = async (req, res, next) => {
  try {
    const institutionId = req.institutionId;
    const studentId = parseInt(req.params.studentId, 10);
    const userId = req.user.id;
    const userRole = req.user.role;

    const schoolYear = req.query.year
      ? parseInt(req.query.year, 10)
      : new Date().getUTCFullYear();

    if (!Number.isInteger(schoolYear) || schoolYear < 2000 || schoolYear > 2100) {
      throw new AppError('Ano letivo inválido.', 400);
    }

    // 1. Busca o aluno e instituição com isolamento multi-tenant
    const student = await prisma.student.findFirst({
      where: { id: studentId, institutionId },
      select: {
        id: true,
        userId: true,
        name: true,
        enrollment: true,
        shift: true,
        classId: true,
        class: {
          select: {
            id: true,
            name: true,
            grade: true,
            shift: true,
            schoolYear: true
          }
        },
        institution: {
          select: {
            id: true,
            name: true,
            tradeName: true
          }
        }
      }
    });

    if (!student) {
      throw new AppError('Aluno não encontrado nesta instituição.', 404);
    }

    // 2. Travas de Autorização (IDOR)
    if (userRole === 'STUDENT' && student.userId !== userId) {
      throw new AppError('Acesso negado. Você só pode baixar o seu próprio boletim.', 403);
    }

    if (userRole === 'TEACHER') {
      if (!student.classId) {
        throw new AppError('Acesso negado. Aluno sem turma vinculada.', 403);
      }

      const teacher = await prisma.teacher.findFirst({
        where: { userId, institutionId },
        select: { id: true }
      });

      if (!teacher) {
        throw new AppError('Perfil de professor não encontrado.', 403);
      }

      const hasClassLink = await prisma.teacherClassSubject.findFirst({
        where: {
          institutionId,
          teacherId: teacher.id,
          classId: student.classId
        },
        select: { id: true }
      });

      if (!hasClassLink) {
        throw new AppError('Acesso negado. Você não leciona na turma deste aluno.', 403);
      }
    }

    // 3. Carrega parâmetros acadêmicos, disciplinas da turma, notas e chamadas em paralelo
    const [settings, classSubjectLinks, grades, attendances, periods] = await Promise.all([
      getAcademicSettings(institutionId, schoolYear),
      student.classId
        ? prisma.teacherClassSubject.findMany({
            where: { institutionId, classId: student.classId },
            select: {
              subject: {
                select: { id: true, name: true }
              }
            }
          })
        : Promise.resolve([]),
      prisma.grade.findMany({
        where: {
          institutionId,
          studentId: student.id,
          assessment: {
            institutionId,
            period: { schoolYear }
          }
        },
        select: {
          value: true,
          recoveryGrade: true,
          status: true,
          assessment: {
            select: {
              maxGrade: true,
              subject: { select: { id: true, name: true } },
              period: { select: { number: true, isClosed: true } }
            }
          }
        }
      }),
      prisma.attendance.findMany({
        where: {
          institutionId,
          studentId: student.id,
          lesson: {
            institutionId,
            period: { schoolYear }
          }
        },
        select: {
          status: true,
          lesson: {
            select: {
              subject: { select: { id: true, name: true } }
            }
          }
        }
      }),
      prisma.academicPeriod.findMany({
        where: { institutionId, schoolYear },
        select: { number: true, isClosed: true }
      })
    ]);

    const periodsCount = settings.bimestersCount || 4;
    const finalPeriodClosed = periods.some(
      (p) => p.number === periodsCount && Boolean(p.isClosed)
    );

    // 4. Consolida disciplinas, notas por período e frequência usando o motor central
    const subjectsMap = new Map();

    const ensureSubjectBucket = (subject) => {
      if (!subject || !subject.id) return null;
      if (!subjectsMap.has(subject.id)) {
        subjectsMap.set(subject.id, {
          id: subject.id,
          name: subject.name,
          gradesByPeriod: new Map(),
          attendances: []
        });
      }
      return subjectsMap.get(subject.id);
    };

    for (const link of classSubjectLinks) {
      ensureSubjectBucket(link.subject);
    }

    for (const g of grades) {
      const bucket = ensureSubjectBucket(g.assessment?.subject);
      if (!bucket) continue;
      const pNum = g.assessment?.period?.number || 1;
      if (!bucket.gradesByPeriod.has(pNum)) {
        bucket.gradesByPeriod.set(pNum, []);
      }
      bucket.gradesByPeriod.get(pNum).push(g);
    }

    for (const a of attendances) {
      const bucket = ensureSubjectBucket(a.lesson?.subject);
      if (!bucket) continue;
      bucket.attendances.push({ status: a.status });
    }

    let totalAbsencesGlobal = 0;
    let totalClassesGlobal = 0;

    const consolidatedRows = Array.from(subjectsMap.values())
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
      .map((sub) => {
        const periodAverages = [];
        let sumPeriodAverages = 0;
        let evaluatedPeriodsCount = 0;

        for (let p = 1; p <= periodsCount; p += 1) {
          const pGrades = sub.gradesByPeriod.get(p) || [];
          const stats = calculateSubjectGrades(pGrades, settings.pointsPerPeriod);

          if (stats.gradedCount > 0) {
            periodAverages.push(stats.normalizedAverage);
            sumPeriodAverages += stats.normalizedAverage;
            evaluatedPeriodsCount += 1;
          } else {
            periodAverages.push(null);
          }
        }

        const annualAverage =
          evaluatedPeriodsCount > 0 ? roundNumber(sumPeriodAverages / periodsCount, 1) : 0;

        const attSummary = summarizeAttendances(sub.attendances);
        totalAbsencesGlobal += attSummary.absences;
        totalClassesGlobal += attSummary.totalClasses;

        const hasFinalPeriodGrades = periodAverages[periodsCount - 1] !== null;
        let situacao = 'Cursando';
        let sitColor = '#ca8a04';

        if (hasFinalPeriodGrades || finalPeriodClosed) {
          const statusCode = evaluateAcademicStatus({
            average: annualAverage,
            attendancePercentage: attSummary.attendancePercentage,
            minAverage: settings.minAverage,
            minAttendance: settings.minAttendance
          });

          if (statusCode === 'APROVADO') {
            situacao = 'Aprovado';
            sitColor = '#16a34a';
          } else if (statusCode === 'REPROVADO_FALTA') {
            situacao = 'Rep. Falta';
            sitColor = '#dc2626';
          } else {
            situacao = 'Reprovado';
            sitColor = '#dc2626';
          }
        }

        return {
          subjectName: sub.name,
          periodAverages,
          evaluatedPeriodsCount,
          annualAverage,
          absences: attSummary.absences,
          attendancePercentage: attSummary.attendancePercentage,
          situacao,
          sitColor
        };
      });

    // 5. Geração do PDF após todas as validações e cálculos concluídos
    const doc = new PDFDocument({ size: 'A4', margin: 40 });
    const safeFilename = `Boletim_${sanitizeFilename(student.name)}_${schoolYear}.pdf`;

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${safeFilename}"`);

    doc.pipe(res);

    // --- CABEÇALHO DA INSTITUIÇÃO ---
    const institutionTitle = (
      student.institution.tradeName ||
      student.institution.name ||
      'INSTITUIÇÃO DE ENSINO'
    ).toUpperCase();

    doc.rect(40, 40, 515, 60).fill('#0f172a');
    doc
      .fillColor('#ffffff')
      .fontSize(14)
      .font('Helvetica-Bold')
      .text(institutionTitle, 40, 55, { align: 'center', width: 515 });
    doc
      .fontSize(9)
      .font('Helvetica')
      .text(`BOLETIM ESCOLAR OFICIAL - ANO LETIVO ${schoolYear}`, 40, 75, {
        align: 'center',
        width: 515
      });

    // --- DADOS DO ALUNO ---
    doc.rect(40, 110, 515, 60).fillAndStroke('#f8fafc', '#e2e8f0');
    doc.fillColor('#334155').fontSize(8).font('Helvetica-Bold').text('IDENTIFICAÇÃO DO ALUNO', 50, 118);

    doc.fillColor('#000000').fontSize(10).font('Helvetica');
    doc.text('Nome: ', 50, 135, { continued: true }).font('Helvetica-Bold').text(student.name);
    doc
      .font('Helvetica')
      .text('Matrícula: ', 50, 150, { continued: true })
      .font('Helvetica-Bold')
      .text(student.enrollment);

    doc
      .font('Helvetica')
      .text('Turma: ', 340, 135, { continued: true })
      .font('Helvetica-Bold')
      .text(student.class?.name || 'Não enturmado');
    doc
      .font('Helvetica')
      .text('Turno: ', 340, 150, { continued: true })
      .font('Helvetica-Bold')
      .text(student.class?.shift || student.shift || 'N/D');

    // --- CABEÇALHO DA TABELA DE NOTAS ---
    const periodLabel = periodsCount === 3 ? 'TRI' : 'BIM';
    const colX =
      periodsCount === 3
        ? { disc: 48, periods: [215, 260, 305], avg: 355, faltas: 405, freq: 448, sit: 492 }
        : { disc: 48, periods: [195, 233, 271, 309], avg: 355, faltas: 405, freq: 448, sit: 492 };

    const drawTableHeader = (y) => {
      doc.rect(40, y, 515, 25).fillAndStroke('#e2e8f0', '#cbd5e1');
      doc.fillColor('#0f172a').fontSize(7.5).font('Helvetica-Bold');

      doc.text('DISCIPLINA', colX.disc, y + 8);
      for (let i = 0; i < periodsCount; i += 1) {
        doc.text(`${i + 1}º ${periodLabel}`, colX.periods[i], y + 8);
      }
      doc.text('MÉDIA', colX.avg, y + 8);
      doc.text('FALTAS', colX.faltas, y + 8);
      doc.text('FREQ.', colX.freq, y + 8);
      doc.text('SITUAÇÃO', colX.sit, y + 8);
    };

    let tableStartY = 190;
    let currentY = tableStartY;
    drawTableHeader(currentY);
    currentY += 25;

    let isZebra = false;

    if (consolidatedRows.length === 0) {
      doc.rect(40, currentY, 515, 30).stroke('#e2e8f0');
      doc
        .fillColor('#64748b')
        .font('Helvetica')
        .fontSize(9)
        .text(
          'Nenhum registro acadêmico consolidado para o ano letivo selecionado.',
          40,
          currentY + 10,
          { align: 'center', width: 515 }
        );
      currentY += 30;
    } else {
      consolidatedRows.forEach((row) => {
        // Quebra de página preventiva caso a grade ultrapasse o limite antes das assinaturas
        if (currentY > 640) {
          doc.rect(40, tableStartY, 515, currentY - tableStartY).stroke('#cbd5e1');
          doc.addPage();
          tableStartY = 40;
          currentY = tableStartY;
          drawTableHeader(currentY);
          currentY += 25;
          isZebra = false;
        }

        if (isZebra) {
          doc.rect(40, currentY, 515, 20).fill('#f8fafc');
        } else {
          doc.rect(40, currentY, 515, 20).stroke('#e2e8f0');
        }
        isZebra = !isZebra;

        doc.fillColor('#0f172a').fontSize(8.5).font('Helvetica');
        doc.text(row.subjectName.substring(0, 26), colX.disc, currentY + 6);

        for (let i = 0; i < periodsCount; i += 1) {
          const val = row.periodAverages[i];
          doc.text(val !== null ? val.toFixed(1) : '-', colX.periods[i] + 4, currentY + 6);
        }

        doc
          .font('Helvetica-Bold')
          .text(
            row.evaluatedPeriodsCount > 0 ? row.annualAverage.toFixed(1) : '-',
            colX.avg + 4,
            currentY + 6
          );

        doc
          .font('Helvetica')
          .fillColor(row.absences > 0 ? '#dc2626' : '#0f172a')
          .text(String(row.absences), colX.faltas + 10, currentY + 6);

        doc
          .fillColor(row.attendancePercentage < settings.minAttendance ? '#dc2626' : '#0f172a')
          .text(`${row.attendancePercentage}%`, colX.freq + 2, currentY + 6);

        doc
          .font('Helvetica-Bold')
          .fillColor(row.sitColor)
          .text(row.situacao, colX.sit, currentY + 6);

        currentY += 20;
      });
    }

    doc.rect(40, tableStartY, 515, currentY - tableStartY).stroke('#cbd5e1');

    // --- LEGENDA E RESUMO ---
    if (currentY > 650) {
      doc.addPage();
      currentY = 40;
    }

    const globalFreqPerc =
      totalClassesGlobal > 0
        ? Math.round(((totalClassesGlobal - totalAbsencesGlobal) / totalClassesGlobal) * 100)
        : 100;

    doc.fontSize(8).fillColor('#64748b').font('Helvetica');
    doc.text(
      `* Critérios institucionais de aprovação: Média anual mínima de ${settings.minAverage.toFixed(1)} pontos (escala 0 a 10) e frequência mínima de ${settings.minAttendance}%.`,
      40,
      currentY + 12
    );
    doc.text(
      `* Frequência global no ano letivo: ${globalFreqPerc}% (${totalAbsencesGlobal} ausência(s) em ${totalClassesGlobal} aula(s) registrada(s)).`,
      40,
      currentY + 24
    );

    // --- ASSINATURAS ---
    const signY = 705;
    doc.moveTo(80, signY).lineTo(260, signY).stroke('#94a3b8');
    doc.moveTo(330, signY).lineTo(510, signY).stroke('#94a3b8');

    doc.fillColor('#0f172a').fontSize(9).font('Helvetica-Bold');
    doc.text('Direção / Secretaria Acadêmica', 80, signY + 5, { width: 180, align: 'center' });
    doc.text('Assinatura do Responsável Legal', 330, signY + 5, { width: 180, align: 'center' });

    // --- RODAPÉ ---
    doc.fontSize(7).font('Helvetica').fillColor('#94a3b8');
    const emissao = new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });
    doc.text(
      `Documento eletrônico gerado em ${emissao} pelo sistema Educação Matrix.`,
      40,
      780,
      { align: 'center', width: 515 }
    );

    doc.end();
  } catch (error) {
    next(error);
  }
};