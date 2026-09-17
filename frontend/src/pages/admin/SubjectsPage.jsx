import { useState, useEffect } from 'react';
import api from '../../services/api';
import { useToast } from '../../hooks/useToast';
import Button from '../../components/Button';
import Card from '../../components/Card';
import Table from '../../components/Table';
import Modal from '../../components/Modal';
import Input from '../../components/Input';
import ConfirmDialog from '../../components/ConfirmDialog';
import EmptyState from '../../components/EmptyState';
import Loading from '../../components/Loading';
import Badge from '../../components/Badge';
import { Plus, Edit2, Trash2, Download, BookMarked } from 'lucide-react';

export default function SubjectsPage() {
  const [subjects, setSubjects] = useState([]);
  const [availableGrades, setAvailableGrades] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [currentSubject, setCurrentSubject] = useState(null);
  
  const { success, error } = useToast();

  const [formData, setFormData] = useState({
    name: '',
    grade: '',
    grades: [],
    active: true
  });

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    try {
      const [subjRes, classesRes] = await Promise.all([
        api.get('/api/subjects'),
        api.get('/api/classes')
      ]);
      setSubjects(subjRes.data.data);
      
      const uniqueGrades = [...new Set(classesRes.data.data.map(c => c.grade))].filter(Boolean);
      setAvailableGrades(uniqueGrades.sort());
    } catch (err) {
      error('Erro ao carregar dados.');
    } finally {
      setLoading(false);
    }
  };

  const handleOpenModal = (subj = null) => {
    if (subj) {
      setCurrentSubject(subj);
      setFormData({ name: subj.name, grade: subj.grade, grades: [], active: subj.active });
    } else {
      setCurrentSubject(null);
      setFormData({ name: '', grade: '', grades: [], active: true });
    }
    setModalOpen(true);
  };

  const handleCheckboxChange = (grade) => {
    const newGrades = formData.grades.includes(grade)
      ? formData.grades.filter(g => g !== grade)
      : [...formData.grades, grade];
    setFormData({ ...formData, grades: newGrades });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      if (currentSubject) {
        await api.put(`/api/subjects/${currentSubject.id}`, formData);
        success('Disciplina atualizada com sucesso.');
      } else {
        if (formData.grades.length === 0) {
          return error('Selecione pelo menos uma série/ano.');
        }
        await api.post('/api/subjects/bulk', { 
          name: formData.name, 
          grades: formData.grades 
        });
        success('Disciplinas vinculadas com sucesso.');
      }
      setModalOpen(false);
      loadData();
    } catch (err) {
      error(err.response?.data?.message || 'Erro ao salvar disciplina.');
    }
  };

  const handleDelete = async () => {
    try {
      await api.delete(`/api/subjects/${currentSubject.id}`);
      success('Disciplina excluída com sucesso.');
      setDeleteConfirmOpen(false);
      loadData();
    } catch (err) {
      error(err.response?.data?.message || 'Erro ao excluir disciplina.');
    }
  };

  const handleExportCSV = () => {
    if (subjects.length === 0) return error('Não há dados para exportar.');
    
    const headers = ['ID', 'Nome da Disciplina', 'Série/Ano', 'Status'];
    const csvContent = [
      headers.join(';'),
      ...subjects.map(s => [
        s.id,
        s.name,
        s.grade,
        s.active ? 'Ativa' : 'Inativa'
      ].join(';'))
    ].join('\n');

    const blob = new Blob(["\uFEFF" + csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `disciplinas_matrix_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    success('Matriz Curricular exportada com sucesso.');
  };

  const columns = [
    { 
      header: 'Disciplina & Base', 
      render: (row) => (
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
          <div style={{ backgroundColor: 'var(--primary-50)', padding: '0.5rem', borderRadius: 'var(--radius-md)' }}>
            <BookMarked size={18} color="var(--primary-600)" />
          </div>
          <div>
            <div style={{ fontWeight: '600', color: 'var(--gray-900)' }}>{row.name}</div>
            <div style={{ fontSize: '0.75rem', color: 'var(--gray-500)' }}>Atrelada a: <span style={{ fontWeight: '500' }}>{row.grade}</span></div>
          </div>
        </div>
      ), 
      width: '50%' 
    },
    { header: 'Status', render: (row) => (
      <Badge variant={row.active ? 'success' : 'neutral'}>
        {row.active ? 'Ativa' : 'Inativa'}
      </Badge>
    ), width: '25%' },
    { header: 'Ações', render: (row) => (
      <div style={{ display: 'flex', gap: '0.5rem' }}>
        <Button variant="secondary" size="sm" icon={Edit2} onClick={() => handleOpenModal(row)} title="Editar" />
        <Button variant="danger" size="sm" icon={Trash2} onClick={() => { setCurrentSubject(row); setDeleteConfirmOpen(true); }} title="Excluir" />
      </div>
    ), width: '25%' }
  ];

  if (loading && subjects.length === 0) return <Loading text="Carregando matriz curricular..." />;

  return (
    <div style={{ minWidth: 0, width: '100%' }}>
      <div className="page-header" style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
        <div>
          <h1 className="page-header__title">Gestão de Disciplinas</h1>
          <p className="page-header__subtitle">Gerencie as disciplinas e a matriz curricular</p>
        </div>
        <div style={{ display: 'flex', gap: '1rem' }}>
          <Button variant="secondary" icon={Download} onClick={handleExportCSV} disabled={subjects.length === 0}>
            Exportar
          </Button>
          <Button icon={Plus} onClick={() => handleOpenModal()}>Nova Disciplina</Button>
        </div>
      </div>

      <Card>
        {subjects.length > 0 ? (
          <Table columns={columns} data={subjects} />
        ) : (
          <EmptyState 
            title="Nenhuma disciplina cadastrada" 
            description="Cadastre as disciplinas base (como Matemática e Português) para atribuir aos professores."
            actionLabel="Nova Disciplina"
            onAction={() => handleOpenModal()}
          />
        )}
      </Card>

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={currentSubject ? 'Editar Disciplina' : 'Cadastrar Disciplina'}
      >
        <form id="subject-form" onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          <Input 
            label="Nome da Disciplina" 
            value={formData.name} 
            onChange={e => setFormData({...formData, name: e.target.value})} 
            placeholder="Ex: Matemática, Biologia..." 
            required 
          />
          
          {!currentSubject ? (
            <div style={{ border: '1px solid var(--gray-200)', borderRadius: 'var(--radius-lg)', padding: '1.25rem', backgroundColor: 'var(--gray-50)' }}>
              <p style={{ fontSize: '0.875rem', fontWeight: 'bold', marginBottom: '0.25rem', color: 'var(--gray-900)' }}>
                Vincular às Séries/Anos
              </p>
              <p style={{ fontSize: '0.75rem', color: 'var(--gray-500)', marginBottom: '1rem' }}>
                Selecione as séries em que esta disciplina será aplicada.
              </p>
              
              {availableGrades.length > 0 ? (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '0.75rem', maxHeight: '220px', overflowY: 'auto' }}>
                  {availableGrades.map(grade => (
                    <label key={grade} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.875rem', cursor: 'pointer', backgroundColor: '#fff', padding: '0.5rem', border: '1px solid var(--gray-200)', borderRadius: 'var(--radius-sm)' }}>
                      <input 
                        type="checkbox" 
                        checked={formData.grades.includes(grade)}
                        onChange={() => handleCheckboxChange(grade)}
                        style={{ cursor: 'pointer', width: '1rem', height: '1rem' }}
                      />
                      {grade}
                    </label>
                  ))}
                </div>
              ) : (
                <div style={{ padding: '1rem', textAlign: 'center', backgroundColor: '#fff', border: '1px dashed var(--gray-300)', borderRadius: 'var(--radius-md)' }}>
                  <p style={{ fontSize: '0.875rem', color: 'var(--gray-500)', margin: 0 }}>
                    Nenhuma série encontrada. Cadastre as turmas primeiro.
                  </p>
                </div>
              )}
            </div>
          ) : (
            <Input 
              label="Série/Ano Vinculado" 
              value={formData.grade} 
              onChange={e => setFormData({...formData, grade: e.target.value})} 
              required 
            />
          )}
          
          {currentSubject && (
            <div>
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontSize: '0.875rem', fontWeight: '500', color: 'var(--gray-700)' }}>
                <input type="checkbox" checked={formData.active} onChange={e => setFormData({...formData, active: e.target.checked})} style={{ width: '1rem', height: '1rem' }} />
                Disciplina Ativa na grade curricular
              </label>
            </div>
          )}
        </form>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '1rem', marginTop: '2rem' }}>
          <Button variant="secondary" onClick={() => setModalOpen(false)}>Cancelar</Button>
          <Button type="submit" form="subject-form">Salvar Matriz</Button>
        </div>
      </Modal>

      <ConfirmDialog
        isOpen={deleteConfirmOpen}
        onClose={() => setDeleteConfirmOpen(false)}
        onConfirm={handleDelete}
        title="Excluir Disciplina"
        description={`Tem certeza que deseja excluir a disciplina ${currentSubject?.name}? Esta ação impactará os professores vinculados a ela.`}
      />
    </div>
  );
}