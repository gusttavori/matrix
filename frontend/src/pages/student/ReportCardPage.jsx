import { useState, useEffect } from 'react';
import { useAuth } from '../../hooks/useAuth';
import api from '../../services/api';
import { useToast } from '../../hooks/useToast';
import Card from '../../components/Card';
import Loading from '../../components/Loading';
import Badge from '../../components/Badge';
import { Download, Printer } from 'lucide-react';
import Button from '../../components/Button';

export default function ReportCardPage() {
  const { user } = useAuth();
  const { success, error } = useToast();
  const [reportCard, setReportCard] = useState([]);
  const [loading, setLoading] = useState(true);
  const [studentData, setStudentData] = useState(null);
  const [isDownloading, setIsDownloading] = useState(false);

  useEffect(() => {
    async function loadData() {
      try {
        const [reportRes, dashRes] = await Promise.all([
          api.get('/api/student-panel/report-card'),
          api.get('/api/student-panel/dashboard')
        ]);
        setReportCard(reportRes.data.data);
        setStudentData(dashRes.data.data.student);
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, []);

  if (loading) return <Loading text="Carregando notas..." />;

  const calculateFinalGrade = (grades) => {
    const sum = (grades['1B'] || 0) + (grades['2B'] || 0) + (grades['3B'] || 0) + (grades['4B'] || 0);
    return (sum / 4).toFixed(1);
  };

  // NOVA FUNÇÃO: Chama a rota do Backend e faz o download do arquivo gerado pelo PDFKit
  const handleDownloadPDF = async () => {
    if (!studentData?.id) return error("Dados do aluno não encontrados.");
    
    setIsDownloading(true);
    try {
      const response = await api.get(`/api/reports/student/${studentData.id}/pdf`, {
        responseType: 'blob' // Crucial para arquivos binários (PDF)
      });
      
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `Boletim_${studentData.name.replace(/\s+/g, '_')}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.parentNode.removeChild(link);
      
      success("Download do boletim iniciado!");
    } catch (err) {
      error("Erro ao gerar o PDF oficial.");
      console.error(err);
    } finally {
      setIsDownloading(false);
    }
  };

  return (
    <div style={{ minWidth: 0, width: '100%', paddingBottom: '2rem' }}>
      
      <div className="page-header" style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem' }}>
        <div>
          <h1 className="page-header__title">Boletim Escolar</h1>
          <p className="page-header__subtitle">Desempenho Acadêmico - {new Date().getFullYear()}</p>
        </div>
        <div>
          {/* Botão trocado de "window.print()" para acionar o download do Back-end */}
          <Button 
            icon={Download} 
            onClick={handleDownloadPDF} 
            loading={isDownloading}
          >
            {isDownloading ? 'Gerando PDF...' : 'Baixar Boletim Oficial (PDF)'}
          </Button>
        </div>
      </div>

      <Card>
        <div style={{ width: '100%', overflowX: 'auto', WebkitOverflowScrolling: 'touch', paddingBottom: '0.5rem' }}>
          <table className="table print-table" style={{ width: '100%', minWidth: '750px' }}>
            <thead>
              <tr>
                <th rowSpan="2" style={{ verticalAlign: 'middle', backgroundColor: 'var(--gray-50)' }}>Disciplina</th>
                <th colSpan="4" style={{ textAlign: 'center', borderBottom: '1px solid var(--border-color)', backgroundColor: 'var(--gray-50)' }}>Notas Bimestrais</th>
                <th rowSpan="2" style={{ verticalAlign: 'middle', textAlign: 'center', backgroundColor: 'var(--gray-50)' }}>Média Final</th>
                <th colSpan="3" style={{ textAlign: 'center', borderBottom: '1px solid var(--border-color)', backgroundColor: 'var(--gray-50)' }}>Frequência</th>
              </tr>
              <tr>
                <th style={{ textAlign: 'center', fontSize: '0.875rem', backgroundColor: 'var(--gray-50)' }}>1º Bim</th>
                <th style={{ textAlign: 'center', fontSize: '0.875rem', backgroundColor: 'var(--gray-50)' }}>2º Bim</th>
                <th style={{ textAlign: 'center', fontSize: '0.875rem', backgroundColor: 'var(--gray-50)' }}>3º Bim</th>
                <th style={{ textAlign: 'center', fontSize: '0.875rem', backgroundColor: 'var(--gray-50)' }}>4º Bim</th>
                <th style={{ textAlign: 'center', fontSize: '0.875rem', backgroundColor: 'var(--gray-50)' }}>Aulas</th>
                <th style={{ textAlign: 'center', fontSize: '0.875rem', backgroundColor: 'var(--gray-50)' }}>Faltas</th>
                <th style={{ textAlign: 'center', fontSize: '0.875rem', backgroundColor: 'var(--gray-50)' }}>% Freq</th>
              </tr>
            </thead>
            <tbody>
              {reportCard.map((item, idx) => {
                const final = parseFloat(calculateFinalGrade(item.grades));
                const passed = final >= 6.0;
                
                return (
                  <tr key={idx}>
                    <td style={{ fontWeight: '600', color: 'var(--gray-900)' }}>{item.subject}</td>
                    <td style={{ textAlign: 'center' }}>{item.grades['1B'] > 0 ? item.grades['1B'].toFixed(1) : '-'}</td>
                    <td style={{ textAlign: 'center' }}>{item.grades['2B'] > 0 ? item.grades['2B'].toFixed(1) : '-'}</td>
                    <td style={{ textAlign: 'center' }}>{item.grades['3B'] > 0 ? item.grades['3B'].toFixed(1) : '-'}</td>
                    <td style={{ textAlign: 'center' }}>{item.grades['4B'] > 0 ? item.grades['4B'].toFixed(1) : '-'}</td>
                    
                    <td style={{ textAlign: 'center', fontWeight: 'bold', color: passed ? 'var(--success-600)' : 'var(--danger-600)' }}>
                      {final > 0 ? final : '-'}
                    </td>
                    
                    <td style={{ textAlign: 'center' }}>{item.totalClasses}</td>
                    <td style={{ textAlign: 'center', color: item.totalAbsences > 0 ? 'var(--danger-600)' : 'inherit', fontWeight: item.totalAbsences > 0 ? '600' : 'normal' }}>
                      {item.totalAbsences}
                    </td>
                    <td style={{ textAlign: 'center' }}>
                      <Badge variant={item.attendancePercentage >= 75 ? 'success' : 'danger'}>
                        {item.attendancePercentage}%
                      </Badge>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}