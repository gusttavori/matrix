import { useAuth } from '../../hooks/useAuth';
import Card from '../../components/Card';
import Badge from '../../components/Badge';
import Button from '../../components/Button';
import { CreditCard, Check, Shield, Zap, FileText } from 'lucide-react';
import { Link } from 'react-router-dom';

export default function SubscriptionPage() {
  const { subscription } = useAuth();

  if (!subscription) return null;

  const getStatusBadge = (status) => {
    const badges = {
      TRIAL: { variant: 'warning', label: 'Período de Teste Ativo' },
      ACTIVE: { variant: 'success', label: 'Assinatura Ativa' },
      PAST_DUE: { variant: 'danger', label: 'Pagamento Atrasado' },
      CANCELED: { variant: 'danger', label: 'Cancelada' },
      EXPIRED: { variant: 'neutral', label: 'Expirada' }
    };
    const b = badges[status] || { variant: 'neutral', label: status };
    return <Badge variant={b.variant}>{b.label}</Badge>;
  };

  return (
    <div style={{ paddingBottom: '2rem' }}>
      <div className="page-header" style={{ marginBottom: '2rem' }}>
        <div>
          <h1 className="page-header__title">Assinatura e Faturamento</h1>
          <p className="page-header__subtitle">Gerencie o plano atual e histórico financeiro do Educação Matrix</p>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '2rem' }}>
        
        {/* CARD DO PLANO ATUAL */}
        <div style={{ 
          background: 'linear-gradient(145deg, #ffffff 0%, #f8fafc 100%)', 
          border: '1px solid var(--border-color)', 
          borderRadius: 'var(--radius-xl)', 
          padding: '2rem', 
          boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.05), 0 2px 4px -1px rgba(0, 0, 0, 0.03)' 
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '2rem' }}>
            <div>
              <div style={{ fontSize: '0.875rem', fontWeight: '600', color: 'var(--primary-600)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '0.5rem' }}>
                Plano Atual
              </div>
              <div style={{ fontSize: '2rem', fontWeight: '800', color: 'var(--gray-900)', marginBottom: '0.5rem' }}>
                {subscription.plan?.name || 'Plano Básico'}
              </div>
              <div>{getStatusBadge(subscription.status)}</div>
            </div>
            <div style={{ backgroundColor: 'var(--primary-50)', padding: '1rem', borderRadius: '50%', border: '4px solid #fff', boxShadow: '0 2px 4px rgba(0,0,0,0.05)' }}>
              <Shield size={32} color="var(--primary-600)" />
            </div>
          </div>

          <div style={{ height: '1px', backgroundColor: 'var(--gray-200)', marginBottom: '2rem' }}></div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', marginBottom: '2.5rem' }}>
            <div style={{ fontWeight: 'bold', color: 'var(--gray-800)' }}>Recursos Liberados:</div>
            
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', color: 'var(--gray-700)' }}>
              <div style={{ backgroundColor: 'var(--success-50)', borderRadius: '50%', padding: '2px' }}>
                <Check size={16} color="var(--success-600)" />
              </div>
              Alunos e Professores Ilimitados
            </div>
            
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', color: 'var(--gray-700)' }}>
              <div style={{ backgroundColor: 'var(--success-50)', borderRadius: '50%', padding: '2px' }}>
                <Check size={16} color="var(--success-600)" />
              </div>
              Geração de Boletins em PDF Premium
            </div>
            
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', color: 'var(--gray-700)' }}>
              <div style={{ backgroundColor: 'var(--success-50)', borderRadius: '50%', padding: '2px' }}>
                <Check size={16} color="var(--success-600)" />
              </div>
              Auditoria Acadêmica e Exportação de Excel
            </div>
          </div>

          <Link to="/planos" style={{ textDecoration: 'none' }}>
            <Button block icon={Zap} style={{ padding: '1rem', fontSize: '1rem' }}>
              Fazer Upgrade de Plano
            </Button>
          </Link>
        </div>

        {/* COLUNA DA DIREITA: PAGAMENTO E HISTÓRICO */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          
          <Card title="Método de Pagamento" icon={CreditCard}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem', marginTop: '0.5rem' }}>
              <div style={{ padding: '1rem', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 'var(--radius-md)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                  <CreditCard size={24} color="var(--gray-400)" />
                  <div>
                    <div style={{ fontWeight: '600', color: 'var(--gray-700)' }}>Nenhum cartão cadastrado</div>
                    <div style={{ fontSize: '0.875rem', color: 'var(--gray-500)' }}>Faturamento via Boleto / Pix provisório</div>
                  </div>
                </div>
              </div>
              <p style={{ fontSize: '0.875rem', color: 'var(--gray-500)', margin: 0 }}>O gerenciamento autônomo de cartões de crédito será liberado após a atualização do seu período de teste.</p>
              <Button variant="secondary" disabled>Atualizar Forma de Pagamento</Button>
            </div>
          </Card>

          <Card title="Histórico de Faturas" icon={FileText}>
            <div style={{ textAlign: 'center', padding: '2rem 1rem', color: 'var(--gray-500)' }}>
              <div style={{ display: 'inline-flex', backgroundColor: 'var(--gray-100)', padding: '1rem', borderRadius: '50%', marginBottom: '1rem' }}>
                <FileText size={24} color="var(--gray-400)" />
              </div>
              <p style={{ margin: '0 0 0.5rem 0', fontWeight: '500', color: 'var(--gray-700)' }}>Nenhuma fatura emitida</p>
              <p style={{ fontSize: '0.875rem', margin: 0 }}>Suas próximas faturas pagas aparecerão aqui para download (PDF/NFe).</p>
            </div>
          </Card>

        </div>
      </div>
    </div>
  );
}