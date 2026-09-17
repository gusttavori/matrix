const PDFDocument = require('pdfkit');
const prisma = require('../utils/prisma');
const { AppError } = require('../utils/AppError');

exports.generateStudentReportCardPDF = async (req, res, next) => {
  try {
    const { studentId } = req.params;
    const institutionId = req.institutionId || req.user?.institutionId;
    
    // Ano letivo atual (pode vir por query param, assumindo ano atual por padrão)
    const schoolYear = req.query.year ? parseInt(req.query.year) : new Date().getFullYear();

    // 1. Busca os dados complexos (Filtrando pelo ano letivo)
    const student = await prisma.student.findFirst({
      where: { id: parseInt(studentId), institutionId: parseInt(institutionId) },
      include: {
        class: true,
        institution: true,
        grades: {
          where: { assessment: { period: { schoolYear: schoolYear } } },
          include: {
            assessment: {
              include: { subject: true, period: true }
            }
          }
        },
        attendances: {
          where: { lesson: { period: { schoolYear: schoolYear } } },
          include: { 
            lesson: {
              include: { subject: true }
            }
          }
        }
      }
    });

    if (!student) {
      throw new AppError('Aluno não encontrado.', 404);
    }

    // 2. Processamento dos Dados (Agrupando por Disciplina)
    const reportData = {};
    let totalAbsencesGlobal = 0;

    // Inicializa disciplinas e soma notas nos bimestres corretos
    student.grades.forEach(g => {
      const subName = g.assessment.subject.name;
      if (!reportData[subName]) {
        reportData[subName] = { b1: 0, b2: 0, b3: 0, b4: 0, total: 0, faltas: 0 };
      }
      
      const periodNum = g.assessment.period.number; // 1, 2, 3 ou 4
      const val = parseFloat(g.value) || 0;
      const rec = parseFloat(g.recoveryGrade) || 0;
      const finalGrade = rec > val ? rec : val;

      if (periodNum === 1) reportData[subName].b1 += finalGrade;
      else if (periodNum === 2) reportData[subName].b2 += finalGrade;
      else if (periodNum === 3) reportData[subName].b3 += finalGrade;
      else if (periodNum === 4) reportData[subName].b4 += finalGrade;

      reportData[subName].total += finalGrade;
    });

    // Conta as faltas do aluno
    student.attendances.forEach(a => {
      if (a.status === 'ABSENT' && a.lesson && a.lesson.subject) {
        const subName = a.lesson.subject.name;
        if (!reportData[subName]) {
          reportData[subName] = { b1: 0, b2: 0, b3: 0, b4: 0, total: 0, faltas: 0 };
        }
        reportData[subName].faltas += 1;
        totalAbsencesGlobal += 1;
      }
    });

    // 3. Configura o documento PDF
    const doc = new PDFDocument({ size: 'A4', margin: 40 });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename=Boletim_${student.name.replace(/\s+/g, '_')}_${schoolYear}.pdf`);

    doc.pipe(res);

    // --- CABEÇALHO PREMIUM DA INSTITUIÇÃO ---
    doc.rect(40, 40, 515, 60).fill('#0f172a'); // Fundo escuro Matrix
    doc.fillColor('#ffffff').fontSize(14).font('Helvetica-Bold').text((student.institution.tradeName || student.institution.name).toUpperCase(), 40, 55, { align: 'center', width: 515 });
    doc.fontSize(9).font('Helvetica').text(`BOLETIM ESCOLAR OFICIAL - ANO LETIVO ${schoolYear}`, 40, 75, { align: 'center', width: 515 });
    
    // --- DADOS DO ALUNO ---
    doc.fillColor('#000000');
    doc.rect(40, 110, 515, 60).fillAndStroke('#f8fafc', '#e2e8f0');
    doc.fillColor('#334155').fontSize(8).font('Helvetica-Bold').text('IDENTIFICAÇÃO DO ALUNO', 50, 118);
    
    doc.fillColor('#000000').fontSize(10).font('Helvetica');
    doc.text(`Nome: `, 50, 135, { continued: true }).font('Helvetica-Bold').text(student.name);
    doc.font('Helvetica').text(`Matrícula: `, 50, 150, { continued: true }).font('Helvetica-Bold').text(student.enrollment);
    
    doc.font('Helvetica').text(`Turma: `, 350, 135, { continued: true }).font('Helvetica-Bold').text(student.class?.name || 'Não enturmado');
    doc.font('Helvetica').text(`Turno: `, 350, 150, { continued: true }).font('Helvetica-Bold').text(student.class?.shift || 'N/D');

    // --- TABELA DE NOTAS ---
    let currentY = 190;
    
    // Cabeçalho da Tabela
    doc.rect(40, currentY, 515, 25).fillAndStroke('#e2e8f0', '#cbd5e1');
    doc.fillColor('#0f172a').fontSize(8).font('Helvetica-Bold');
    
    // Posições X das colunas
    const colX = { disc: 50, b1: 220, b2: 265, b3: 310, b4: 355, total: 410, faltas: 450, sit: 490 };
    
    doc.text('DISCIPLINA', colX.disc, currentY + 8);
    doc.text('1º BIM', colX.b1, currentY + 8);
    doc.text('2º BIM', colX.b2, currentY + 8);
    doc.text('3º BIM', colX.b3, currentY + 8);
    doc.text('4º BIM', colX.b4, currentY + 8);
    doc.text('MÉDIA', colX.total, currentY + 8);
    doc.text('FALTAS', colX.faltas, currentY + 8);
    doc.text('STATUS', colX.sit, currentY + 8);

    currentY += 25;
    let isZebra = false;
    const subjects = Object.keys(reportData).sort();

    if (subjects.length === 0) {
      doc.rect(40, currentY, 515, 30).stroke('#e2e8f0');
      doc.fillColor('#64748b').font('Helvetica').text('Nenhum registro acadêmico consolidado para o ano letivo atual.', 40, currentY + 10, { align: 'center', width: 515 });
      currentY += 30;
    } else {
      subjects.forEach((subName) => {
        const data = reportData[subName];
        
        if (isZebra) doc.rect(40, currentY, 515, 20).fill('#f8fafc');
        else doc.rect(40, currentY, 515, 20).stroke('#e2e8f0');
        isZebra = !isZebra;

        doc.fillColor('#0f172a').fontSize(9).font('Helvetica');
        
        let situacao = 'Cursando';
        let sitColor = '#ca8a04'; // Amarelo

        // Regra base: Média dividida por 4. Se tiver 4 bimestres fechados, avalia aprovação.
        const mediaFinal = (data.total / 4).toFixed(1);

        if (data.b4 > 0) { // Simplificação: se tem nota no 4B, julgamos o final
           if (mediaFinal >= 6.0) {
             situacao = 'Aprovado';
             sitColor = '#16a34a'; // Verde
           } else {
             situacao = 'Reprovado';
             sitColor = '#dc2626'; // Vermelho
           }
        }

        doc.text(subName.substring(0, 30), colX.disc, currentY + 6);
        doc.text(data.b1 > 0 ? data.b1.toFixed(1) : '-', colX.b1 + 5, currentY + 6);
        doc.text(data.b2 > 0 ? data.b2.toFixed(1) : '-', colX.b2 + 5, currentY + 6);
        doc.text(data.b3 > 0 ? data.b3.toFixed(1) : '-', colX.b3 + 5, currentY + 6);
        doc.text(data.b4 > 0 ? data.b4.toFixed(1) : '-', colX.b4 + 5, currentY + 6);
        
        doc.font('Helvetica-Bold').text(mediaFinal > 0 ? mediaFinal : '-', colX.total + 5, currentY + 6);
        
        doc.font('Helvetica').fillColor(data.faltas > 0 ? '#dc2626' : '#0f172a').text(data.faltas.toString(), colX.faltas + 10, currentY + 6);
        
        doc.font('Helvetica-Bold').fillColor(sitColor).text(situacao, colX.sit, currentY + 6);
        
        currentY += 20;
      });
    }

    doc.rect(40, 190, 515, currentY - 190).stroke('#cbd5e1');
    doc.moveDown(2);

    // --- LEGENDA E RESUMO ---
    doc.fontSize(8).fillColor('#64748b').font('Helvetica');
    doc.text('* Critério de aprovação adotado: Média final igual ou superior a 6.0 pontos.', 40, currentY + 10);
    doc.text(`* Total de faltas acumuladas no ano letivo: ${totalAbsencesGlobal} ausências.`, 40, currentY + 20);

    // --- ASSINATURAS ---
    const signY = 700;
    doc.moveTo(80, signY).lineTo(260, signY).stroke('#94a3b8');
    doc.moveTo(330, signY).lineTo(510, signY).stroke('#94a3b8');

    doc.fillColor('#0f172a').fontSize(9).font('Helvetica-Bold');
    doc.text('Direção / Secretaria Acadêmica', 80, signY + 5, { width: 180, align: 'center' });
    doc.text('Assinatura do Responsável Legal', 330, signY + 5, { width: 180, align: 'center' });

    // --- RODAPÉ ---
    doc.fontSize(7).font('Helvetica').fillColor('#94a3b8');
    const emissao = new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });
    doc.text(`Documento eletrônico gerado em ${emissao} pelo sistema Educação Matrix.`, 40, 780, { align: 'center', width: 515 });

    doc.end();
  } catch (error) {
    console.error("Erro na geração do PDF:", error);
    next(error);
  }
};