import { useState, useEffect } from 'react';
import api from '../../services/api';
import Card from '../../components/Card';
import Loading from '../../components/Loading';
import Badge from '../../components/Badge';
import { Building2, DollarSign, Users, GraduationCap, TrendingUp, Activity } from 'lucide-react';

export default function SuperAdminDashboard() {
  const [metrics, setMetrics] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadMetrics() {
      try {
        const res = await api.get('/api/super-admin/metrics');
        setMetrics(res.data.data);
      } catch (err) {
        console.error('Erro ao carregar métricas da plataforma', err);
      } finally {
        setLoading(false);
      }
    }
    loadMetrics();
  }, []);

  if (loading || !metrics) return <Loading text="Conectando ao Centro de Comando..." />;

  const formatCurrency = (value) => {
    return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);
  };

  return (
    <div style={{ paddingBottom: '2rem' }}>
      <div className="page-header" style={{ marginBottom: '2rem' }}>
        <div>
          <h1 className="page-header__title">Visão Global da Plataforma</h1>
          <p className="page-header__subtitle">Métricas de crescimento, MRR e saúde do SaaS Educação Matrix</p>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '1.5rem', marginBottom: '2rem' }}>
        
        {/* CARD MRR - DESTAQUE PREMIUM (Dark) */}
        <div style={{ 
          background: 'linear-gradient(135deg, var(--gray-900) 0%, #0f172a 100%)', 
          color: 'white', 
          padding: '1.5rem', 
          borderRadius: 'var(--radius-xl)', 
          boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.1), 0 4px 6px -2px rgba(0, 0, 0, 0.05)',
          display: 'flex', flexDirection: 'column', justifyContent: 'space-between'
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1rem' }}>
            <div style={{ backgroundColor: 'rgba(255,255,255,0.1)', padding: '0.75rem', borderRadius: 'var(--radius-md)' }}>
              <DollarSign size={24} color="#10b981" />
            </div>
            <Badge variant="success" style={{ backgroundColor: 'rgba(16, 185, 129, 0.2)', color: '#34d399', border: 'none' }}>+12% este mês</Badge>
          </div>
          <div>
            <p style={{ fontSize: '0.875rem', color: '#94a3b8', marginBottom: '0.25rem' }}>Receita Mensal Recorrente (MRR)</p>
            {/* CORREÇÃO APLICADA AQUI: color: '#ffffff' */}
            <h3 style={{ fontSize: '2.5rem', fontWeight: '800', letterSpacing: '-0.025em', margin: 0, color: '#ffffff' }}>
              {formatCurrency(metrics.mrr || 0)}
            </h3>
          </div>
        </div>

        {/* Card de Escolas */}
        <Card style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginBottom: '1rem' }}>
            <div style={{ backgroundColor: 'var(--primary-50)', padding: '0.75rem', borderRadius: 'var(--radius-md)' }}>
              <Building2 size={24} style={{ color: 'var(--primary-600)' }} />
            </div>
          </div>
          <div>
            <p style={{ fontSize: '0.875rem', color: 'var(--text-secondary)', marginBottom: '0.25rem' }}>Escolas Parceiras Ativas</p>
            <h3 style={{ fontSize: '2rem', fontWeight: 'bold', color: 'var(--gray-900)', margin: 0 }}>{metrics.totalInstitutions || 0}</h3>
          </div>
        </Card>

        {/* Card de Alunos */}
        <Card style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginBottom: '1rem' }}>
            <div style={{ backgroundColor: 'var(--success-50)', padding: '0.75rem', borderRadius: 'var(--radius-md)' }}>
              <Users size={24} style={{ color: 'var(--success-600)' }} />
            </div>
          </div>
          <div>
            <p style={{ fontSize: '0.875rem', color: 'var(--text-secondary)', marginBottom: '0.25rem' }}>Total de Alunos (Global)</p>
            <h3 style={{ fontSize: '2rem', fontWeight: 'bold', color: 'var(--gray-900)', margin: 0 }}>{metrics.totalStudents || 0}</h3>
          </div>
        </Card>

        {/* Card de Professores */}
        <Card style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginBottom: '1rem' }}>
            <div style={{ backgroundColor: 'var(--warning-50)', padding: '0.75rem', borderRadius: 'var(--radius-md)' }}>
              <GraduationCap size={24} style={{ color: 'var(--warning-600)' }} />
            </div>
          </div>
          <div>
            <p style={{ fontSize: '0.875rem', color: 'var(--text-secondary)', marginBottom: '0.25rem' }}>Professores na Plataforma</p>
            <h3 style={{ fontSize: '2rem', fontWeight: 'bold', color: 'var(--gray-900)', margin: 0 }}>{metrics.totalTeachers || 0}</h3>
          </div>
        </Card>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(400px, 1fr))', gap: '1.5rem' }}>
        <Card title="Status do Sistema" icon={Activity}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', marginTop: '1rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: '1rem', borderBottom: '1px solid var(--gray-200)' }}>
              <span style={{ color: 'var(--gray-600)', fontWeight: '500' }}>Banco de Dados</span>
              <Badge variant="success">Operacional</Badge>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: '1rem', borderBottom: '1px solid var(--gray-200)' }}>
              <span style={{ color: 'var(--gray-600)', fontWeight: '500' }}>API de Pagamentos (Financeiro)</span>
              <Badge variant="success">Online</Badge>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ color: 'var(--gray-600)', fontWeight: '500' }}>Último Backup</span>
              <span style={{ fontSize: '0.875rem', color: 'var(--gray-500)' }}>Hoje, 03:00 AM</span>
            </div>
          </div>
        </Card>

        <Card title="Próximos Passos (Roadmap)" icon={TrendingUp}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', marginTop: '1rem' }}>
             <div style={{ display: 'flex', gap: '1rem', alignItems: 'flex-start' }}>
               <div style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: 'var(--primary-500)', marginTop: '6px' }}></div>
               <div>
                 <h4 style={{ margin: '0 0 0.25rem 0', fontWeight: '600' }}>Módulo Financeiro Concluído</h4>
                 <p style={{ margin: 0, fontSize: '0.875rem', color: 'var(--gray-500)' }}>Geração de mensalidades em massa e baixa de pagamentos liberados.</p>
               </div>
             </div>
             <div style={{ display: 'flex', gap: '1rem', alignItems: 'flex-start' }}>
               <div style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: 'var(--gray-300)', marginTop: '6px' }}></div>
               <div>
                 <h4 style={{ margin: '0 0 0.25rem 0', fontWeight: '600', color: 'var(--gray-600)' }}>Portal do Professor (Mobile)</h4>
                 <p style={{ margin: 0, fontSize: '0.875rem', color: 'var(--gray-400)' }}>Otimização da interface da caderneta para smartphones.</p>
               </div>
             </div>
          </div>
        </Card>
      </div>
    </div>
  );
}