import { useState, useEffect } from 'react';
import api from '../../services/api';
import { useToast } from '../../hooks/useToast';
import Button from '../../components/Button';
import Card from '../../components/Card';
import Table from '../../components/Table';
import Modal from '../../components/Modal';
import Input from '../../components/Input';
import Select from '../../components/Select';
import ConfirmDialog from '../../components/ConfirmDialog';
import EmptyState from '../../components/EmptyState';
import Loading from '../../components/Loading';
import Badge from '../../components/Badge';
import { Plus, Edit2, Trash2, Users, Download } from 'lucide-react';

export default function ClassesPage() {
  const [classes, setClasses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [currentClass, setCurrentClass] = useState(null);
  
  const { success, error } = useToast();

  const [formData, setFormData] = useState({
    name: '',
    grade: '',
    shift: 'Manhã',
    schoolYear: new Date().getFullYear(),
    active: true
  });

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await api.get('/api/classes');
      setClasses(res.data.data);
    } catch (err) {
      error('Erro ao carregar dados das turmas.');
    } finally {
      setLoading(false);
    }
  };

  const handleOpenModal = (cls = null) => {
    if (cls) {
      setCurrentClass(cls);
      setFormData({
        name: cls.name,
        grade: cls.grade,
        shift: cls.shift,
        schoolYear: cls.schoolYear,
        active: cls.active
      });
    } else {
      setCurrentClass(null);
      setFormData({
        name: '',
        grade: '',
        shift: 'Manhã',
        schoolYear: new Date().getFullYear(),
        active: true
      });
    }
    setModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      const payload = {
        ...formData,
        schoolYear: parseInt(formData.schoolYear, 10)
      };

      if (currentClass) {
        await api.put(`/api/classes/${currentClass.id}`, payload);
        success('Turma atualizada com sucesso.');
      } else {
        await api.post('/api/classes', payload);
        success('Turma criada com sucesso.');
      }
      setModalOpen(false);
      loadData();
    } catch (err) {
      error(err.response?.data?.message || 'Erro ao salvar turma.');
    }
  };

  const handleDelete = async () => {
    try {
      await api.delete(`/api/classes/${currentClass.id}`);
      success('Turma excluída com sucesso.');
      setDeleteConfirmOpen(false);
      loadData();
    } catch (err) {
      error(err.response?.data?.message || 'Erro ao excluir turma.');
    }
  };

  const handleExportCSV = () => {
    if (classes.length === 0) return error('Não há dados para exportar.');
    
    const headers = ['Nome da Turma', 'Série/Ano', 'Turno', 'Ano Letivo', 'Alunos Matriculados', 'Status'];
    const csvContent = [
      headers.join(';'),
      ...classes.map(c => [
        c.name,
        c.grade,
        c.shift,
        c.schoolYear,
        c._count?.students || 0,
        c.active ? 'Ativa' : 'Inativa'
      ].join(';'))
    ].join('\n');

    const blob = new Blob(["\uFEFF" + csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `turmas_matrix_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    success('Relatório de turmas exportado com sucesso.');
  };

  const shiftOptions = [
    { value: 'Manhã', label: 'Manhã' },
    { value: 'Tarde', label: 'Tarde' },
    { value: 'Noite', label: 'Noite' },
    { value: 'Integral', label: 'Integral' }
  ];

  const columns = [
    { 
      header: 'Turma', 
      render: (row) => (
        <div>
          <div style={{ fontWeight: '600', color: 'var(--gray-900)' }}>{row.name}</div>
          <div style={{ fontSize: '0.75rem', color: 'var(--gray-500)' }}>Turno: {row.shift}</div>
        </div>
      ), 
      width: '30%' 
    },
    { 
      header: 'Série & Ano', 
      render: (row) => (
        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
          <span style={{ fontWeight: '500', color: 'var(--gray-700)' }}>{row.grade}</span>
          <Badge variant="primary">{row.schoolYear}</Badge>
        </div>
      ), 
      width: '25%' 
    },
    { 
      header: 'Matrículas', 
      render: (row) => {
        const studentsCount = row._count?.students || 0;
        return (
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: studentsCount > 0 ? 'var(--primary-600)' : 'var(--gray-400)' }}>
            <Users size={18} /> 
            <span style={{ fontWeight: 'bold' }}>{studentsCount}</span>
          </div>
        );
      }, 
      width: '15%' 
    },
    { header: 'Status', render: (row) => (
      <Badge variant={row.active ? 'success' : 'neutral'}>
        {row.active ? 'Ativa' : 'Inativa'}
      </Badge>
    ), width: '15%' },
    { header: 'Ações', render: (row) => (
      <div style={{ display: 'flex', gap: '0.5rem' }}>
        <Button variant="secondary" size="sm" icon={Edit2} onClick={() => handleOpenModal(row)} title="Editar Turma" />
        <Button variant="danger" size="sm" icon={Trash2} onClick={() => { setCurrentClass(row); setDeleteConfirmOpen(true); }} title="Excluir" />
      </div>
    ), width: '15%' }
  ];

  if (loading && classes.length === 0) return <Loading text="Carregando turmas..." />;

  return (
    <div style={{ minWidth: 0, width: '100%' }}>
      <div className="page-header" style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
        <div>
          <h1 className="page-header__title">Gestão de Turmas</h1>
          <p className="page-header__subtitle">Gerencie as turmas e anos letivos da instituição</p>
        </div>
        <div style={{ display: 'flex', gap: '1rem' }}>
          <Button variant="secondary" icon={Download} onClick={handleExportCSV} disabled={classes.length === 0}>
            Exportar
          </Button>
          <Button icon={Plus} onClick={() => handleOpenModal()}>Nova Turma</Button>
        </div>
      </div>

      <Card>
        {classes.length > 0 ? (
          <Table columns={columns} data={classes} />
        ) : (
          <EmptyState 
            title="Nenhuma turma cadastrada" 
            description="Crie a primeira turma para começar a organizar os alunos e professores."
            actionLabel="Nova Turma"
            onAction={() => handleOpenModal()}
          />
        )}
      </Card>

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={currentClass ? 'Editar Turma' : 'Nova Turma'}
      >
        <form id="class-form" onSubmit={handleSubmit} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem' }}>
          <div style={{ gridColumn: '1 / -1' }}>
            <Input label="Nome da Turma" value={formData.name} onChange={e => setFormData({...formData, name: e.target.value})} placeholder="Ex: 1º Ano A" required />
          </div>
          <Input label="Série/Ano" value={formData.grade} onChange={e => setFormData({...formData, grade: e.target.value})} placeholder="Ex: 1º Ano EM" required />
          <Select label="Turno" options={shiftOptions} value={formData.shift} onChange={e => setFormData({...formData, shift: e.target.value})} required />
          <Input label="Ano Letivo" type="number" value={formData.schoolYear} onChange={e => setFormData({...formData, schoolYear: e.target.value})} required />
          
          {currentClass && (
            <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', gridColumn: '1 / -1', marginTop: '0.5rem', fontWeight: '500', color: 'var(--gray-700)' }}>
              <input type="checkbox" checked={formData.active} onChange={e => setFormData({...formData, active: e.target.checked})} style={{ width: '1rem', height: '1rem' }} />
              Turma Ativa no Sistema
            </label>
          )}
        </form>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '1rem', marginTop: '2rem', flexWrap: 'wrap' }}>
          <Button variant="secondary" onClick={() => setModalOpen(false)}>Cancelar</Button>
          <Button type="submit" form="class-form">Salvar Dados</Button>
        </div>
      </Modal>

      <ConfirmDialog
        isOpen={deleteConfirmOpen}
        onClose={() => setDeleteConfirmOpen(false)}
        onConfirm={handleDelete}
        title="Excluir Turma"
        description={`Tem certeza que deseja excluir a turma ${currentClass?.name}? Certifique-se de que ela não possui alunos matriculados.`}
      />
    </div>
  );
}