import { useState, useEffect } from 'react';
import api from '../../services/api';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import Button from '../../components/Button';
import Card from '../../components/Card';
import Input from '../../components/Input';
import Loading from '../../components/Loading';
import { AlertTriangle, Building, BookOpen, Calendar, Lock, Unlock, Save, Settings } from 'lucide-react';

export default function SettingsPage() {
  const { institution, user, fetchInstitutionData } = useAuth();
  const { success, error } = useToast();
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState('institution');
  const [periods, setPeriods] = useState([]);

  const isAdmin = user?.role === 'ADMIN';

  const [formData, setFormData] = useState({
    name: '', tradeName: '', phone: '', address: '', city: '', state: ''
  });

  const [academicData, setAcademicData] = useState({
    minAverage: '6.0', minAttendance: '75', pointsPerPeriod: '25', unitsCount: '4'
  });

  useEffect(() => {
    if (institution) {
      setFormData({
        name: institution.name || '',
        tradeName: institution.tradeName || '',
        phone: institution.phone || '',
        address: institution.address || '',
        city: institution.city || '',
        state: institution.state || ''
      });
    }
  }, [institution]);

  useEffect(() => {
    const fetchAcademicSettings = async () => {
      try {
        const res = await api.get('/api/institutions/academic-settings');
        if (res.data?.data) {
          setAcademicData({
            minAverage: res.data.data.minAverage || '6.0',
            minAttendance: res.data.data.minAttendance || '75',
            pointsPerPeriod: res.data.data.pointsPerPeriod || '25',
            unitsCount: res.data.data.unitsCount ? String(res.data.data.unitsCount) : '4'
          });
        }
      } catch (err) {
        console.log('Regras acadêmicas padrão em uso.');
      }
    };

    const fetchPeriods = async () => {
      try {
        const res = await api.get('/api/institutions/academic-periods');
        if (res.data?.data) {
          setPeriods(res.data.data);
        }
      } catch (err) {
        console.log('Nenhum período encontrado.');
      }
    };

    if (isAdmin) {
      fetchAcademicSettings();
      fetchPeriods();
    }
  }, [isAdmin]);

  const handleChange = (e) => setFormData(prev => ({ ...prev, [e.target.id]: e.target.value }));
  const handleAcademicChange = (e) => setAcademicData(prev => ({ ...prev, [e.target.id]: e.target.value }));

  const handleInstitutionSubmit = async (e) => {
    e.preventDefault();
    if (!isAdmin) return; 
    setLoading(true);
    try {
      await api.put('/api/institutions', formData);
      await fetchInstitutionData(); 
      success('Configurações atualizadas com sucesso.');
    } catch (err) {
      error(err.response?.data?.message || 'Erro ao atualizar configurações.');
    } finally {
      setLoading(false);
    }
  };

  const handleAcademicSubmit = async (e) => {
    e.preventDefault();
    if (!isAdmin) return; 
    setLoading(true);
    try {
      await api.put('/api/institutions/academic-settings', academicData);
      success('Regras acadêmicas atualizadas com sucesso.');
      const res = await api.get('/api/institutions/academic-periods');
      if (res.data?.data) setPeriods(res.data.data);
    } catch (err) {
      error(err.response?.data?.message || 'Erro ao salvar regras acadêmicas.');
    } finally {
      setLoading(false);
    }
  };

  const togglePeriod = async (periodId, currentStatus) => {
    if (!isAdmin) return;
    try {
      await api.patch(`/api/institutions/academic-periods/${periodId}/status`, {
        isClosed: !currentStatus
      });
      success(`Período ${!currentStatus ? 'fechado' : 'reaberto'} com sucesso.`);
      
      const res = await api.get('/api/institutions/academic-periods');
      if (res.data?.data) setPeriods(res.data.data);
    } catch (err) {
      error('Erro ao alterar status do período.');
    }
  };

  if (!institution) return <Loading text="Carregando configurações..." />;

  const TabButton = ({ id, icon: Icon, label }) => (
    <button 
      onClick={() => setActiveTab(id)}
      style={{ 
        display: 'flex', alignItems: 'center', gap: '0.5rem', 
        padding: '0.75rem 1.25rem', border: 'none', background: 'none', 
        borderBottom: activeTab === id ? '2px solid var(--primary-600)' : '2px solid transparent', 
        color: activeTab === id ? 'var(--primary-700)' : 'var(--text-secondary)', 
        fontWeight: activeTab === id ? '600' : '500', 
        cursor: 'pointer', transition: 'all 0.2s', fontSize: '0.95rem'
      }}
    >
      <Icon size={18} /> {label}
    </button>
  );

  return (
    <div style={{ paddingBottom: '2rem' }}>
      <div className="page-header" style={{ marginBottom: '2rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
          <div style={{ backgroundColor: 'var(--primary-100)', padding: '1rem', borderRadius: 'var(--radius-lg)' }}>
            <Settings size={28} color="var(--primary-600)" />
          </div>
          <div>
            <h1 className="page-header__title">Configurações Gerais</h1>
            <p className="page-header__subtitle">Gerencie os dados e regras operacionais da sua instituição</p>
          </div>
        </div>
      </div>

      <div style={{ maxWidth: '900px' }}>
        {!isAdmin && (
          <div style={{ padding: '1.25rem', backgroundColor: '#fffbeb', borderLeft: '4px solid #f59e0b', color: '#92400e', borderRadius: '0 var(--radius-md) var(--radius-md) 0', marginBottom: '2rem', display: 'flex', gap: '1rem', alignItems: 'flex-start', boxShadow: '0 1px 2px rgba(0,0,0,0.05)' }}>
            <AlertTriangle size={24} style={{ marginTop: '2px', flexShrink: 0 }} />
            <div>
              <h4 style={{ margin: '0 0 0.25rem 0', fontWeight: 'bold' }}>Acesso Restrito</h4>
              <p style={{ margin: 0, fontSize: '0.875rem' }}>Seu perfil de usuário permite apenas a visualização destas configurações. Para alterá-las, contate o administrador do sistema.</p>
            </div>
          </div>
        )}

        <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '2rem', borderBottom: '1px solid var(--border-color)', overflowX: 'auto' }}>
          <TabButton id="institution" icon={Building} label="Dados da Instituição" />
          {isAdmin && <TabButton id="academic" icon={BookOpen} label="Regras Acadêmicas" />}
          {isAdmin && <TabButton id="periods" icon={Calendar} label="Períodos Letivos" />}
        </div>

        {activeTab === 'institution' && (
          <Card title="Informações de Cadastro">
            <form onSubmit={handleInstitutionSubmit} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.5rem' }}>
              <div style={{ gridColumn: '1 / -1' }}><Input id="name" label="Razão Social" value={formData.name} onChange={handleChange} required disabled={!isAdmin} /></div>
              <div style={{ gridColumn: '1 / -1' }}><Input id="tradeName" label="Nome Fantasia" value={formData.tradeName} onChange={handleChange} required disabled={!isAdmin} /></div>
              
              <div style={{ gridColumn: '1 / -1', height: '1px', backgroundColor: 'var(--gray-200)', margin: '1rem 0' }}></div>
              
              <Input id="phone" label="Telefone de Contato" value={formData.phone} onChange={handleChange} placeholder="(00) 00000-0000" disabled={!isAdmin} />
              <div style={{ gridColumn: '1 / -1' }}><Input id="address" label="Endereço Completo" value={formData.address} onChange={handleChange} placeholder="Rua, Número, Bairro" disabled={!isAdmin} /></div>
              <Input id="city" label="Cidade" value={formData.city} onChange={handleChange} placeholder="Ex: Vitória da Conquista" disabled={!isAdmin} />
              <Input id="state" label="Estado (UF)" value={formData.state} onChange={handleChange} placeholder="Ex: BA" maxLength={2} disabled={!isAdmin} />
              
              {isAdmin && (
                <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end', marginTop: '1rem' }}>
                  <Button type="submit" loading={loading} icon={Save}>Salvar Alterações</Button>
                </div>
              )}
            </form>
          </Card>
        )}

        {activeTab === 'academic' && isAdmin && (
          <Card title="Parâmetros de Avaliação (Ano Letivo Atual)">
            <form onSubmit={handleAcademicSubmit} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.5rem' }}>
              <div>
                <Input id="minAverage" type="number" step="0.1" label="Média Mínima para Aprovação" value={academicData.minAverage} onChange={handleAcademicChange} required />
                <span style={{ fontSize: '0.75rem', color: 'var(--gray-500)', marginTop: '0.25rem', display: 'block' }}>Ex: 6.0 ou 7.0 pontos.</span>
              </div>
              <div>
                <Input id="minAttendance" type="number" label="Frequência Mínima Exigida (%)" value={academicData.minAttendance} onChange={handleAcademicChange} required />
                <span style={{ fontSize: '0.75rem', color: 'var(--gray-500)', marginTop: '0.25rem', display: 'block' }}>Percentual exigido para não reprovar por faltas (LDB exige 75%).</span>
              </div>
              
              <div style={{ gridColumn: '1 / -1', height: '1px', backgroundColor: 'var(--gray-200)', margin: '0.5rem 0' }}></div>
              
              <div>
                <Input id="unitsCount" type="number" min="1" max="6" label="Quantidade de Unidades no Ano" value={academicData.unitsCount} onChange={handleAcademicChange} required />
                <span style={{ fontSize: '0.75rem', color: 'var(--gray-500)', marginTop: '0.25rem', display: 'block' }}>Ex: 4 para Bimestres, 3 para Trimestres.</span>
              </div>
              <div>
                <Input id="pointsPerPeriod" type="number" label="Total de Pontos por Unidade" value={academicData.pointsPerPeriod} onChange={handleAcademicChange} required />
                <span style={{ fontSize: '0.75rem', color: 'var(--gray-500)', marginTop: '0.25rem', display: 'block' }}>Total de pontos que o aluno pode alcançar em uma unidade.</span>
              </div>
              
              <div style={{ gridColumn: '1 / -1', padding: '1rem', backgroundColor: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: 'var(--radius-md)', display: 'flex', gap: '0.75rem', marginTop: '1rem' }}>
                <AlertTriangle size={20} color="#2563eb" style={{ flexShrink: 0, marginTop: '2px' }} />
                <div>
                  <h4 style={{ margin: '0 0 0.25rem 0', fontSize: '0.875rem', color: '#1e40af', fontWeight: 'bold' }}>Atenção à Mudança de Regras</h4>
                  <p style={{ margin: 0, fontSize: '0.875rem', color: '#1e3a8a' }}>Alterar a média ou a distribuição de pontos no meio do ano letivo recalculará automaticamente a situação de todos os alunos já avaliados.</p>
                </div>
              </div>

              <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end', marginTop: '0.5rem' }}>
                <Button type="submit" loading={loading} icon={Save}>Atualizar Matriz de Regras</Button>
              </div>
            </form>
          </Card>
        )}

        {activeTab === 'periods' && isAdmin && (
          <Card title="Controle de Lançamentos (Períodos Letivos)">
            <p style={{ fontSize: '0.875rem', color: 'var(--gray-500)', marginBottom: '1.5rem' }}>
              Feche um período letivo para impedir que professores alterem notas e faltas retroativas após o conselho de classe.
            </p>
            
            {periods.length === 0 ? (
              <div style={{ padding: '3rem 1rem', textAlign: 'center', backgroundColor: 'var(--gray-50)', borderRadius: 'var(--radius-md)', border: '1px dashed var(--gray-300)' }}>
                <Calendar size={32} color="var(--gray-400)" style={{ marginBottom: '1rem' }} />
                <h4 style={{ margin: '0 0 0.5rem 0', color: 'var(--gray-700)' }}>Nenhum período gerado</h4>
                <p style={{ margin: 0, fontSize: '0.875rem', color: 'var(--gray-500)' }}>Por favor, atualize as "Regras Acadêmicas" primeiro para gerar os bimestres/trimestres.</p>
              </div>
            ) : (
              <div style={{ display: 'grid', gap: '1rem' }}>
                {periods.map((period, index) => (
                  <div key={period.id} style={{ 
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center', 
                    padding: '1.25rem', border: '1px solid', borderColor: period.isClosed ? 'var(--gray-200)' : 'var(--primary-200)', 
                    borderRadius: 'var(--radius-lg)', backgroundColor: period.isClosed ? '#f8fafc' : '#ffffff',
                    boxShadow: period.isClosed ? 'none' : '0 2px 4px rgba(59, 130, 246, 0.05)'
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                      <div style={{ 
                        width: '40px', height: '40px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center',
                        backgroundColor: period.isClosed ? 'var(--gray-100)' : 'var(--primary-100)',
                        color: period.isClosed ? 'var(--gray-500)' : 'var(--primary-700)',
                        fontWeight: 'bold'
                      }}>
                        {index + 1}º
                      </div>
                      <div>
                        <h4 style={{ margin: '0 0 0.25rem 0', fontWeight: 'bold', color: period.isClosed ? 'var(--gray-600)' : 'var(--gray-900)' }}>{period.name}</h4>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.8rem', color: 'var(--gray-500)' }}>
                          <span style={{ 
                            display: 'inline-block', width: '8px', height: '8px', borderRadius: '50%', 
                            backgroundColor: period.isClosed ? 'var(--danger-500)' : 'var(--success-500)' 
                          }}></span>
                          {period.isClosed ? 'Lançamentos Bloqueados' : 'Lançamentos Liberados'}
                        </div>
                      </div>
                    </div>
                    <Button 
                      variant={period.isClosed ? "secondary" : "danger"} 
                      icon={period.isClosed ? Unlock : Lock}
                      onClick={() => togglePeriod(period.id, period.isClosed)}
                    >
                      {period.isClosed ? "Reabrir Edição" : "Encerrar Período"}
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </Card>
        )}
      </div>
    </div>
  );
}