import React, { useState, useEffect } from 'react';
import api from '../../services/api';
import { useToast } from '../../hooks/useToast';
import Card from '../../components/Card';
import Button from '../../components/Button';
import Loading from '../../components/Loading';
import { Users, ArrowLeft, Download } from 'lucide-react';
import { exportOverviewToCSV } from '../../utils/exportToCSV';

export default function AcademicAudit() {
  const { error } = useToast();
  
  const [classes, setClasses] = useState([]);
  const [periods, setPeriods] = useState([]);
  const [selectedPeriod, setSelectedPeriod] = useState('');
  const [selectedClass, setSelectedClass] = useState(null);
  
  const [overviewData, setOverviewData] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const fetchInitialData = async () => {
      setLoading(true);
      try {
        const [classesRes, periodsRes] = await Promise.all([
          api.get('/api/classes'),
          api.get('/api/institutions/academic-periods')
        ]);
        
        setClasses(classesRes.data.data);
        setPeriods(periodsRes.data.data);
        
        if (periodsRes.data.data.length > 0) {
          setSelectedPeriod(periodsRes.data.data[0].id.toString());
        }
      } catch (err) {
        error('Erro ao carregar dados iniciais da instituição.');
      } finally {
        setLoading(false);
      }
    };
    fetchInitialData();
  }, []);

  // Agora a função aceita o período novo como parâmetro opcional para evitar atraso de estado (State Lag)
  const loadClassOverview = async (classItem, periodOverride) => {
    const periodToFetch = periodOverride !== undefined ? periodOverride : selectedPeriod;
    
    setSelectedClass(classItem);
    setLoading(true);
    try {
      const res = await api.get(`/api/manager/class/${classItem.id}/overview${periodToFetch ? `?periodId=${periodToFetch}` : ''}`);
      setOverviewData(res.data.data);
    } catch (err) {
      error('Erro ao carregar o panorama da turma.');
      setSelectedClass(null);
    } finally {
      setLoading(false);
    }
  };

  const calculateStudentGrade = (studentId, assessments) => {
    let total = 0;
    assessments.forEach(assessment => {
      const gradeRecord = assessment.grades.find(g => g.studentId === studentId);
      if (gradeRecord && gradeRecord.status === 'GRADED') {
        const value = parseFloat(gradeRecord.value) || 0;
        const rec = parseFloat(gradeRecord.recoveryGrade) || 0;
        total += rec > value ? rec : value;
      }
    });
    return total;
  };

  const calculateStudentAbsences = (studentId, lessons) => {
    let absences = 0;
    lessons.forEach(lesson => {
      const attendance = lesson.attendances.find(a => a.studentId === studentId);
      if (attendance && attendance.status === 'ABSENT') {
        absences += 1;
      }
    });
    return absences;
  };

  if (loading && !selectedClass) return <Loading text="Carregando painel de auditoria..." />;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <h2 style={{ fontSize: '1.5rem', fontWeight: 'bold', color: 'var(--text-main)' }}>
          Auditoria Acadêmica
        </h2>
        
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <label style={{ fontWeight: '500', color: 'var(--text-secondary)' }}>Período Letivo:</label>
          <select 
            className="select" 
            value={selectedPeriod} 
            onChange={(e) => {
              const newPeriod = e.target.value;
              setSelectedPeriod(newPeriod);
              // Dispara a busca automaticamente se uma turma já estiver aberta
              if (selectedClass) {
                loadClassOverview(selectedClass, newPeriod);
              }
            }}
            style={{ minWidth: '150px' }}
          >
            <option value="">Anual (Todos)</option>
            {periods.map(p => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
        </div>
      </div>

      {!selectedClass ? (
        <Card title="Selecione uma Turma para Analisar">
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(250px, 1fr))', gap: '1.5rem', marginTop: '1rem' }}>
            {classes.map(cls => (
              <div 
                key={cls.id} 
                onClick={() => loadClassOverview(cls)}
                style={{
                  border: '1px solid var(--border-color)', borderRadius: 'var(--radius-lg)', padding: '1.5rem', cursor: 'pointer',
                  transition: 'all 0.2s ease', backgroundColor: 'var(--bg-color)', display: 'flex', flexDirection: 'column',
                  gap: '1rem', boxShadow: '0 2px 4px rgba(0,0,0,0.05)'
                }}
                onMouseEnter={(e) => e.currentTarget.style.borderColor = 'var(--primary-500)'}
                onMouseLeave={(e) => e.currentTarget.style.borderColor = 'var(--border-color)'}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                  <div style={{ backgroundColor: 'var(--primary-100)', color: 'var(--primary-700)', padding: '0.75rem', borderRadius: 'var(--radius-md)' }}>
                    <Users size={24} />
                  </div>
                  <div>
                    <h3 style={{ fontWeight: 'bold', fontSize: '1.1rem', color: 'var(--text-main)', margin: 0 }}>{cls.name}</h3>
                    <span style={{ fontSize: '0.875rem', color: 'var(--text-secondary)' }}>{cls.shift}</span>
                  </div>
                </div>
                <Button variant="secondary" style={{ width: '100%' }}>Ver Rendimento</Button>
              </div>
            ))}
            {classes.length === 0 && <p style={{ color: 'var(--text-secondary)' }}>Nenhuma turma encontrada.</p>}
          </div>
        </Card>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          
          <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
            <Button variant="secondary" icon={ArrowLeft} onClick={() => { setSelectedClass(null); setOverviewData(null); }}>
              Voltar para Turmas
            </Button>
            
            {/* O botão 'Atualizar Dados' foi removido daqui para deixar a UI mais limpa e moderna */}
            
            <Button 
              icon={Download} 
              onClick={() => exportOverviewToCSV(overviewData, selectedClass.name)}
              disabled={!overviewData || overviewData.students.length === 0}
            >
              Exportar para Excel (CSV)
            </Button>
          </div>

          <Card title={`Panorama Acadêmico: ${selectedClass.name}`}>
            {loading ? (
              <Loading text="Processando notas e faltas..." />
            ) : overviewData && overviewData.students.length > 0 ? (
              <div className="table-scroll" style={{ overflowX: 'auto', paddingBottom: '1rem' }}>
                <table className="table" style={{ width: '100%', minWidth: '1000px', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr>
                      <th style={{ position: 'sticky', left: 0, backgroundColor: 'var(--bg-color)', zIndex: 10, width: '250px', borderRight: '2px solid var(--border-color)' }}>Aluno</th>
                      {overviewData.academicData.map(subject => (
                        <th key={subject.subjectId} colSpan="2" style={{ textAlign: 'center', borderRight: '1px solid var(--border-color)' }}>
                          {subject.subjectName}
                        </th>
                      ))}
                      <th colSpan="2" style={{ textAlign: 'center', backgroundColor: 'var(--gray-100)', borderLeft: '2px solid var(--gray-300)' }}>
                        TOTAL GERAL
                      </th>
                    </tr>
                    <tr>
                      <th style={{ position: 'sticky', left: 0, backgroundColor: 'var(--bg-color)', zIndex: 10, borderRight: '2px solid var(--border-color)' }}></th>
                      {overviewData.academicData.map(subject => (
                        <React.Fragment key={`${subject.subjectId}-headers`}>
                          <th style={{ textAlign: 'center', fontSize: '0.8rem', color: 'var(--primary-700)', backgroundColor: 'var(--primary-50)' }}>Nota</th>
                          <th style={{ textAlign: 'center', fontSize: '0.8rem', color: 'var(--danger-700)', backgroundColor: 'var(--danger-50)', borderRight: '1px solid var(--border-color)' }}>Faltas</th>
                        </React.Fragment>
                      ))}
                      <th style={{ textAlign: 'center', fontSize: '0.8rem', color: 'var(--gray-700)', backgroundColor: 'var(--gray-200)', borderLeft: '2px solid var(--gray-300)' }}>Pts</th>
                      <th style={{ textAlign: 'center', fontSize: '0.8rem', color: 'var(--gray-700)', backgroundColor: 'var(--gray-200)' }}>Faltas</th>
                    </tr>
                  </thead>
                  <tbody>
                    {overviewData.students.map(student => {
                      let rowTotalPts = 0;
                      let rowTotalAbs = 0;

                      return (
                        <tr key={student.id}>
                          <td style={{ position: 'sticky', left: 0, backgroundColor: 'var(--bg-color)', zIndex: 10, fontWeight: '500', borderRight: '2px solid var(--border-color)' }}>
                            {student.name}
                          </td>
                          
                          {overviewData.academicData.map(subject => {
                            const pts = calculateStudentGrade(student.id, subject.assessments);
                            const abs = calculateStudentAbsences(student.id, subject.lessons);
                            
                            rowTotalPts += pts;
                            rowTotalAbs += abs;
                            
                            return (
                              <React.Fragment key={`${student.id}-${subject.subjectId}`}>
                                <td style={{ textAlign: 'center', fontWeight: 'bold' }}>{pts > 0 ? pts : '-'}</td>
                                <td style={{ textAlign: 'center', color: abs > 0 ? 'var(--danger-600)' : 'inherit', borderRight: '1px solid var(--border-color)' }}>
                                  {abs > 0 ? abs : '-'}
                                </td>
                              </React.Fragment>
                            );
                          })}

                          <td style={{ textAlign: 'center', fontWeight: 'bold', backgroundColor: 'var(--gray-50)', borderLeft: '2px solid var(--gray-300)' }}>
                            {rowTotalPts > 0 ? rowTotalPts.toFixed(1) : '-'}
                          </td>
                          <td style={{ textAlign: 'center', fontWeight: 'bold', color: rowTotalAbs > 0 ? 'var(--danger-600)' : 'inherit', backgroundColor: 'var(--gray-50)' }}>
                            {rowTotalAbs > 0 ? rowTotalAbs : '-'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <p style={{ textAlign: 'center', color: 'var(--text-secondary)', padding: '2rem' }}>
                Não há alunos matriculados nesta turma ou dados insuficientes.
              </p>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}