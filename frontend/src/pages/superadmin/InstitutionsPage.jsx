import { useState, useEffect } from 'react';
import api from '../../services/api';
import { useToast } from '../../hooks/useToast';
import Card from '../../components/Card';
import Button from '../../components/Button';
import Table from '../../components/Table';
import Modal from '../../components/Modal';
import Input from '../../components/Input';
import Select from '../../components/Select';
import Badge from '../../components/Badge';
import Loading from '../../components/Loading';
import EmptyState from '../../components/EmptyState';
import { Building2, Plus, Edit2, Lock, Unlock, Download } from 'lucide-react';

export default function InstitutionsPage() {
  const [institutions, setInstitutions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [currentInst, setCurrentInst] = useState(null);
  
  const { success, error } = useToast();

  const [formData, setFormData] = useState({
    name: '', email: '', document: '', city: '', state: '', type: 'PRIVATE'
  });

  useEffect(() => {
    loadInstitutions();
  }, []);

  const loadInstitutions = async () => {
    setLoading(true);
    try {
      // CORREÇÃO: Utilizando a rota do super-admin que ignora o tenantMiddleware
      const res = await api.get('/api/super-admin/institutions'); 
      setInstitutions(res.data.data);
    } catch (err) {
      error('Erro ao carregar escolas.');
    } finally {
      setLoading(false);
    }
  };

  const handleOpenModal = (inst = null) => {
    if (inst) {
      setCurrentInst(inst);
      setFormData({
        name: inst.name, email: inst.email, document: inst.document || '',
        city: inst.city || '', state: inst.state || '', type: inst.type || 'PRIVATE'
      });
    } else {
      setCurrentInst(null);
      setFormData({ name: '', email: '', document: '', city: '', state: '', type: 'PRIVATE' });
    }
    setModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      if (currentInst) {
        await api.put(`/api/super-admin/institutions/${currentInst.id}`, formData);
        success('Escola atualizada com sucesso.');
      } else {
        await api.post('/api/super-admin/institutions', formData);
        success('Nova escola cadastrada na plataforma!');
      }
      setModalOpen(false);
      loadInstitutions();
    } catch (err) {
      error(err.response?.data?.message || 'Erro ao salvar instituição.');
    }
  };

  const toggleStatus = async (id, currentStatus) => {
    try {
      await api.patch(`/api/super-admin/institutions/${id}/status`, { active: !currentStatus });
      success(`Escola ${!currentStatus ? 'desbloqueada' : 'bloqueada'} com sucesso.`);
      loadInstitutions();
    } catch (err) {
      error('Erro ao alterar status.');
    }
  };

  const columns = [
    { 
      header: 'Instituição', 
      render: (row) => (
        <div>
          <div style={{ fontWeight: 'bold', color: 'var(--gray-900)' }}>{row.name}</div>
          <div style={{ fontSize: '0.75rem', color: 'var(--gray-500)' }}>CNPJ/Doc: {row.document || 'Não informado'}</div>
        </div>
      ), width: '35%' 
    },
    { header: 'Cidade/UF', render: (row) => `${row.city || '-'} / ${row.state || '-'}`, width: '20%' },
    { 
      header: 'Tipo', 
      render: (row) => (
        <Badge variant={row.type === 'PUBLIC' ? 'primary' : 'warning'}>
          {row.type === 'PUBLIC' ? 'Pública (Rede)' : 'Privada'}
        </Badge>
      ), width: '15%' 
    },
    { 
      header: 'Status SaaS', 
      render: (row) => (
        <Badge variant={row.active ? 'success' : 'danger'}>
          {row.active ? 'Ativa' : 'Bloqueada'}
        </Badge>
      ), width: '15%' 
    },
    { 
      header: 'Ações', 
      render: (row) => (
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <Button variant="secondary" size="sm" icon={Edit2} onClick={() => handleOpenModal(row)} title="Editar Dados" />
          <Button 
            variant={row.active ? "danger" : "success"} 
            size="sm" 
            icon={row.active ? Lock : Unlock} 
            onClick={() => toggleStatus(row.id, row.active)} 
            title={row.active ? "Bloquear Acesso" : "Liberar Acesso"} 
          />
        </div>
      ), width: '15%' 
    }
  ];

  if (loading && institutions.length === 0) return <Loading text="Carregando base de clientes..." />;

  return (
    <div style={{ minWidth: 0, width: '100%' }}>
      <div className="page-header" style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
        <div>
          <h1 className="page-header__title">Escolas Clientes</h1>
          <p className="page-header__subtitle">Gerenciamento da carteira de clientes do Educação Matrix</p>
        </div>
        <div style={{ display: 'flex', gap: '1rem' }}>
          <Button variant="secondary" icon={Download} disabled={institutions.length === 0}>Exportar</Button>
          <Button icon={Plus} onClick={() => handleOpenModal()}>Cadastrar Nova Escola</Button>
        </div>
      </div>

      <Card>
        {institutions.length > 0 ? (
          <Table columns={columns} data={institutions} />
        ) : (
          <EmptyState 
            title="Nenhum cliente encontrado" 
            description="Cadastre a primeira instituição de ensino para começar a faturar."
            actionLabel="Cadastrar Escola"
            onAction={() => handleOpenModal()}
          />
        )}
      </Card>

      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title={currentInst ? 'Editar Instituição' : 'Nova Instituição'}>
        <form onSubmit={handleSubmit} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
          <div style={{ gridColumn: '1 / -1' }}>
            <Input label="Razão Social / Nome da Escola" value={formData.name} onChange={e => setFormData({...formData, name: e.target.value})} required />
          </div>
          <div style={{ gridColumn: '1 / -1' }}>
            <Input label="E-mail de Contato (Gestor)" type="email" value={formData.email} onChange={e => setFormData({...formData, email: e.target.value})} required />
          </div>
          <Select label="Tipo de Instituição" value={formData.type} onChange={e => setFormData({...formData, type: e.target.value})} options={[{value: 'PRIVATE', label: 'Escola Privada'}, {value: 'PUBLIC', label: 'Escola Pública (Prefeitura)'}]} required />
          <Input label="CNPJ / Documento" value={formData.document} onChange={e => setFormData({...formData, document: e.target.value})} />
          <Input label="Cidade" value={formData.city} onChange={e => setFormData({...formData, city: e.target.value})} required />
          <Input label="Estado (UF)" value={formData.state} onChange={e => setFormData({...formData, state: e.target.value})} maxLength={2} required />
          
          <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end', gap: '1rem', marginTop: '1rem' }}>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>Cancelar</Button>
            <Button type="submit">{currentInst ? 'Salvar Alterações' : 'Criar Ambiente da Escola'}</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}