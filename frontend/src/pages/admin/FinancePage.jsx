import { useState, useEffect } from 'react';
import api from '../../services/api';
import { useToast } from '../../hooks/useToast';
import Button from '../../components/Button';
import Card from '../../components/Card';
import Table from '../../components/Table';
import Modal from '../../components/Modal';
import Input from '../../components/Input';
import Select from '../../components/Select';
import Loading from '../../components/Loading';
import Badge from '../../components/Badge';
import { DollarSign, TrendingUp, AlertCircle, Plus, Users, CheckCircle, XCircle } from 'lucide-react';

export default function FinancePage() {
  const [summary, setSummary] = useState({ received: 0, pending: 0, overdue: 0, totalExpected: 0 });
  const [invoices, setInvoices] = useState([]);
  const [students, setStudents] = useState([]);
  const [classes, setClasses] = useState([]);
  const [loading, setLoading] = useState(true);
  
  // Modais
  const [singleModalOpen, setSingleModalOpen] = useState(false);
  const [bulkModalOpen, setBulkModalOpen] = useState(false);
  const [payModalOpen, setPayModalOpen] = useState(false);
  
  const [currentInvoice, setCurrentInvoice] = useState(null);
  const { success, error } = useToast();

  const [formData, setFormData] = useState({
    studentId: '', classId: '', title: 'Mensalidade - ', description: '', 
    amount: '', discount: '0', dueDate: '', 
    amountPaid: '', paidDate: new Date().toISOString().split('T')[0], paymentMethod: 'PIX'
  });

  useEffect(() => {
    loadFinanceData();
    loadSupportData();
  }, []);

  const loadFinanceData = async () => {
    setLoading(true);
    try {
      const [summaryRes, invoicesRes] = await Promise.all([
        api.get('/api/finance/summary'),
        api.get('/api/finance')
      ]);
      setSummary(summaryRes.data.data);
      setInvoices(invoicesRes.data.data);
    } catch (err) {
      error('Erro ao carregar dados financeiros.');
    } finally {
      setLoading(false);
    }
  };

  const loadSupportData = async () => {
    try {
      const [studentsRes, classesRes] = await Promise.all([
        api.get('/api/students'),
        api.get('/api/classes')
      ]);
      setStudents(studentsRes.data.data.filter(s => s.status === 'ACTIVE'));
      setClasses(classesRes.data.data.filter(c => c.active));
    } catch (err) {
      console.error('Erro ao carregar alunos/turmas');
    }
  };

  const handleCreateSingle = async (e) => {
    e.preventDefault();
    try {
      await api.post('/api/finance', {
        studentId: formData.studentId,
        title: formData.title,
        description: formData.description,
        amount: formData.amount,
        discount: formData.discount,
        dueDate: formData.dueDate
      });
      success('Cobrança gerada com sucesso.');
      setSingleModalOpen(false);
      loadFinanceData();
    } catch (err) {
      error(err.response?.data?.message || 'Erro ao gerar cobrança.');
    }
  };

  const handleCreateBulk = async (e) => {
    e.preventDefault();
    try {
      const payload = {
        title: formData.title,
        amount: formData.amount,
        dueDate: formData.dueDate
      };
      if (formData.classId) payload.classId = formData.classId;

      const res = await api.post('/api/finance/bulk', payload);
      success(res.data.message);
      setBulkModalOpen(false);
      loadFinanceData();
    } catch (err) {
      error(err.response?.data?.message || 'Erro ao gerar mensalidades.');
    }
  };

  const handleRegisterPayment = async (e) => {
    e.preventDefault();
    try {
      await api.patch(`/api/finance/${currentInvoice.id}/pay`, {
        amountPaid: formData.amountPaid,
        paidDate: formData.paidDate,
        paymentMethod: formData.paymentMethod
      });
      success('Pagamento baixado com sucesso!');
      setPayModalOpen(false);
      loadFinanceData();
    } catch (err) {
      error(err.response?.data?.message || 'Erro ao registrar pagamento.');
    }
  };

  const handleCancelInvoice = async (id) => {
    if(!window.confirm('Tem certeza que deseja cancelar esta cobrança?')) return;
    try {
      await api.patch(`/api/finance/${id}/cancel`);
      success('Cobrança cancelada.');
      loadFinanceData();
    } catch (err) {
      error(err.response?.data?.message || 'Erro ao cancelar.');
    }
  };

  const formatCurrency = (value) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);
  
  const getStatusBadge = (status, dueDate) => {
    if (status === 'PAID') return <Badge variant="success">Pago</Badge>;
    if (status === 'CANCELED') return <Badge variant="neutral">Cancelado</Badge>;
    if (new Date(dueDate) < new Date()) return <Badge variant="danger">Atrasado</Badge>;
    return <Badge variant="warning">Pendente</Badge>;
  };

  const columns = [
    { 
      header: 'Fatura', 
      render: (row) => (
        <div>
          <div style={{ fontWeight: 'bold', color: 'var(--gray-900)' }}>{row.title}</div>
          <div style={{ fontSize: '0.75rem', color: 'var(--gray-500)' }}>Venc: {new Date(row.dueDate).toLocaleDateString('pt-BR')}</div>
        </div>
      ), width: '25%' 
    },
    { 
      header: 'Aluno', 
      render: (row) => (
        <div>
          <div style={{ fontWeight: '500' }}>{row.student.name}</div>
          <div style={{ fontSize: '0.75rem', color: 'var(--gray-500)' }}>Turma: {row.student.class?.name || 'N/A'}</div>
        </div>
      ), width: '30%' 
    },
    { 
      header: 'Valor', 
      render: (row) => {
        const liquid = parseFloat(row.amount) - parseFloat(row.discount || 0);
        return <div style={{ fontWeight: '600' }}>{formatCurrency(liquid)}</div>;
      }, width: '15%' 
    },
    { header: 'Status', render: (row) => getStatusBadge(row.status, row.dueDate), width: '15%' },
    { 
      header: 'Ações', 
      render: (row) => (
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          {row.status === 'PENDING' && (
            <>
              <Button variant="success" size="sm" icon={CheckCircle} title="Dar Baixa" onClick={() => {
                setCurrentInvoice(row);
                const liquid = parseFloat(row.amount) - parseFloat(row.discount || 0);
                setFormData({ ...formData, amountPaid: liquid, paidDate: new Date().toISOString().split('T')[0] });
                setPayModalOpen(true);
              }} />
              <Button variant="danger" size="sm" icon={XCircle} title="Cancelar" onClick={() => handleCancelInvoice(row.id)} />
            </>
          )}
        </div>
      ), width: '15%' 
    }
  ];

  if (loading && invoices.length === 0) return <Loading text="Carregando financeiro..." />;

  return (
    <div style={{ paddingBottom: '2rem' }}>
      <div className="page-header" style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem' }}>
        <div>
          <h1 className="page-header__title">Gestão Financeira</h1>
          <p className="page-header__subtitle">Controle de mensalidades, recebimentos e inadimplência</p>
        </div>
        <div style={{ display: 'flex', gap: '1rem' }}>
          <Button variant="secondary" icon={Plus} onClick={() => setSingleModalOpen(true)}>Fatura Avulsa</Button>
          <Button icon={Users} onClick={() => setBulkModalOpen(true)}>Gerar Mensalidades</Button>
        </div>
      </div>

      {/* DASHBOARD FINANCEIRO */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: '1.5rem', marginBottom: '2rem' }}>
        <Card>
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
            <div style={{ backgroundColor: 'var(--success-100)', padding: '1rem', borderRadius: 'var(--radius-lg)' }}><TrendingUp size={28} color="var(--success-600)" /></div>
            <div>
              <div className="text-secondary" style={{ fontSize: '0.875rem', fontWeight: '500' }}>Recebido (Mês)</div>
              <div style={{ fontSize: '1.5rem', fontWeight: 'bold', color: 'var(--gray-900)' }}>{formatCurrency(summary.received)}</div>
            </div>
          </div>
        </Card>
        
        <Card>
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
            <div style={{ backgroundColor: 'var(--warning-100)', padding: '1rem', borderRadius: 'var(--radius-lg)' }}><DollarSign size={28} color="var(--warning-600)" /></div>
            <div>
              <div className="text-secondary" style={{ fontSize: '0.875rem', fontWeight: '500' }}>A Receber (No Prazo)</div>
              <div style={{ fontSize: '1.5rem', fontWeight: 'bold', color: 'var(--gray-900)' }}>{formatCurrency(summary.pending)}</div>
            </div>
          </div>
        </Card>

        <Card>
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
            <div style={{ backgroundColor: 'var(--danger-100)', padding: '1rem', borderRadius: 'var(--radius-lg)' }}><AlertCircle size={28} color="var(--danger-600)" /></div>
            <div>
              <div className="text-secondary" style={{ fontSize: '0.875rem', fontWeight: '500' }}>Atrasado (Inadimplência)</div>
              <div style={{ fontSize: '1.5rem', fontWeight: 'bold', color: 'var(--danger-600)' }}>{formatCurrency(summary.overdue)}</div>
            </div>
          </div>
        </Card>
      </div>

      <Card title="Lançamentos">
        <Table columns={columns} data={invoices} />
      </Card>

      {/* MODAL: MENSALIDADES EM MASSA */}
      <Modal isOpen={bulkModalOpen} onClose={() => setBulkModalOpen(false)} title="Gerar Mensalidades em Massa">
        <form onSubmit={handleCreateBulk} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div style={{ padding: '1rem', backgroundColor: 'var(--primary-50)', borderRadius: 'var(--radius-md)', fontSize: '0.875rem', color: 'var(--primary-800)', marginBottom: '1rem' }}>
            Gere a mensalidade para todos os alunos de uma turma específica ou de toda a escola simultaneamente.
          </div>
          <Select label="Turma Alvo (Deixe em branco para todas)" value={formData.classId} onChange={e => setFormData({...formData, classId: e.target.value})} options={[{value: '', label: 'Todas as Turmas'}, ...classes.map(c => ({value: c.id, label: c.name}))]} />
          <Input label="Título da Fatura" value={formData.title} onChange={e => setFormData({...formData, title: e.target.value})} placeholder="Ex: Mensalidade - Abril/2026" required />
          <Input label="Valor Bruto (R$)" type="number" step="0.01" value={formData.amount} onChange={e => setFormData({...formData, amount: e.target.value})} required />
          <Input label="Data de Vencimento" type="date" value={formData.dueDate} onChange={e => setFormData({...formData, dueDate: e.target.value})} required />
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '1rem', marginTop: '1rem' }}>
            <Button variant="secondary" onClick={() => setBulkModalOpen(false)}>Cancelar</Button>
            <Button type="submit" icon={Users}>Gerar para Todos</Button>
          </div>
        </form>
      </Modal>

      {/* MODAL: FATURA AVULSA */}
      <Modal isOpen={singleModalOpen} onClose={() => setSingleModalOpen(false)} title="Nova Fatura Avulsa">
        <form onSubmit={handleCreateSingle} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
          <div style={{ gridColumn: '1 / -1' }}>
            <Select label="Aluno" value={formData.studentId} onChange={e => setFormData({...formData, studentId: e.target.value})} options={[{value: '', label: 'Selecione...'}, ...students.map(s => ({value: s.id, label: s.name}))]} required />
          </div>
          <div style={{ gridColumn: '1 / -1' }}>
            <Input label="Título" value={formData.title} onChange={e => setFormData({...formData, title: e.target.value})} placeholder="Ex: Taxa de Material, Segunda Via..." required />
          </div>
          <Input label="Valor Bruto (R$)" type="number" step="0.01" value={formData.amount} onChange={e => setFormData({...formData, amount: e.target.value})} required />
          <Input label="Desconto (R$)" type="number" step="0.01" value={formData.discount} onChange={e => setFormData({...formData, discount: e.target.value})} />
          <div style={{ gridColumn: '1 / -1' }}>
            <Input label="Data de Vencimento" type="date" value={formData.dueDate} onChange={e => setFormData({...formData, dueDate: e.target.value})} required />
          </div>
          <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end', gap: '1rem', marginTop: '1rem' }}>
            <Button variant="secondary" onClick={() => setSingleModalOpen(false)}>Cancelar</Button>
            <Button type="submit">Emitir Fatura</Button>
          </div>
        </form>
      </Modal>

      {/* MODAL: REGISTRAR PAGAMENTO */}
      <Modal isOpen={payModalOpen} onClose={() => setPayModalOpen(false)} title="Registrar Pagamento">
        {currentInvoice && (
          <form onSubmit={handleRegisterPayment} style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
            <div style={{ padding: '1rem', backgroundColor: 'var(--gray-50)', borderRadius: 'var(--radius-md)', border: '1px solid var(--gray-200)' }}>
              <div style={{ fontWeight: 'bold' }}>{currentInvoice.student.name}</div>
              <div style={{ fontSize: '0.875rem', color: 'var(--gray-600)' }}>{currentInvoice.title}</div>
            </div>
            <Input label="Valor Pago (R$)" type="number" step="0.01" value={formData.amountPaid} onChange={e => setFormData({...formData, amountPaid: e.target.value})} required />
            <Input label="Data do Pagamento" type="date" value={formData.paidDate} onChange={e => setFormData({...formData, paidDate: e.target.value})} required />
            <Select label="Forma de Pagamento" value={formData.paymentMethod} onChange={e => setFormData({...formData, paymentMethod: e.target.value})} options={[{value: 'PIX', label: 'PIX'}, {value: 'CASH', label: 'Dinheiro Espécie'}, {value: 'CREDIT_CARD', label: 'Cartão de Crédito'}, {value: 'DEBIT_CARD', label: 'Cartão de Débito'}, {value: 'BOLETO', label: 'Boleto'}]} required />
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '1rem', marginTop: '1rem' }}>
              <Button variant="secondary" onClick={() => setPayModalOpen(false)}>Cancelar</Button>
              <Button type="submit" variant="success" icon={CheckCircle}>Confirmar Recebimento</Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}