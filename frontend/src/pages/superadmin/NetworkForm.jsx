import { useState } from 'react';
import api from '../../services/api';
import { useToast } from '../../hooks/useToast';
import Card from '../../components/Card';
import Input from '../../components/Input';
import Button from '../../components/Button';
import { Building, User, Save, Building2, ShieldCheck } from 'lucide-react';

export default function NetworkForm() {
  const { success, error } = useToast();
  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState({
    networkName: '', city: '', state: '', 
    adminName: '', adminEmail: '', adminPassword: '',
    maxInstitutions: '1' // Valor padrão inicial
  });

  const handleChange = (e) => {
    setFormData(prev => ({ ...prev, [e.target.id]: e.target.value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    if (!formData.networkName.trim() || !formData.city.trim() || !formData.state.trim() || !formData.adminName.trim() || !formData.adminEmail.trim() || !formData.adminPassword.trim()) {
      error('Por favor, preencha todos os campos obrigatórios.');
      return;
    }

    setLoading(true);
    try {
      const payload = {
        ...formData,
        maxInstitutions: parseInt(formData.maxInstitutions, 10) || 1
      };

      await api.post('/api/super-admin/networks', payload);
      success('Rede de Ensino e Secretário criados com sucesso!');
      setFormData({
        networkName: '', city: '', state: '', 
        adminName: '', adminEmail: '', adminPassword: '',
        maxInstitutions: '1'
      });
    } catch (err) {
      error(err.response?.data?.message || 'Erro ao criar a rede.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ maxWidth: '800px', paddingBottom: '2rem' }}>
      
      <div className="page-header" style={{ marginBottom: '2rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
          <div style={{ backgroundColor: 'var(--primary-100)', padding: '1rem', borderRadius: 'var(--radius-lg)' }}>
            <Building2 size={28} color="var(--primary-600)" />
          </div>
          <div>
            <h1 className="page-header__title">Cadastrar Rede de Ensino (B2G)</h1>
            <p className="page-header__subtitle">Adicione Prefeituras ou Mantenedoras e crie o acesso raiz do Secretário</p>
          </div>
        </div>
      </div>

      <form onSubmit={handleSubmit}>
        
        {/* DADOS DA REDE */}
        <Card style={{ marginBottom: '1.5rem', overflow: 'hidden', padding: 0 }}>
          <div style={{ backgroundColor: 'var(--gray-50)', padding: '1.25rem 1.5rem', borderBottom: '1px solid var(--gray-200)', display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <Building size={20} color="var(--gray-700)" />
            <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 'bold', color: 'var(--gray-800)' }}>Informações Institucionais</h3>
          </div>
          
          <div style={{ padding: '1.5rem', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.5rem' }}>
            <div style={{ gridColumn: '1 / -1' }}>
              <Input id="networkName" label="Nome da Rede / Órgão" placeholder="Ex: Prefeitura Municipal de São Paulo, Congregação Batista..." value={formData.networkName} onChange={handleChange} required />
            </div>
            <Input id="city" label="Cidade Sede" placeholder="Ex: São Paulo" value={formData.city} onChange={handleChange} required />
            <Input id="state" label="Estado (UF)" placeholder="Ex: SP" value={formData.state} onChange={handleChange} maxLength={2} required />
            
            <div style={{ gridColumn: '1 / -1', height: '1px', backgroundColor: 'var(--gray-200)', margin: '0.5rem 0' }}></div>
            
            <div style={{ gridColumn: '1 / -1' }}>
              <Input id="maxInstitutions" type="number" min="1" label="Limite de Escolas Contratadas (Cota)" placeholder="Quantas escolas esta rede poderá gerenciar?" value={formData.maxInstitutions} onChange={handleChange} required />
              <p style={{ margin: '0.5rem 0 0 0', fontSize: '0.8rem', color: 'var(--gray-500)' }}>A prefeitura só poderá adicionar escolas ao sistema até este limite. Ajuste o valor de acordo com o contrato B2G.</p>
            </div>
          </div>
        </Card>

        {/* DADOS DO GESTOR */}
        <Card style={{ marginBottom: '2rem', overflow: 'hidden', padding: 0 }}>
          <div style={{ backgroundColor: 'var(--primary-50)', padding: '1.25rem 1.5rem', borderBottom: '1px solid var(--primary-100)', display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <ShieldCheck size={20} color="var(--primary-700)" />
            <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 'bold', color: 'var(--primary-800)' }}>Acesso do Gestor (Secretário)</h3>
          </div>
          
          <div style={{ padding: '1.5rem', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.5rem' }}>
            <div style={{ gridColumn: '1 / -1' }}>
              <Input id="adminName" label="Nome Completo do Gestor" placeholder="Ex: Maria Antonieta Silva" value={formData.adminName} onChange={handleChange} required />
            </div>
            <Input id="adminEmail" type="email" label="E-mail de Login" placeholder="secretario@cidade.gov.br" value={formData.adminEmail} onChange={handleChange} required />
            <Input id="adminPassword" type="password" label="Senha Provisória" placeholder="Crie uma senha inicial segura" value={formData.adminPassword} onChange={handleChange} required />
            
            <div style={{ gridColumn: '1 / -1', padding: '1rem', backgroundColor: '#fffbeb', borderLeft: '4px solid #f59e0b', borderRadius: '0 var(--radius-md) var(--radius-md) 0' }}>
              <p style={{ fontSize: '0.875rem', color: '#92400e', margin: 0, display: 'flex', gap: '0.5rem', alignItems: 'flex-start' }}>
                <strong style={{ whiteSpace: 'nowrap' }}>Segurança:</strong> 
                O Gestor será obrigado pelo sistema a trocar esta senha provisória imediatamente durante o primeiro acesso.
              </p>
            </div>
          </div>
        </Card>

        <div style={{ display: 'flex', justifyContent: 'flex-end', borderTop: '1px solid var(--border-color)', paddingTop: '1.5rem' }}>
          <Button type="submit" icon={Save} loading={loading} size="lg" style={{ padding: '1rem 2rem' }}>Salvar e Ativar Rede B2G</Button>
        </div>
      </form>
    </div>
  );
}