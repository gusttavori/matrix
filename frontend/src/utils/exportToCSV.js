// frontend/src/utils/exportToCSV.js

// Função genérica para disparar o download
const triggerDownload = (csvContent, fileName) => {
  const blob = new Blob(["\uFEFF" + csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.setAttribute("href", url);
  link.setAttribute("download", fileName);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
};

// 1. Exportação: Auditoria do Gestor
export const exportOverviewToCSV = (overviewData, className) => {
  if (!overviewData || !overviewData.students.length) return;
  let csvContent = "Aluno;";
  overviewData.academicData.forEach(sub => {
    csvContent += `${sub.subjectName} (Nota);${sub.subjectName} (Faltas);`;
  });
  csvContent += "\n";

  overviewData.students.forEach(student => {
    let row = `${student.name};`;
    overviewData.academicData.forEach(sub => {
      let totalPts = 0;
      sub.assessments.forEach(a => {
        const g = a.grades.find(g => g.studentId === student.id);
        if (g && g.status === 'GRADED') {
          const val = parseFloat(g.value) || 0;
          const rec = parseFloat(g.recoveryGrade) || 0;
          totalPts += rec > val ? rec : val;
        }
      });
      let totalAbs = 0;
      sub.lessons.forEach(l => {
        const att = l.attendances.find(a => a.studentId === student.id);
        if (att && att.status === 'ABSENT') totalAbs += 1;
      });
      row += `${totalPts > 0 ? totalPts : '-'};${totalAbs > 0 ? totalAbs : '-'};`;
    });
    csvContent += row + "\n";
  });
  triggerDownload(csvContent, `Rendimento_Global_${className.replace(/\s+/g, '_')}.csv`);
};

// 2. Exportação: Aba de Notas do Professor
export const exportGradesToCSV = (assessment, gradesMap, students) => {
  if (!assessment || !students.length) return;
  const dateStr = new Date(assessment.date).toLocaleDateString('pt-BR', { timeZone: 'UTC' });
  
  let csvContent = `Avaliação: ${assessment.name};Data: ${dateStr};Max: ${assessment.maxGrade} pts\n\n`;
  csvContent += "Nº;Aluno;Status;Nota;Recuperação;Observação\n";

  students.forEach((student, idx) => {
    const g = gradesMap[student.id] || { value: '', recoveryGrade: '', status: 'NOT_TAKEN', observation: '' };
    const statusStr = g.status === 'GRADED' ? 'Realizada' : 'Não Realizada';
    csvContent += `${idx + 1};${student.name};${statusStr};${g.value || '-'};${g.recoveryGrade || '-'};${g.observation || '-'}\n`;
  });
  triggerDownload(csvContent, `Notas_${assessment.name.replace(/\s+/g, '_')}.csv`);
};

// 3. Exportação: Aba de Frequência do Professor
export const exportAttendanceToCSV = (lesson, attendanceMap, students) => {
  if (!lesson || !students.length) return;
  const dateStr = new Date(lesson.date).toLocaleDateString('pt-BR', { timeZone: 'UTC' });
  
  let csvContent = `Data da Aula: ${dateStr};Conteúdo: ${lesson.content}\n\n`;
  csvContent += "Nº;Aluno;Situação\n";

  students.forEach((student, idx) => {
    const status = attendanceMap[student.id] || 'PRESENT';
    const statusMap = { PRESENT: 'Presente', ABSENT: 'Falta', EXCUSED: 'Falta Justificada' };
    csvContent += `${idx + 1};${student.name};${statusMap[status]}\n`;
  });
  triggerDownload(csvContent, `Chamada_${dateStr.replace(/\//g, '-')}.csv`);
};

// 4. Exportação: Aba de Aulas (Cronograma)
export const exportLessonsListToCSV = (lessons) => {
  if (!lessons.length) return;
  let csvContent = "Data;Conteúdo Ministrado;Observações\n";
  
  lessons.forEach(lesson => {
    const dateStr = new Date(lesson.date).toLocaleDateString('pt-BR', { timeZone: 'UTC' });
    csvContent += `${dateStr};${lesson.content || '-'};${lesson.observations || '-'}\n`;
  });
  triggerDownload(csvContent, `Cronograma_Aulas.csv`);
};