import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import api from '../../services/api';
import Card from '../../components/Card';
import Loading from '../../components/Loading';
import EmptyState from '../../components/EmptyState';
import { Book, GraduationCap, AlertCircle, FileText } from 'lucide-react';

export default function StudentDashboard() {
  const { user } = useAuth();
  const { error } = useToast();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/api/student-panel/dashboard');
      setData(res.data?.data || null);
    } catch {
      error('Não foi possível carregar os dados do seu painel.');
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [error]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  if (loading) return <Loading text="Carregando painel do aluno..." />;

  if (!data) {
    return (
      <Card>
        <EmptyState
          title="Painel indisponível no momento"
          description="Não foi possível obter seus dados escolares. Verifique sua conexão e tente novamente."
          actionLabel="Tentar Novamente"
          onAction={loadDashboard}
        />
      </Card>
    );
  }

  const { student, absencesTotal = 0 } = data;
  const firstName = String(user?.name || student?.name || 'Aluno').trim().split(/\s+/)[0];
  const classLabel = student?.class
    ? `${student.class.name} (${student.class.grade})`
    : 'Sem turma vinculada';

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-header__title">Olá, {firstName}!</h1>
          <p className="page-header__subtitle">Bem-vindo ao seu painel escolar</p>
        </div>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
          gap: '1.5rem',
          marginBottom: '2rem'
        }}
      >
        <Card>
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
            <div
              style={{
                backgroundColor: 'var(--primary-100)',
                padding: '1rem',
                borderRadius: '50%'
              }}
            >
              <GraduationCap size={24} color="var(--primary-600)" />
            </div>
            <div>
              <div className="text-secondary" style={{ fontSize: '0.875rem' }}>
                Turma Atual
              </div>
              <div style={{ fontSize: '1.25rem', fontWeight: 'bold' }}>{classLabel}</div>
            </div>
          </div>
        </Card>

        <Card>
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
            <div
              style={{
                backgroundColor: 'var(--danger-100)',
                padding: '1rem',
                borderRadius: '50%'
              }}
            >
              <AlertCircle size={24} color="var(--danger-600)" />
            </div>
            <div>
              <div className="text-secondary" style={{ fontSize: '0.875rem' }}>
                Total de Faltas (Ano)
              </div>
              <div
                style={{
                  fontSize: '1.5rem',
                  fontWeight: 'bold',
                  color: absencesTotal > 15 ? 'var(--danger-600)' : 'inherit'
                }}
              >
                {absencesTotal}
              </div>
            </div>
          </div>
        </Card>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '1.5rem' }}>
        <Card title="Acesso Rápido">
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))',
              gap: '1rem'
            }}
          >
            <Link to="/aluno/boletim" style={{ textDecoration: 'none' }}>
              <div
                style={{
                  border: '1px solid var(--border-color)',
                  borderRadius: 'var(--radius-md)',
                  padding: '1.5rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '1rem',
                  transition: 'all 0.2s',
                  cursor: 'pointer'
                }}
                className="hover-lift"
              >
                <div
                  style={{
                    backgroundColor: 'var(--info-100)',
                    padding: '1rem',
                    borderRadius: '50%'
                  }}
                >
                  <FileText size={24} color="var(--info-600)" />
                </div>
                <div>
                  <h3
                    style={{
                      fontSize: '1.1rem',
                      marginBottom: '0.25rem',
                      color: 'var(--text-primary)'
                    }}
                  >
                    Boletim Escolar
                  </h3>
                  <p className="text-secondary" style={{ fontSize: '0.875rem' }}>
                    Veja suas notas e médias do ano letivo.
                  </p>
                </div>
              </div>
            </Link>

            <Link to="/aluno/historico" style={{ textDecoration: 'none' }}>
              <div
                style={{
                  border: '1px solid var(--border-color)',
                  borderRadius: 'var(--radius-md)',
                  padding: '1.5rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '1rem',
                  transition: 'all 0.2s',
                  cursor: 'pointer'
                }}
                className="hover-lift"
              >
                <div
                  style={{
                    backgroundColor: 'var(--warning-100)',
                    padding: '1rem',
                    borderRadius: '50%'
                  }}
                >
                  <Book size={24} color="var(--warning-600)" />
                </div>
                <div>
                  <h3
                    style={{
                      fontSize: '1.1rem',
                      marginBottom: '0.25rem',
                      color: 'var(--text-primary)'
                    }}
                  >
                    Histórico Escolar
                  </h3>
                  <p className="text-secondary" style={{ fontSize: '0.875rem' }}>
                    Sua progressão ao longo dos anos.
                  </p>
                </div>
              </div>
            </Link>
          </div>
        </Card>
      </div>
    </div>
  );
}