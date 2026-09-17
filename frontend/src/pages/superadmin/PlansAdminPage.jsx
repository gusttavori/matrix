import { useState, useEffect } from 'react';
import api from '../../services/api';
import { useToast } from '../../hooks/useToast';
import Card from '../../components/Card';
import Button from '../../components/Button';
import Modal from '../../components/Modal';
import Input from '../../components/Input';
import Loading from '../../components/Loading';
import EmptyState from '../../components/EmptyState';
import { CreditCard, Plus, CheckCircle2, Edit2 } from 'lucide-react';

export default function PlansAdminPage() {
  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [currentPlan, setCurrentPlan] = useState(null);
  
  const { success, error } = useToast();

  const [formData, setFormData] = useState({
    name: '', description: '', price: '', studentLimit: '', teacherLimit: '', classLimit: '', active: true
  });

  useEffect(() => {
    loadPlans();
  }, []);

  const loadPlans = async () => {
    setLoading(true);
    try {
      const res = await api.get('/api/plans');
      setPlans(res.data.data || res.data); // Ajuste dependendo de como sua API retorna
    } catch (err) {
      error('Erro ao carregar pacotes de assinatura.');
    } finally {
      setLoading(false);
    }
  };

  const handleOpenModal = (plan = null) => {
    if (plan) {
      setCurrentPlan(plan);
      setFormData({
        name: plan.name, description: plan.description || '', price: plan.price,
        studentLimit: plan.studentLimit, teacherLimit: plan.teacherLimit, 
        classLimit: plan.classLimit, active: plan.active
      });
    } else {
      setCurrentPlan(null);
      setFormData({ name: '', description: '', price: '', studentLimit: '500', teacherLimit: '50', classLimit: '20', active: true });
    }
    setModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      const payload = {
        ...formData,
        price: parseFloat(formData.price),
        studentLimit: parseInt(formData.studentLimit, 10),
        teacherLimit: parseInt(formData.teacherLimit, 10),
        classLimit: parseInt(formData.classLimit, 10),
      };

      if (currentPlan) {
        await api.put(`/api/plans/${currentPlan.id}`, payload);
        success('Plano atualizado com sucesso.');
      } else {
        await api.post('/api/plans', payload);
        success('Novo plano criado com sucesso!');
      }
      setModalOpen(false);
      loadPlans();
    } catch (err) {
      error(err.response?.data?.message || 'Erro ao salvar plano.');
    }
  };

  const formatCurrency = (value) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);

  if (loading && plans.length === 0) return <Loading text="Carregando vitrine de planos..." />;

  return (
    <div style={{ minWidth: 0, width: '100%', paddingBottom: '2rem' }}>
      <div className="page-header" style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem' }}>
        <div>
          <h1 className="page-header__title">Planos e Precificação</h1>
          <p className="page-header__subtitle">Gerencie os pacotes comerciais disponíveis para assinatura</p>
        </div>
        <Button icon={Plus} onClick={() => handleOpenModal()}>Criar Novo Plano</Button>
      </div>

      {plans.length === 0 ? (
        <Card>
          <EmptyState 
            title="Nenhum plano configurado" 
            description="Crie o seu primeiro pacote de assinatura para começar a vender o Educação Matrix."
            actionLabel="Criar Plano Básico"
            onAction={() => handleOpenModal()}
          />
        </Card>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1.5rem' }}>
          {plans.map((plan) => (
            <Card key={plan.id} style={{ display: 'flex', flexDirection: 'column', height: '100%', border: plan.active ? '1px solid var(--border-color)' : '1px dashed var(--gray-300)', opacity: plan.active ? 1 : 0.7 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1.5rem' }}>
                <div>
                  <h3 style={{ fontSize: '1.25rem', fontWeight: 'bold', color: 'var(--gray-900)', margin: '0 0 0.25rem 0' }}>{plan.name}</h3>
                  <div style={{ fontSize: '1.5rem', fontWeight: '800', color: 'var(--primary-600)' }}>
                    {formatCurrency(plan.price)} <span style={{ fontSize: '0.875rem', fontWeight: '500', color: 'var(--gray-500)' }}>/mês</span>
                  </div>
                </div>
                <div style={{ backgroundColor: 'var(--primary-50)', padding: '0.75rem', borderRadius: '50%' }}>
                  <CreditCard size={24} color="var(--primary-600)" />
                </div>
              </div>
              
              <div style={{ fontSize: '0.875rem', color: 'var(--gray-600)', marginBottom: '1.5rem', minHeight: '40px' }}>
                {plan.description || 'Nenhuma descrição informada.'}
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', marginBottom: '2rem', flex: 1 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.875rem' }}>
                  <CheckCircle2 size={16} color="var(--success-500)" /> Até <strong>{plan.studentLimit}</strong> Alunos
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.875rem' }}>
                  <CheckCircle2 size={16} color="var(--success-500)" /> Até <strong>{plan.teacherLimit}</strong> Professores
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.875rem' }}>
                  <CheckCircle2 size={16} color="var(--success-500)" /> Até <strong>{plan.classLimit}</strong> Turmas
                </div>
              </div>

              <Button variant="secondary" block icon={Edit2} onClick={() => handleOpenModal(plan)}>
                Editar Pacote
              </Button>
            </Card>
          ))}
        </div>
      )}

      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title={currentPlan ? 'Editar Plano Comercial' : 'Novo Plano Comercial'}>
        <form onSubmit={handleSubmit} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
          <div style={{ gridColumn: '1 / -1' }}>
            <Input label="Nome do Plano" value={formData.name} onChange={e => setFormData({...formData, name: e.target.value})} placeholder="Ex: Básico, Premium, Enterprise..." required />
          </div>
          <div style={{ gridColumn: '1 / -1' }}>
            <Input label="Valor Mensal (R$)" type="number" step="0.01" value={formData.price} onChange={e => setFormData({...formData, price: e.target.value})} required />
          </div>
          <Input label="Limite de Alunos" type="number" value={formData.studentLimit} onChange={e => setFormData({...formData, studentLimit: e.target.value})} required />
          <Input label="Limite de Professores" type="number" value={formData.teacherLimit} onChange={e => setFormData({...formData, teacherLimit: e.target.value})} required />
          <Input label="Limite de Turmas" type="number" value={formData.classLimit} onChange={e => setFormData({...formData, classLimit: e.target.value})} required />
          <div style={{ gridColumn: '1 / -1' }}>
            <label style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
              <span style={{ fontSize: '0.875rem', fontWeight: '500', color: 'var(--gray-700)' }}>Descrição Curta (Opcional)</span>
              <textarea 
                className="input" 
                value={formData.description} 
                onChange={e => setFormData({...formData, description: e.target.value})} 
                rows={3} 
                placeholder="Ideal para pequenas escolas..."
                style={{ width: '100%', padding: '0.75rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-color)', resize: 'vertical' }}
              />
            </label>
          </div>
          {currentPlan && (
            <div style={{ gridColumn: '1 / -1', marginTop: '0.5rem' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontWeight: '500', color: 'var(--gray-700)' }}>
                <input type="checkbox" checked={formData.active} onChange={e => setFormData({...formData, active: e.target.checked})} style={{ width: '1rem', height: '1rem' }} />
                Plano Ativo para Novas Assinaturas
              </label>
            </div>
          )}
          <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end', gap: '1rem', marginTop: '1rem' }}>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>Cancelar</Button>
            <Button type="submit">{currentPlan ? 'Salvar Configurações' : 'Disponibilizar Plano'}</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}