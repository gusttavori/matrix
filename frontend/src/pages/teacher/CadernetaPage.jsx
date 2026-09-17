import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import api from '../../services/api';
import { useToast } from '../../hooks/useToast';
import Button from '../../components/Button';
import Loading from '../../components/Loading';
import { Calendar, ClipboardList, CheckSquare, ArrowLeft, BookOpen, BarChart2, Lock } from 'lucide-react';

import AttendanceTab from './components/AttendanceTab';
import LessonTab from './components/LessonTab';
import GradeTab from './components/GradeTab';
import ClosingTab from './components/ClosingTab';
import ReportsTab from './components/ReportsTab';

export default function CadernetaPage() {
  const { classId, subjectId } = useParams();
  const navigate = useNavigate();
  const { error } = useToast();
  
  const [activeTab, setActiveTab] = useState('attendance'); 
  const [loading, setLoading] = useState(true);
  const [students, setStudents] = useState([]);
  const [metadata, setMetadata] = useState(null);
  
  const [periods, setPeriods] = useState([]);
  const [selectedPeriodId, setSelectedPeriodId] = useState('');

  useEffect(() => {
    let isMounted = true;
    
    const loadBaseData = async () => {
      try {
        const res = await api.get(`/api/teacher-panel/class/${classId}/students`);
        
        const classRes = await api.get('/api/teacher-panel/classes');
        const relation = classRes.data.data.find(
          c => c.classId === parseInt(classId) && c.subjectId === parseInt(subjectId)
        );

        if (relation) {
          if (isMounted) {
            setStudents(res.data.data);
            setMetadata({ cls: relation.class, sub: relation.subject });
            await loadPeriods(relation.class.schoolYear, isMounted);
          }
        } else {
          throw new Error('Vínculo de turma não encontrado.');
        }
      } catch (err) {
        console.error('Erro detalhado ao carregar caderneta:', err);
        if (isMounted) {
          error('Erro ao carregar dados da turma');
          navigate('/professor');
        }
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    loadBaseData();
    return () => { isMounted = false; };
  }, [classId, subjectId]);

  const loadPeriods = async (year, isMounted) => {
    try {
      const res = await api.get(`/api/teacher-panel/periods?schoolYear=${year}`);
      const per = res.data.data;
      if (isMounted) {
        setPeriods(per);
        if (per.length > 0) {
          const openPeriod = per.find(p => !p.isClosed);
          setSelectedPeriodId(openPeriod ? String(openPeriod.id) : String(per[0].id));
        }
      }
    } catch (err) {
      console.error('Erro ao carregar unidades:', err);
      if (isMounted) error('Erro ao carregar unidades');
    }
  };

  if (loading) return <Loading text="Abrindo Diário de Classe..." />;

  const currentPeriod = periods.find(p => String(p.id) === selectedPeriodId);

  return (
    <div style={{ minWidth: 0, width: '100%', maxWidth: '100%', paddingBottom: '3rem' }}>
      
      <style>{`
        .app-layout__main, .app-layout__content { min-width: 0 !important; max-width: 100vw !important; }
        .card { min-width: 0 !important; max-width: 100% !important; overflow-x: hidden !important; }
        .card .table-scroll { overflow-x: auto !important; }
        .mobile-tabs::-webkit-scrollbar { display: none; }
        .mobile-tabs { -ms-overflow-style: none; scrollbar-width: none; }
      `}</style>

      {/* CABEÇALHO DIVIDIDO (Esquerda: Turma | Direita: Período) */}
      <div style={{ backgroundColor: '#fff', margin: '-1.5rem -1.5rem 1rem -1.5rem', padding: '1.25rem 1.5rem', borderBottom: '1px solid var(--gray-200)', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '1rem' }}>
        
        {/* Lado Esquerdo: Voltar e Nome da Turma */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', minWidth: '250px' }}>
          <div onClick={() => navigate('/professor')} style={{ padding: '0.5rem', backgroundColor: 'var(--gray-100)', borderRadius: 'var(--radius-md)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <ArrowLeft size={20} color="var(--gray-700)" />
          </div>
          <div>
            <h1 style={{ fontSize: '1.25rem', fontWeight: 'bold', margin: '0 0 0.25rem 0', color: 'var(--gray-900)' }}>
              {metadata?.cls?.name}
            </h1>
            <p style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.875rem', color: 'var(--gray-500)' }}>
              <BookOpen size={14} /> {metadata?.sub?.name}
            </p>
          </div>
        </div>
        
        {/* Lado Direito: Seletor de Período Compacto */}
        <div style={{ minWidth: '200px', maxWidth: '300px', flex: '1' }}>
          <select 
            style={{ width: '100%', padding: '0.65rem 1rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--gray-300)', backgroundColor: 'var(--gray-50)', fontSize: '0.875rem', fontWeight: '600', color: 'var(--gray-800)', cursor: 'pointer' }}
            value={selectedPeriodId}
            onChange={(e) => setSelectedPeriodId(e.target.value)}
          >
            {periods.length === 0 && <option value="">Nenhum período cadastrado</option>}
            {periods.map(p => (
              <option key={p.id} value={p.id}>
                {p.name.replace(/bimestre/gi, 'unidade')} {p.isClosed ? '🔒 (FECHADO)' : ''}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* NAVEGAÇÃO DE ABAS */}
      <div className="mobile-tabs" style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.5rem', overflowX: 'auto', WebkitOverflowScrolling: 'touch', paddingBottom: '0.5rem' }}>
        <button onClick={() => setActiveTab('attendance')} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.5rem 1rem', borderRadius: 'var(--radius-full)', border: 'none', backgroundColor: activeTab === 'attendance' ? 'var(--primary-600)' : 'var(--gray-100)', color: activeTab === 'attendance' ? '#fff' : 'var(--gray-700)', fontWeight: '500', fontSize: '0.875rem', cursor: 'pointer', whiteSpace: 'nowrap', transition: 'all 0.2s' }}>
          <CheckSquare size={16} /> Frequência
        </button>
        
        <button onClick={() => setActiveTab('grades')} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.5rem 1rem', borderRadius: 'var(--radius-full)', border: 'none', backgroundColor: activeTab === 'grades' ? 'var(--primary-600)' : 'var(--gray-100)', color: activeTab === 'grades' ? '#fff' : 'var(--gray-700)', fontWeight: '500', fontSize: '0.875rem', cursor: 'pointer', whiteSpace: 'nowrap', transition: 'all 0.2s' }}>
          <ClipboardList size={16} /> Notas
        </button>
        
        <button onClick={() => setActiveTab('lessons')} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.5rem 1rem', borderRadius: 'var(--radius-full)', border: 'none', backgroundColor: activeTab === 'lessons' ? 'var(--primary-600)' : 'var(--gray-100)', color: activeTab === 'lessons' ? '#fff' : 'var(--gray-700)', fontWeight: '500', fontSize: '0.875rem', cursor: 'pointer', whiteSpace: 'nowrap', transition: 'all 0.2s' }}>
          <Calendar size={16} /> Aulas
        </button>

        <button onClick={() => setActiveTab('reports')} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.5rem 1rem', borderRadius: 'var(--radius-full)', border: 'none', backgroundColor: activeTab === 'reports' ? 'var(--primary-600)' : 'var(--gray-100)', color: activeTab === 'reports' ? '#fff' : 'var(--gray-700)', fontWeight: '500', fontSize: '0.875rem', cursor: 'pointer', whiteSpace: 'nowrap', transition: 'all 0.2s' }}>
          <BarChart2 size={16} /> Relatório
        </button>

        <button onClick={() => setActiveTab('closing')} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.5rem 1rem', borderRadius: 'var(--radius-full)', border: 'none', backgroundColor: activeTab === 'closing' ? 'var(--danger-600)' : 'var(--danger-50)', color: activeTab === 'closing' ? '#fff' : 'var(--danger-600)', fontWeight: '500', fontSize: '0.875rem', cursor: 'pointer', whiteSpace: 'nowrap', transition: 'all 0.2s' }}>
          <Lock size={16} /> Fechar Diário
        </button>
      </div>

      {currentPeriod?.isClosed && (
        <div style={{ backgroundColor: '#fef2f2', border: '1px solid #f87171', color: '#b91c1c', padding: '0.75rem', borderRadius: 'var(--radius-md)', fontSize: '0.875rem', marginBottom: '1.5rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <Lock size={16} /> <strong>Período Fechado:</strong> As edições estão bloqueadas para lançamento.
        </div>
      )}

      {/* RENDERIZAÇÃO DAS ABAS */}
      <div>
        {activeTab === 'attendance' && <AttendanceTab classId={classId} subjectId={subjectId} students={students} periodId={selectedPeriodId} />}
        {activeTab === 'lessons' && <LessonTab classId={classId} subjectId={subjectId} periodId={selectedPeriodId} />}
        {activeTab === 'grades' && <GradeTab classId={classId} subjectId={subjectId} students={students} periodId={selectedPeriodId} />}
        {activeTab === 'reports' && <ReportsTab classId={classId} subjectId={subjectId} students={students} periodId={selectedPeriodId} />}
        {activeTab === 'closing' && <ClosingTab classId={classId} subjectId={subjectId} students={students} periodId={selectedPeriodId} />}
      </div>
    </div>
  );
}