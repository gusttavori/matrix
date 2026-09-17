import { useState, useEffect } from 'react';
import { useAuth } from '../../hooks/useAuth';
import api from '../../services/api';
import Card from '../../components/Card';
import Loading from '../../components/Loading';
import Badge from '../../components/Badge';
import { Users, GraduationCap, School, Percent, AlertCircle, Clock } from 'lucide-react';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  Title,
  Tooltip,
  Legend,
  ArcElement // Necessário para o gráfico de Rosca
} from 'chart.js';
import { Bar, Doughnut } from 'react-chartjs-2';

ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  ArcElement,
  Title,
  Tooltip,
  Legend
);

export default function AdminDashboard() {
  const { institution } = useAuth();
  const [data, setData] = useState({
    stats: { students: 0, teachers: 0, classes: 0, subjects: 0 },
    shiftDistribution: { Manhã: 0, Tarde: 0, Noite: 0, Integral: 0 },
    attendanceRate: 100,
    recentOccurrences: []
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadDashboard() {
      try {
        // Agora fazemos uma ÚNICA chamada otimizada para o backend
        const res = await api.get('/api/institutions/dashboard-summary');
        setData(res.data.data);
      } catch (error) {
        console.error('Erro ao carregar o dashboard', error);
      } finally {
        setLoading(false);
      }
    }
    loadDashboard();
  }, []);

  const barChartData = {
    labels: ['Alunos', 'Professores', 'Turmas', 'Disciplinas'],
    datasets: [
      {
        label: 'Total Cadastrado',
        data: [data.stats.students, data.stats.teachers, data.stats.classes, data.stats.subjects],
        backgroundColor: [
          'rgba(59, 130, 246, 0.7)',
          'rgba(16, 185, 129, 0.7)',
          'rgba(245, 158, 11, 0.7)',
          'rgba(139, 92, 246, 0.7)'
        ],
        borderRadius: 6,
      },
    ],
  };

  const doughnutData = {
    labels: ['Manhã', 'Tarde', 'Noite', 'Integral'],
    datasets: [
      {
        data: [
          data.shiftDistribution['Manhã'] || 0,
          data.shiftDistribution['Tarde'] || 0,
          data.shiftDistribution['Noite'] || 0,
          data.shiftDistribution['Integral'] || 0
        ],
        backgroundColor: [
          '#3b82f6', // Manhã (Azul)
          '#f59e0b', // Tarde (Laranja)
          '#1e293b', // Noite (Dark)
          '#10b981'  // Integral (Verde)
        ],
        borderWidth: 0,
      },
    ],
  };

  const getOccurrenceBadge = (type) => {
    switch (type) {
      case 'DISCIPLINARY': return <Badge variant="danger">Indisciplina</Badge>;
      case 'HEALTH': return <Badge variant="warning">Saúde</Badge>;
      case 'PEDAGOGICAL': return <Badge variant="primary">Pedagógico</Badge>;
      default: return <Badge variant="neutral">Outro</Badge>;
    }
  };

  if (loading) return <Loading text="Montando seu centro de comando..." />;

  return (
    <div style={{ paddingBottom: '2rem' }}>
      <div className="page-header" style={{ marginBottom: '2rem' }}>
        <div>
          <h1 className="page-header__title">Dashboard Executivo</h1>
          <p className="page-header__subtitle">Visão geral do(a) {institution?.tradeName || institution?.name}</p>
        </div>
      </div>

      {/* 4 CARDS PRINCIPAIS */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1.5rem', marginBottom: '2rem' }}>
        <Card>
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
            <div style={{ backgroundColor: 'var(--primary-100)', padding: '1rem', borderRadius: 'var(--radius-lg)' }}>
              <Users size={28} color="var(--primary-600)" />
            </div>
            <div>
              <div className="text-secondary" style={{ fontSize: '0.875rem', fontWeight: '500' }}>Alunos Ativos</div>
              <div style={{ fontSize: '1.75rem', fontWeight: 'bold', color: 'var(--gray-900)' }}>{data.stats.students}</div>
            </div>
          </div>
        </Card>
        
        <Card>
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
            <div style={{ backgroundColor: 'var(--success-100)', padding: '1rem', borderRadius: 'var(--radius-lg)' }}>
              <Percent size={28} color="var(--success-600)" />
            </div>
            <div>
              <div className="text-secondary" style={{ fontSize: '0.875rem', fontWeight: '500' }}>Frequência Média</div>
              <div style={{ fontSize: '1.75rem', fontWeight: 'bold', color: 'var(--gray-900)' }}>{data.attendanceRate}%</div>
            </div>
          </div>
        </Card>

        <Card>
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
            <div style={{ backgroundColor: 'var(--warning-100)', padding: '1rem', borderRadius: 'var(--radius-lg)' }}>
              <School size={28} color="var(--warning-600)" />
            </div>
            <div>
              <div className="text-secondary" style={{ fontSize: '0.875rem', fontWeight: '500' }}>Turmas Abertas</div>
              <div style={{ fontSize: '1.75rem', fontWeight: 'bold', color: 'var(--gray-900)' }}>{data.stats.classes}</div>
            </div>
          </div>
        </Card>

        <Card>
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
            {/* Fundo e ícone com cores Hexadecimais fixas (Roxo) para garantir a renderização */}
            <div style={{ backgroundColor: '#f3e8ff', padding: '1rem', borderRadius: 'var(--radius-lg)' }}>
              <GraduationCap size={28} color="#9333ea" />
            </div>
            <div>
              <div className="text-secondary" style={{ fontSize: '0.875rem', fontWeight: '500' }}>Professores</div>
              <div style={{ fontSize: '1.75rem', fontWeight: 'bold', color: 'var(--gray-900)' }}>{data.stats.teachers}</div>
            </div>
          </div>
        </Card>
      </div>

      {/* ÁREA DOS GRÁFICOS */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(400px, 1fr))', gap: '1.5rem', marginBottom: '2rem' }}>
        <Card title="Estatísticas Gerais">
          <div style={{ height: '300px', display: 'flex', justifyContent: 'center', padding: '1rem' }}>
            <Bar 
              data={barChartData} 
              options={{ responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } } }} 
            />
          </div>
        </Card>

        <Card title="Distribuição por Turnos">
          <div style={{ height: '300px', display: 'flex', justifyContent: 'center', padding: '1rem' }}>
            <Doughnut 
              data={doughnutData} 
              options={{ responsive: true, maintainAspectRatio: false, cutout: '70%', plugins: { legend: { position: 'right' } } }} 
            />
          </div>
        </Card>
      </div>

      {/* FEED DE OCORRÊNCIAS */}
      <Card title="Ocorrências Recentes" icon={AlertCircle}>
        {data.recentOccurrences.length > 0 ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', marginTop: '1rem' }}>
            {data.recentOccurrences.map(occ => (
              <div key={occ.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '1rem', backgroundColor: 'var(--gray-50)', borderRadius: 'var(--radius-md)', border: '1px solid var(--gray-200)' }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '0.25rem' }}>
                    <h4 style={{ margin: 0, fontSize: '1rem', fontWeight: '600', color: 'var(--gray-900)' }}>{occ.student.name}</h4>
                    {getOccurrenceBadge(occ.type)}
                  </div>
                  <div style={{ fontSize: '0.875rem', color: 'var(--gray-500)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <span style={{ fontWeight: '500', color: 'var(--gray-700)' }}>{occ.student.class?.name || 'Sem Turma'}</span> • 
                    {occ.title}
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--gray-400)', fontSize: '0.875rem' }}>
                  <Clock size={16} />
                  {new Date(occ.date).toLocaleDateString('pt-BR')}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div style={{ textAlign: 'center', padding: '3rem 1rem', color: 'var(--gray-500)' }}>
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '1rem' }}>
              <div style={{ backgroundColor: 'var(--success-50)', padding: '1rem', borderRadius: '50%' }}>
                <AlertCircle size={32} color="var(--success-500)" />
              </div>
            </div>
            <p>Nenhuma ocorrência registrada recentemente.</p>
            <p style={{ fontSize: '0.875rem' }}>O ambiente escolar está tranquilo!</p>
          </div>
        )}
      </Card>
    </div>
  );
}