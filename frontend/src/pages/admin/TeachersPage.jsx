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
import { Plus, Edit2, Trash2, BookOpen, Download } from 'lucide-react';

export default function TeachersPage() {
  const [teachers, setTeachers] = useState([]);
  const [classes, setClasses] = useState([]);
  const [subjects, setSubjects] = useState([]);
  
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [linksModalOpen, setLinksModalOpen] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [currentTeacher, setCurrentTeacher] = useState(null);
  
  const { success, error } = useToast();

  const [formData, setFormData] = useState({
    name: '', email: '', identification: '', active: true
  });
  
  const [linkData, setLinkData] = useState({ classId: '', subjectId: '' });

  useEffect(() => {
    loadData();
    loadSupportData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await api.get('/api/teachers');
      setTeachers(res.data.data);
    } catch (err) {
      error('Erro ao carregar dados.');
    } finally {
      setLoading(false);
    }
  };

  const loadSupportData = async () => {
    try {
      const [resClasses, resSubjects] = await Promise.all([
        api.get('/api/classes'),
        api.get('/api/subjects')
      ]);
      setClasses(resClasses.data.data || []);
      setSubjects(resSubjects.data.data || []);
    } catch (err) {
      console.error('Erro ao carregar turmas/disciplinas', err);
    }
  };

  const handleOpenModal = (teacher = null) => {
    if (teacher) {
      setCurrentTeacher(teacher);
      setFormData({
        name: teacher.name,
        email: teacher.user.email,
        identification: teacher.identification || '',
        active: teacher.active
      });
    } else {
      setCurrentTeacher(null);
      setFormData({ name: '', email: '', identification: '', active: true });
    }
    setModalOpen(true);
  };

  const handleOpenLinks = (teacher) => {
    setCurrentTeacher(teacher);
    setLinkData({ classId: '', subjectId: '' });
    setLinksModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      if (currentTeacher) {
        const payload = { ...formData };
        delete payload.email; 
        await api.put(`/api/teachers/${currentTeacher.id}`, payload);
        success('Professor atualizado com sucesso.');
      } else {
        const res = await api.post('/api/teachers', formData);
        const senhaGerada = res.data.data?.generatedPassword;
        
        if (senhaGerada) {
          alert(`✅ Professor cadastrado com sucesso!\n\nA senha temporária de acesso dele é: ${senhaGerada}\n\nCopie esta senha e repasse ao professor. Ele será solicitado a trocá-la no primeiro login.`);
        } else {
          success('Professor criado com sucesso.');
        }
      }
      setModalOpen(false);
      loadData();
    } catch (err) {
      error(err.response?.data?.message || 'Erro ao salvar professor.');
    }
  };

  const handleAddLink = async (e) => {
    e.preventDefault();
    if (!linkData.classId || !linkData.subjectId) return error('Selecione turma e disciplina');
    
    try {
      await api.post('/api/links', {
        teacherId: currentTeacher.id,
        classId: parseInt(linkData.classId, 10),
        subjectId: parseInt(linkData.subjectId, 10)
      });
      success('Vínculo criado com sucesso!');
      setLinkData({ classId: '', subjectId: '' });
      await loadData();
      
      const updatedRes = await api.get('/api/teachers');
      const updatedTeacher = updatedRes.data.data.find(t => t.id === currentTeacher.id);
      setCurrentTeacher(updatedTeacher);
    } catch (err) {
      error(err.response?.data?.message || 'Erro ao vincular disciplina.');
    }
  };

  const handleDeleteLink = async (linkId) => {
    try {
      await api.delete(`/api/links/${linkId}`);
      success('Vínculo removido.');
      await loadData();
      const updatedRes = await api.get('/api/teachers');
      setCurrentTeacher(updatedRes.data.data.find(t => t.id === currentTeacher.id));
    } catch (err) {
      error('Erro ao remover vínculo.');
    }
  };

  const handleDelete = async () => {
    try {
      await api.delete(`/api/teachers/${currentTeacher.id}`);
      success('Professor excluído com sucesso.');
      setDeleteConfirmOpen(false);
      loadData();
    } catch (err) {
      error(err.response?.data?.message || 'Erro ao excluir professor.');
    }
  };

  const handleExportCSV = () => {
    if (teachers.length === 0) return error('Não há dados para exportar.');
    
    const headers = ['Identificação', 'Nome', 'E-mail', 'Status', 'Disciplinas Vinculadas'];
    const csvContent = [
      headers.join(';'),
      ...teachers.map(t => {
        const linksCount = t.teacherClassSubjects?.length || 0;
        return [
          t.identification || 'N/A',
          t.name,
          t.user.email,
          t.active ? 'Ativo' : 'Inativo',
          `${linksCount} vínculo(s)`
        ].join(';');
      })
    ].join('\n');

    const blob = new Blob(["\uFEFF" + csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `professores_matrix_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    success('Arquivo exportado com sucesso.');
  };

  const columns = [
    { header: 'Identificação', accessor: 'identification', width: '10%' },
    { 
      header: 'Professor', 
      render: (row) => (
        <div>
          <div style={{ fontWeight: '600', color: 'var(--gray-900)' }}>{row.name}</div>
          <div style={{ fontSize: '0.75rem', color: 'var(--gray-500)' }}>{row.user.email}</div>
        </div>
      ), 
      width: '30%' 
    },
    { 
      header: 'Status & Carga', 
      render: (row) => {
        const count = row.teacherClassSubjects?.length || 0;
        return (
          <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
            <Badge variant={row.active ? 'success' : 'neutral'}>
              {row.active ? 'Ativo' : 'Inativo'}
            </Badge>
            {count > 0 && (
              <Badge variant="primary">{count} Turma(s)</Badge>
            )}
          </div>
        );
      }, 
      width: '35%' 
    },
    { header: 'Ações', render: (row) => (
      <div style={{ display: 'flex', gap: '0.5rem' }}>
        <Button variant="secondary" size="sm" icon={BookOpen} onClick={() => handleOpenLinks(row)} title="Gerenciar Turmas" />
        <Button variant="secondary" size="sm" icon={Edit2} onClick={() => handleOpenModal(row)} title="Editar Cadastro" />
        <Button variant="danger" size="sm" icon={Trash2} onClick={() => { setCurrentTeacher(row); setDeleteConfirmOpen(true); }} title="Excluir" />
      </div>
    ), width: '25%' }
  ];

  if (loading && teachers.length === 0) return <Loading text="Carregando corpo docente..." />;

  return (
    <div style={{ minWidth: 0, width: '100%' }}>
      <div className="page-header" style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
        <div>
          <h1 className="page-header__title">Gestão de Professores</h1>
          <p className="page-header__subtitle">Gerencie o corpo docente e vínculos acadêmicos</p>
        </div>
        <div style={{ display: 'flex', gap: '1rem' }}>
          <Button variant="secondary" icon={Download} onClick={handleExportCSV} disabled={teachers.length === 0}>
            Exportar
          </Button>
          <Button icon={Plus} onClick={() => handleOpenModal()}>Novo Professor</Button>
        </div>
      </div>

      <Card>
        {teachers.length > 0 ? (
          <Table columns={columns} data={teachers} />
        ) : (
          <EmptyState 
            title="Nenhum professor cadastrado" 
            description="Adicione o primeiro professor para começar a montar o quadro acadêmico."
            actionLabel="Novo Professor"
            onAction={() => handleOpenModal()}
          />
        )}
      </Card>

      {/* MODAL DE CADASTRO / EDIÇÃO */}
      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title={currentTeacher ? 'Editar Cadastro' : 'Novo Professor'}>
        <form id="teacher-form" onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <Input label="Nome Completo" value={formData.name} onChange={e => setFormData({...formData, name: e.target.value})} required />
          {!currentTeacher && (
            <Input label="E-mail (Login de Acesso)" type="email" value={formData.email} onChange={e => setFormData({...formData, email: e.target.value})} required />
          )}
          <Input label="Identificação (Ex: Matrícula, CPF)" value={formData.identification} onChange={e => setFormData({...formData, identification: e.target.value})} />
          
          {currentTeacher && (
            <div style={{ marginTop: '0.5rem' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontWeight: '500', color: 'var(--gray-700)' }}>
                <input type="checkbox" checked={formData.active} onChange={e => setFormData({...formData, active: e.target.checked})} style={{ width: '1rem', height: '1rem' }} />
                Permitir acesso ao sistema (Ativo)
              </label>
            </div>
          )}
        </form>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '1rem', marginTop: '2rem', flexWrap: 'wrap' }}>
          <Button variant="secondary" onClick={() => setModalOpen(false)}>Cancelar</Button>
          <Button type="submit" form="teacher-form">Salvar Dados</Button>
        </div>
      </Modal>

      {/* MODAL DE VÍNCULO DE DISCIPLINAS */}
      <Modal isOpen={linksModalOpen} onClose={() => setLinksModalOpen(false)} title={`Grade Curricular: ${currentTeacher?.name}`} size="lg">
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
          
          {/* Formulário de Adição */}
          <div style={{ backgroundColor: 'var(--primary-50)', padding: '1.5rem', borderRadius: 'var(--radius-lg)', border: '1px solid var(--primary-100)' }}>
            <h4 style={{ margin: '0 0 1rem 0', fontSize: '0.9rem', color: 'var(--primary-700)', fontWeight: 'bold' }}>Vincular Nova Disciplina</h4>
            <form onSubmit={handleAddLink} style={{ display: 'flex', gap: '1rem', alignItems: 'flex-end', flexWrap: 'wrap' }}>
              <div style={{ flex: '1 1 200px' }}>
                <label style={{ display: 'block', fontSize: '0.875rem', marginBottom: '0.25rem', fontWeight: '500' }}>Turma Alvo</label>
                <select className="select" value={linkData.classId} onChange={e => setLinkData({...linkData, classId: e.target.value})} required style={{ width: '100%' }}>
                  <option value="">Selecione a turma...</option>
                  {classes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <div style={{ flex: '1 1 200px' }}>
                <label style={{ display: 'block', fontSize: '0.875rem', marginBottom: '0.25rem', fontWeight: '500' }}>Disciplina Lecionada</label>
                <select className="select" value={linkData.subjectId} onChange={e => setLinkData({...linkData, subjectId: e.target.value})} required style={{ width: '100%' }}>
                  <option value="">Selecione a disciplina...</option>
                  {subjects.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </div>
              <Button type="submit" icon={Plus}>Adicionar à Grade</Button>
            </form>
          </div>

          {/* Lista de Vínculos Atuais */}
          <div>
            <h4 style={{ marginBottom: '1rem', fontSize: '1rem', fontWeight: 'bold', color: 'var(--gray-800)' }}>Disciplinas Atribuídas ({currentTeacher?.teacherClassSubjects?.length || 0})</h4>
            {currentTeacher?.teacherClassSubjects?.length > 0 ? (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '1rem' }}>
                {currentTeacher.teacherClassSubjects.map(link => (
                  <div key={link.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '1rem', backgroundColor: 'var(--bg-color)', borderRadius: 'var(--radius-md)', border: '1px solid var(--gray-200)', boxShadow: '0 1px 2px rgba(0,0,0,0.05)' }}>
                    <div>
                      <div style={{ fontWeight: 'bold', color: 'var(--gray-900)' }}>{link.subject?.name}</div>
                      <div style={{ fontSize: '0.8rem', color: 'var(--gray-500)' }}>Turma: {link.class?.name}</div>
                    </div>
                    <button onClick={() => handleDeleteLink(link.id)} style={{ color: 'var(--danger-500)', backgroundColor: 'var(--danger-50)', border: 'none', borderRadius: '50%', width: '32px', height: '32px', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', transition: 'all 0.2s' }} title="Remover Vínculo">
                      <Trash2 size={16} />
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState 
                title="Grade Curricular Vazia" 
                description="Este professor ainda não possui disciplinas e turmas vinculadas ao seu perfil." 
              />
            )}
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        isOpen={deleteConfirmOpen}
        onClose={() => setDeleteConfirmOpen(false)}
        onConfirm={handleDelete}
        title="Excluir Professor"
        description={`Tem certeza que deseja excluir permanentemente o cadastro de ${currentTeacher?.name}? Esta ação não pode ser desfeita.`}
      />
    </div>
  );
}