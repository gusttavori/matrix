import { useState, useEffect } from 'react';
import api from '../../services/api';
import { useToast } from '../../hooks/useToast';
import Card from '../../components/Card';
import Loading from '../../components/Loading';
import Badge from '../../components/Badge';
import EmptyState from '../../components/EmptyState';
import { Download } from 'lucide-react';
import Button from '../../components/Button';

const formatBimesterGrade = (value) => {
  if (value === null || value === undefined || value === '') return '-';
  const num = Number(value);
  return Number.isFinite(num) && num > 0 ? num.toFixed(1) : '-';
};

const calculateFinalGrade = (item) => {
  if (
    item?.finalAverage !== null &&
    item?.finalAverage !== undefined &&
    item?.finalAverage !== ''
  ) {
    const backendAvg = Number(item.finalAverage);
    if (Number.isFinite(backendAvg)) return backendAvg;
  }

  const grades = item?.grades || {};
  const b1 = Number(grades['1B']) || 0;
  const b2 = Number(grades['2B']) || 0;
  const b3 = Number(grades['3B']) || 0;
  const b4 = Number(grades['4B']) || 0;
  return (b1 + b2 + b3 + b4) / 4;
};

export default function ReportCardPage() {
  const { success, error } = useToast();
  const [reportCard, setReportCard] = useState([]);
  const [loading, setLoading] = useState(true);
  const [studentData, setStudentData] = useState(null);
  const [isDownloading, setIsDownloading] = useState(false);

  const schoolYear = studentData?.class?.schoolYear || new Date().getFullYear();

  useEffect(() => {
    let isMounted = true;

    async function loadData() {
      try {
        const dashRes = await api.get('/api/student-panel/dashboard');
        const student = dashRes.data?.data?.student || null;
        if (!isMounted) return;
        setStudentData(student);

        const year = student?.class?.schoolYear || new Date().getFullYear();
        const reportRes = await api.get(`/api/student-panel/report-card?year=${year}`);
        if (!isMounted) return;
        setReportCard(Array.isArray(reportRes.data?.data) ? reportRes.data.data : []);
      } catch {
        if (isMounted) {
          error('Erro ao carregar o boletim escolar.');
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    }

    loadData();
    return () => {
      isMounted = false;
    };
  }, [error]);

  if (loading) return <Loading text="Carregando notas..." />;

  const handleDownloadPDF = async () => {
    if (isDownloading) return;
    if (!studentData?.id) {
      error('Dados do aluno não encontrados.');
      return;
    }

    setIsDownloading(true);
    try {
      const response = await api.get(
        `/api/reports/student/${studentData.id}/pdf?year=${schoolYear}`,
        { responseType: 'blob' }
      );

      const blob = new Blob([response.data], { type: 'application/pdf' });
      const url = window.URL.createObjectURL(blob);
      const safeName = String(studentData.name || 'Aluno')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-zA-Z0-9_-]+/g, '_');

      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `Boletim_${safeName}_${schoolYear}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.remove();

      setTimeout(() => window.URL.revokeObjectURL(url), 1000);
      success('Download do boletim iniciado!');
    } catch {
      error('Erro ao gerar o PDF oficial.');
    } finally {
      setIsDownloading(false);
    }
  };

  return (
    <div style={{ minWidth: 0, width: '100%', paddingBottom: '2rem' }}>
      <div
        className="page-header"
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: '1rem',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: '2rem'
        }}
      >
        <div>
          <h1 className="page-header__title">Boletim Escolar</h1>
          <p className="page-header__subtitle">
            Desempenho Acadêmico - Ano Letivo {schoolYear}
            {studentData?.class?.name ? ` • Turma: ${studentData.class.name}` : ''}
          </p>
        </div>
        <div>
          <Button
            icon={Download}
            onClick={handleDownloadPDF}
            loading={isDownloading}
            disabled={!studentData?.id}
          >
            {isDownloading ? 'Gerando PDF...' : 'Baixar Boletim Oficial (PDF)'}
          </Button>
        </div>
      </div>

      <Card>
        {reportCard.length === 0 ? (
          <EmptyState
            title="Nenhuma disciplina lançada"
            description="Você ainda não possui disciplinas vinculadas à sua turma para este ano letivo."
          />
        ) : (
          <div
            style={{
              width: '100%',
              overflowX: 'auto',
              WebkitOverflowScrolling: 'touch',
              paddingBottom: '0.5rem'
            }}
          >
            <table className="table print-table" style={{ width: '100%', minWidth: '750px' }}>
              <thead>
                <tr>
                  <th
                    rowSpan="2"
                    style={{ verticalAlign: 'middle', backgroundColor: 'var(--gray-50)' }}
                  >
                    Disciplina
                  </th>
                  <th
                    colSpan="4"
                    style={{
                      textAlign: 'center',
                      borderBottom: '1px solid var(--border-color)',
                      backgroundColor: 'var(--gray-50)'
                    }}
                  >
                    Notas Bimestrais
                  </th>
                  <th
                    rowSpan="2"
                    style={{
                      verticalAlign: 'middle',
                      textAlign: 'center',
                      backgroundColor: 'var(--gray-50)'
                    }}
                  >
                    Média Final
                  </th>
                  <th
                    colSpan="3"
                    style={{
                      textAlign: 'center',
                      borderBottom: '1px solid var(--border-color)',
                      backgroundColor: 'var(--gray-50)'
                    }}
                  >
                    Frequência
                  </th>
                </tr>
                <tr>
                  <th
                    style={{
                      textAlign: 'center',
                      fontSize: '0.875rem',
                      backgroundColor: 'var(--gray-50)'
                    }}
                  >
                    1º Bim
                  </th>
                  <th
                    style={{
                      textAlign: 'center',
                      fontSize: '0.875rem',
                      backgroundColor: 'var(--gray-50)'
                    }}
                  >
                    2º Bim
                  </th>
                  <th
                    style={{
                      textAlign: 'center',
                      fontSize: '0.875rem',
                      backgroundColor: 'var(--gray-50)'
                    }}
                  >
                    3º Bim
                  </th>
                  <th
                    style={{
                      textAlign: 'center',
                      fontSize: '0.875rem',
                      backgroundColor: 'var(--gray-50)'
                    }}
                  >
                    4º Bim
                  </th>
                  <th
                    style={{
                      textAlign: 'center',
                      fontSize: '0.875rem',
                      backgroundColor: 'var(--gray-50)'
                    }}
                  >
                    Aulas
                  </th>
                  <th
                    style={{
                      textAlign: 'center',
                      fontSize: '0.875rem',
                      backgroundColor: 'var(--gray-50)'
                    }}
                  >
                    Faltas
                  </th>
                  <th
                    style={{
                      textAlign: 'center',
                      fontSize: '0.875rem',
                      backgroundColor: 'var(--gray-50)'
                    }}
                  >
                    % Freq
                  </th>
                </tr>
              </thead>
              <tbody>
                {reportCard.map((item, idx) => {
                  const finalNumeric = calculateFinalGrade(item);
                  const passingGrade = Number(item.passingGrade) || 6.0;
                  const hasAnyGrade =
                    (Number(item.grades?.['1B']) || 0) > 0 ||
                    (Number(item.grades?.['2B']) || 0) > 0 ||
                    (Number(item.grades?.['3B']) || 0) > 0 ||
                    (Number(item.grades?.['4B']) || 0) > 0;
                  const passed = finalNumeric >= passingGrade;
                  const attendancePct = Number(item.attendancePercentage ?? 100);
                  const totalAbsences = Number(item.totalAbsences ?? 0);

                  return (
                    <tr key={item.subjectId || item.subject || idx}>
                      <td style={{ fontWeight: '600', color: 'var(--gray-900)' }}>
                        {item.subject}
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        {formatBimesterGrade(item.grades?.['1B'])}
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        {formatBimesterGrade(item.grades?.['2B'])}
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        {formatBimesterGrade(item.grades?.['3B'])}
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        {formatBimesterGrade(item.grades?.['4B'])}
                      </td>

                      <td
                        style={{
                          textAlign: 'center',
                          fontWeight: 'bold',
                          color: !hasAnyGrade
                            ? 'var(--gray-500)'
                            : passed
                              ? 'var(--success-600)'
                              : 'var(--danger-600)'
                        }}
                      >
                        {hasAnyGrade ? finalNumeric.toFixed(1) : '-'}
                      </td>

                      <td style={{ textAlign: 'center' }}>{item.totalClasses ?? 0}</td>
                      <td
                        style={{
                          textAlign: 'center',
                          color: totalAbsences > 0 ? 'var(--danger-600)' : 'inherit',
                          fontWeight: totalAbsences > 0 ? '600' : 'normal'
                        }}
                      >
                        {totalAbsences}
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <Badge variant={attendancePct >= 75 ? 'success' : 'danger'}>
                          {attendancePct}%
                        </Badge>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}