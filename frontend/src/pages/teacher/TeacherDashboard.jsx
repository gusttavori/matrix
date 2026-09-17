import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import api from '../../services/api';
import { BookOpen, Users, Inbox, ChevronRight } from 'lucide-react';
import Loading from '../../components/Loading';

export default function TeacherDashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [classes, setClasses] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    async function fetchClasses() {
      try {
        const res = await api.get('/api/teacher-panel/classes');
        const fetchedData = res.data.data || [];
        setClasses(Array.isArray(fetchedData) ? fetchedData : []);
      } catch (error) {
        console.error('Erro ao buscar turmas:', error);
        setClasses([]);
      } finally {
        setIsLoading(false);
      }
    }
    fetchClasses();
  }, []);

  if (isLoading) return <Loading text="Carregando suas turmas..." />;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem', paddingBottom: '2rem' }}>
      
      {/* CABEÇALHO CLEAN */}
      <div className="page-header" style={{ marginBottom: '0.5rem' }}>
        <div>
          <h1 className="page-header__title">Minhas Turmas</h1>
          <p className="page-header__subtitle">
            Olá, Professor(a) <strong>{user?.name?.split(' ')[0]}</strong>. Selecione uma turma para iniciar.
          </p>
        </div>
      </div>

      {classes.length === 0 ? (
        <div style={{ backgroundColor: '#fff', border: '1px solid var(--gray-200)', borderRadius: 'var(--radius-lg)', padding: '3rem 1.5rem', textAlign: 'center' }}>
          <div style={{ display: 'inline-flex', backgroundColor: 'var(--gray-100)', padding: '1.25rem', borderRadius: '50%', marginBottom: '1rem' }}>
            <Inbox size={32} color="var(--gray-400)" />
          </div>
          <h3 style={{ marginBottom: '0.5rem', fontSize: '1.1rem', color: 'var(--gray-800)' }}>Nenhuma turma vinculada</h3>
          <p style={{ color: 'var(--gray-500)', fontSize: '0.875rem', lineHeight: '1.5' }}>
            Você ainda não foi alocado em nenhuma disciplina. Procure a secretaria para realizar a vinculação no sistema.
          </p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {classes.map((item) => (
            <div 
              key={item.id} 
              onClick={() => navigate(`/professor/caderneta/${item.classId}/${item.subjectId}`)}
              style={{ 
                backgroundColor: '#fff',
                border: '1px solid var(--gray-200)', 
                borderRadius: 'var(--radius-lg)', 
                padding: '1.25rem',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '1rem',
                boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
                transition: 'all 0.2s'
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.borderColor = 'var(--primary-300)';
                e.currentTarget.style.boxShadow = '0 4px 6px rgba(0,0,0,0.05)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.borderColor = 'var(--gray-200)';
                e.currentTarget.style.boxShadow = '0 1px 3px rgba(0,0,0,0.05)';
              }}
            >
              <div style={{ backgroundColor: 'var(--primary-50)', padding: '0.75rem', borderRadius: 'var(--radius-md)', flexShrink: 0 }}>
                <BookOpen size={24} color="var(--primary-600)" />
              </div>
              
              <div style={{ flex: 1, minWidth: 0 }}>
                <h3 style={{ fontSize: '1rem', fontWeight: 'bold', margin: '0 0 0.25rem 0', color: 'var(--gray-900)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {item.subject?.name}
                </h3>
                <span style={{ fontSize: '0.875rem', color: 'var(--gray-500)', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                  <Users size={14} /> {item.class?.name}
                </span>
              </div>
              
              <div style={{ color: 'var(--gray-400)', flexShrink: 0 }}>
                <ChevronRight size={20} />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}