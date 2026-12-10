import { useState, useEffect, useMemo, useRef } from 'react';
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
import {
  Plus,
  Edit2,
  Trash2,
  Upload,
  AlertCircle,
  History,
  FileText,
  Key,
  Copy,
  Check,
  Search
} from 'lucide-react';

const formatCpfInput = (value) => {
  const digits = String(value || '').replace(/\D/g, '').slice(0, 11);
  if (digits.length <= 3) return digits;
  if (digits.length <= 6) return `${digits.slice(0, 3)}.${digits.slice(3)}`;
  if (digits.length <= 9) return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6)}`;
  return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9)}`;
};

const formatDateUTC = (value) => {
  if (!value) return '-';
  const dateObj = new Date(value);
  if (Number.isNaN(dateObj.getTime())) return '-';
  return dateObj.toLocaleDateString('pt-BR', { timeZone: 'UTC' });
};

const toIsoDateInput = (value) => {
  if (!value) return '';
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value)) {
    return value.slice(0, 10);
  }
  const dateObj = new Date(value);
  if (Number.isNaN(dateObj.getTime())) return '';
  return dateObj.toISOString().slice(0, 10);
};

export default function StudentsPage() {
  const [students, setStudents] = useState([]);
  const [classes, setClasses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');

  // Modais
  const [modalOpen, setModalOpen] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [occurrenceModalOpen, setOccurrenceModalOpen] = useState(false);
  const [historyModalOpen, setHistoryModalOpen] = useState(false);
  const [credentialsModal, setCredentialsModal] = useState(null);
  const [copiedField, setCopiedField] = useState('');

  const [currentStudent, setCurrentStudent] = useState(null);
  const [studentHistory, setStudentHistory] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const [file, setFile] = useState(null);
  const fileInputRef = useRef(null);
  const [isImporting, setIsImporting] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isSavingOccurrence, setIsSavingOccurrence] = useState(false);
  const [downloadingPdfId, setDownloadingPdfId] = useState(null);

  const { success, error } = useToast();

  const [formData, setFormData] = useState({
    name: '',
    email: '',
    enrollment: '',
    cpf: '',
    motherName: '',
    birthDate: '',
    classId: '',
    shift: 'Manhã',
    status: 'ACTIVE'
  });

  const [occurrenceData, setOccurrenceData] = useState({
    type: 'DISCIPLINARY',
    title: '',
    description: '',
    date: new Date().toISOString().split('T')[0]
  });

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    try {
      const [studentsRes, classesRes] = await Promise.all([
        api.get('/api/students'),
        api.get('/api/classes')
      ]);
      setStudents(Array.isArray(studentsRes.data?.data) ? studentsRes.data.data : []);
      setClasses(Array.isArray(classesRes.data?.data) ? classesRes.data.data : []);
    } catch {
      error('Erro ao carregar dados dos alunos.');
    } finally {
      setLoading(false);
    }
  };

  const filteredStudents = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    if (!query) return students;
    return students.filter((student) => {
      const name = String(student.name || '').toLowerCase();
      const enrollment = String(student.enrollment || '').toLowerCase();
      const className = String(student.class?.name || '').toLowerCase();
      return (
        name.includes(query) ||
        enrollment.includes(query) ||
        className.includes(query)
      );
    });
  }, [students, searchTerm]);

  const handleOpenModal = (student = null) => {
    if (student) {
      setCurrentStudent(student);
      setFormData({
        name: student.name || '',
        email: student.user?.email || '',
        enrollment: student.enrollment || '',
        cpf: student.cpf ? formatCpfInput(student.cpf) : '',
        motherName: student.motherName || '',
        birthDate: toIsoDateInput(student.birthDate),
        classId: student.classId ? String(student.classId) : '',
        shift: student.shift || 'Manhã',
        status: student.status || 'ACTIVE'
      });
    } else {
      setCurrentStudent(null);
      setFormData({
        name: '',
        email: '',
        enrollment: '',
        cpf: '',
        motherName: '',
        birthDate: '',
        classId: classes.length > 0 ? String(classes[0].id) : '',
        shift: 'Manhã',
        status: 'ACTIVE'
      });
    }
    setModalOpen(true);
  };

  const handleOpenOccurrence = (student) => {
    setCurrentStudent(student);
    setOccurrenceData({
      type: 'DISCIPLINARY',
      title: '',
      description: '',
      date: new Date().toISOString().split('T')[0]
    });
    setOccurrenceModalOpen(true);
  };

  const handleViewHistory = async (student) => {
    setCurrentStudent(student);
    setStudentHistory([]);
    setHistoryModalOpen(true);
    setLoadingHistory(true);
    try {
      const res = await api.get(`/api/students/${student.id}/occurrences`);
      setStudentHistory(Array.isArray(res.data?.data) ? res.data.data : []);
    } catch {
      error('Erro ao carregar histórico de ocorrências.');
    } finally {
      setLoadingHistory(false);
    }
  };

  const handleCloseHistory = () => {
    setHistoryModalOpen(false);
    setStudentHistory([]);
    setCurrentStudent(null);
  };

  const handleDownloadPDF = async (student) => {
    if (downloadingPdfId) return;
    setDownloadingPdfId(student.id);
    try {
      const response = await api.get(`/api/reports/student/${student.id}/pdf`, {
        responseType: 'blob'
      });

      const blob = new Blob([response.data], { type: 'application/pdf' });
      const url = window.URL.createObjectURL(blob);
      const safeName = String(student.name || 'Aluno')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-zA-Z0-9_-]+/g, '_');

      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `Boletim_${safeName}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.remove();

      setTimeout(() => window.URL.revokeObjectURL(url), 1000);
      success('Boletim em PDF baixado com sucesso!');
    } catch {
      error('Erro ao gerar o PDF. Verifique se a conexão está ativa.');
    } finally {
      setDownloadingPdfId(null);
    }
  };

  const handleCopyText = async (text, fieldKey) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(fieldKey);
      success('Copiado para a área de transferência!');
      setTimeout(() => setCopiedField(''), 2000);
    } catch {
      error('Não foi possível copiar automaticamente.');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSaving) return;

    const cleanName = formData.name.trim();
    const cleanEnrollment = formData.enrollment.trim();
    const cpfDigits = String(formData.cpf || '').replace(/\D/g, '');

    if (cleanName.length < 3) {
      error('O nome do aluno deve ter pelo menos 3 caracteres.');
      return;
    }

    if (!cleanEnrollment) {
      error('Informe o número de matrícula do aluno.');
      return;
    }

    if (cpfDigits.length > 0 && cpfDigits.length !== 11) {
      error('O CPF informado deve conter 11 dígitos.');
      return;
    }

    setIsSaving(true);
    try {
      const payload = {
        name: cleanName,
        enrollment: cleanEnrollment,
        cpf: cpfDigits ? formatCpfInput(cpfDigits) : null,
        motherName: formData.motherName ? formData.motherName.trim() : null,
        birthDate: formData.birthDate || null,
        classId: formData.classId ? parseInt(formData.classId, 10) : null,
        shift: formData.shift
      };

      if (currentStudent) {
        payload.status = formData.status;
        await api.put(`/api/students/${currentStudent.id}`, payload);
        success('Aluno atualizado com sucesso.');
        setModalOpen(false);
      } else {
        if (formData.email && formData.email.trim()) {
          payload.email = formData.email.trim().toLowerCase();
        }
        const res = await api.post('/api/students', payload);
        const created = res.data?.data;
        success('Aluno matriculado com sucesso!');
        setModalOpen(false);

        setCredentialsModal({
          studentName: created?.name || payload.name,
          enrollment: created?.enrollment || payload.enrollment,
          generatedEmail:
            created?.generatedEmail ||
            created?.user?.email ||
            `${payload.enrollment.toLowerCase()}@aluno.matrix.com`,
          defaultPassword: created?.defaultPassword || payload.enrollment,
          isInitialPassword: true
        });
      }
      await loadData();
    } catch (err) {
      error(err.response?.data?.message || 'Erro ao salvar aluno.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleCloseImportModal = () => {
    setImportModalOpen(false);
    setFile(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleImport = async (e) => {
    e.preventDefault();
    if (isImporting) return;
    if (!file) {
      error('Selecione uma planilha primeiro.');
      return;
    }

    const validExtensions = /\.(xlsx|xls)$/i;
    if (!validExtensions.test(file.name)) {
      error('Formato inválido. Envie um arquivo .xlsx ou .xls.');
      return;
    }

    const maxSizeBytes = 5 * 1024 * 1024;
    if (file.size > maxSizeBytes) {
      error('O arquivo excede o tamanho máximo permitido de 5 MB.');
      return;
    }

    setIsImporting(true);
    const formDataObj = new FormData();
    formDataObj.append('file', file);

    try {
      const res = await api.post('/api/students/import', formDataObj);
      success(res.data?.message || 'Importação realizada com sucesso!');
      handleCloseImportModal();
      await loadData();
    } catch (err) {
      error(err.response?.data?.message || 'Erro ao importar planilha. Verifique o formato.');
    } finally {
      setIsImporting(false);
    }
  };

  const handleSaveOccurrence = async (e) => {
    e.preventDefault();
    if (isSavingOccurrence || !currentStudent) return;

    const cleanTitle = occurrenceData.title.trim();
    const cleanDescription = occurrenceData.description.trim();
    if (!cleanTitle || !cleanDescription) {
      error('Preencha o título e a descrição da ocorrência.');
      return;
    }

    setIsSavingOccurrence(true);
    try {
      await api.post(`/api/students/${currentStudent.id}/occurrences`, {
        ...occurrenceData,
        title: cleanTitle,
        description: cleanDescription
      });
      success('Ocorrência registrada com sucesso.');
      setOccurrenceModalOpen(false);
    } catch (err) {
      error(err.response?.data?.message || 'Erro ao registrar ocorrência.');
    } finally {
      setIsSavingOccurrence(false);
    }
  };

  const handleDelete = async () => {
    if (isDeleting || !currentStudent) return;
    setIsDeleting(true);
    try {
      await api.delete(`/api/students/${currentStudent.id}`);
      success('Aluno excluído com sucesso.');
      setDeleteConfirmOpen(false);
      setCurrentStudent(null);
      await loadData();
    } catch (err) {
      error(err.response?.data?.message || 'Erro ao excluir aluno.');
    } finally {
      setIsDeleting(false);
    }
  };

  const classOptions = [
    { value: '', label: 'Sem turma (alocar depois)' },
    ...classes.map((c) => ({
      value: String(c.id),
      label: `${c.name} (${c.grade}) - ${c.schoolYear}`
    }))
  ];

  const shiftOptions = [
    { value: 'Manhã', label: 'Manhã' },
    { value: 'Tarde', label: 'Tarde' },
    { value: 'Noite', label: 'Noite' },
    { value: 'Integral', label: 'Integral' }
  ];

  const statusOptions = [
    { value: 'ACTIVE', label: 'Ativo' },
    { value: 'INACTIVE', label: 'Inativo' },
    { value: 'TRANSFERRED', label: 'Transferido' }
  ];

  const occurrenceTypeOptions = [
    { value: 'DISCIPLINARY', label: 'Indisciplina / Comportamento' },
    { value: 'HEALTH', label: 'Problema de Saúde' },
    { value: 'PEDAGOGICAL', label: 'Aviso Pedagógico' },
    { value: 'OTHER', label: 'Outros' }
  ];

  const getOccurrenceBadge = (type) => {
    switch (type) {
      case 'DISCIPLINARY':
        return <Badge variant="danger">Indisciplina</Badge>;
      case 'HEALTH':
        return <Badge variant="warning">Saúde</Badge>;
      case 'PEDAGOGICAL':
        return <Badge variant="primary">Pedagógico</Badge>;
      default:
        return <Badge variant="neutral">Outro</Badge>;
    }
  };

  const columns = [
    { header: 'Matrícula', accessor: 'enrollment', width: '12%' },
    {
      header: 'Aluno',
      render: (row) => (
        <div>
          <div style={{ fontWeight: '600', color: 'var(--gray-900)' }}>{row.name}</div>
          <div style={{ fontSize: '0.75rem', color: 'var(--gray-500)' }}>
            Login: {row.user?.email || 'Pendente'}
          </div>
        </div>
      ),
      width: '28%'
    },
    { header: 'Turma', render: (row) => row.class?.name || 'Sem Turma', width: '15%' },
    {
      header: 'Status',
      render: (row) => (
        <Badge variant={row.status === 'ACTIVE' ? 'success' : 'neutral'}>
          {statusOptions.find((o) => o.value === row.status)?.label || row.status}
        </Badge>
      ),
      width: '10%'
    },
    {
      header: 'Ações',
      render: (row) => (
        <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
          <Button
            variant="secondary"
            size="sm"
            icon={Key}
            onClick={() => {
              setCopiedField('');
              const isInitial = Boolean(row.user?.forcePasswordChange);
              setCredentialsModal({
                studentName: row.name,
                enrollment: row.enrollment,
                generatedEmail:
                  row.user?.email || `${String(row.enrollment || '').toLowerCase()}@aluno.matrix.com`,
                defaultPassword: isInitial ? row.enrollment : '',
                isInitialPassword: isInitial
              });
            }}
            title="Ver Credenciais de Acesso"
          />
          <Button
            variant="secondary"
            size="sm"
            icon={FileText}
            loading={downloadingPdfId === row.id}
            onClick={() => handleDownloadPDF(row)}
            title="Baixar Boletim em PDF"
          />
          <Button
            variant="warning"
            size="sm"
            icon={AlertCircle}
            onClick={() => handleOpenOccurrence(row)}
            title="Registrar Ocorrência"
          />
          <Button
            variant="primary"
            size="sm"
            icon={History}
            onClick={() => handleViewHistory(row)}
            title="Ver Histórico"
          />
          <Button
            variant="secondary"
            size="sm"
            icon={Edit2}
            onClick={() => handleOpenModal(row)}
            title="Editar Aluno"
          />
          <Button
            variant="danger"
            size="sm"
            icon={Trash2}
            onClick={() => {
              setCurrentStudent(row);
              setDeleteConfirmOpen(true);
            }}
            title="Excluir Aluno"
          />
        </div>
      ),
      width: '35%'
    }
  ];

  if (loading && students.length === 0) return <Loading text="Carregando alunos..." />;

  return (
    <div style={{ minWidth: 0, width: '100%' }}>
      <style>{`
        .app-layout__main, .app-layout__content { min-width: 0 !important; max-width: 100vw !important; }
        .card { min-width: 0 !important; max-width: 100% !important; overflow-x: hidden !important; }
        .timeline { position: relative; padding-left: 1.5rem; margin-top: 1rem; }
        .timeline::before { content: ''; position: absolute; left: 0; top: 0; bottom: 0; width: 2px; background: var(--gray-200); }
        .timeline-item { position: relative; margin-bottom: 1.5rem; }
        .timeline-item::before { content: ''; position: absolute; left: -1.75rem; top: 0.25rem; width: 0.75rem; height: 0.75rem; border-radius: 50%; background: var(--primary-500); border: 2px solid white; box-shadow: 0 0 0 1px var(--gray-200); }
      `}</style>

      <div
        className="page-header"
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: '1rem',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: '1.5rem'
        }}
      >
        <div>
          <h1 className="page-header__title">Gestão de Alunos</h1>
          <p className="page-header__subtitle">Matrículas, dados de primeiro acesso e ocorrências</p>
        </div>
        <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
          <Button variant="secondary" icon={Upload} onClick={() => setImportModalOpen(true)}>
            Importar Planilha
          </Button>
          <Button icon={Plus} onClick={() => handleOpenModal()}>
            Novo Aluno
          </Button>
        </div>
      </div>

      {students.length > 0 && (
        <div style={{ marginBottom: '1rem', maxWidth: '420px', position: 'relative' }}>
          <Input
            placeholder="Buscar por nome, matrícula ou turma..."
            autoComplete="off"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            icon={Search}
          />
        </div>
      )}

      <Card>
        {filteredStudents.length > 0 ? (
          <Table columns={columns} data={filteredStudents} />
        ) : students.length > 0 ? (
          <EmptyState
            title="Nenhum aluno encontrado"
            description="Nenhum registro corresponde ao filtro informado."
          />
        ) : (
          <EmptyState
            title="Nenhum aluno cadastrado"
            description="Adicione alunos manualmente ou importe uma planilha do Excel."
            actionLabel="Novo Aluno"
            onAction={() => handleOpenModal()}
          />
        )}
      </Card>

      {/* MODAL DE CADASTRO/EDIÇÃO DE ALUNO */}
      <Modal
        isOpen={modalOpen}
        onClose={() => !isSaving && setModalOpen(false)}
        title={currentStudent ? 'Editar Aluno' : 'Nova Matrícula'}
        size="lg"
      >
        <form
          id="student-form"
          autoComplete="off"
          onSubmit={handleSubmit}
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
            gap: '1rem'
          }}
        >
          <div style={{ gridColumn: '1 / -1' }}>
            <Input
              label="Nome Completo do Aluno"
              autoComplete="off"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              required
            />
          </div>

          <Input
            label="Nº de Matrícula"
            autoComplete="off"
            value={formData.enrollment}
            onChange={(e) => setFormData({ ...formData, enrollment: e.target.value })}
            required
          />

          <Input
            label="CPF do Aluno (Opcional)"
            autoComplete="off"
            value={formData.cpf}
            onChange={(e) => setFormData({ ...formData, cpf: formatCpfInput(e.target.value) })}
            placeholder="000.000.000-00"
          />

          <Input
            label="Data de Nascimento"
            type="date"
            autoComplete="off"
            value={formData.birthDate}
            onChange={(e) => setFormData({ ...formData, birthDate: e.target.value })}
            required
          />

          <Select
            label="Turma"
            options={classOptions}
            value={formData.classId}
            onChange={(e) => setFormData({ ...formData, classId: e.target.value })}
          />

          <div style={{ gridColumn: '1 / -1' }}>
            <Input
              label="Nome Completo da Mãe (Usado no Primeiro Acesso do Aluno)"
              autoComplete="off"
              value={formData.motherName}
              onChange={(e) => setFormData({ ...formData, motherName: e.target.value })}
              placeholder="Nome completo sem abreviações"
              required
            />
          </div>

          <Select
            label="Turno"
            options={shiftOptions}
            value={formData.shift}
            onChange={(e) => setFormData({ ...formData, shift: e.target.value })}
            required
          />

          {!currentStudent ? (
            <div>
              <Input
                label="E-mail de Login (Opcional)"
                type="email"
                autoComplete="off"
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                placeholder="Vazio = matricula@aluno.matrix.com"
              />
            </div>
          ) : (
            <Select
              label="Status"
              options={statusOptions}
              value={formData.status}
              onChange={(e) => setFormData({ ...formData, status: e.target.value })}
              required
            />
          )}
        </form>
        <div
          style={{
            display: 'flex',
            justifyContent: 'flex-end',
            gap: '1rem',
            marginTop: '2rem',
            flexWrap: 'wrap'
          }}
        >
          <Button variant="secondary" disabled={isSaving} onClick={() => setModalOpen(false)}>
            Cancelar
          </Button>
          <Button type="submit" form="student-form" loading={isSaving}>
            Salvar Matrícula
          </Button>
        </div>
      </Modal>

      {/* MODAL DE CREDENCIAIS DO ALUNO */}
      <Modal
        isOpen={!!credentialsModal}
        onClose={() => {
          setCredentialsModal(null);
          setCopiedField('');
        }}
        title="Credenciais do Portal do Aluno"
      >
        <div style={{ textAlign: 'center', padding: '0.5rem 0' }}>
          <div
            style={{
              display: 'inline-flex',
              backgroundColor: 'var(--success-50)',
              padding: '0.9rem',
              borderRadius: '50%',
              marginBottom: '1rem'
            }}
          >
            <Key size={30} color="var(--success-600)" />
          </div>
          <h3 style={{ margin: '0 0 0.35rem 0', color: 'var(--gray-900)' }}>
            {credentialsModal?.studentName}
          </h3>
          <p
            style={{
              color: 'var(--gray-600)',
              margin: '0 0 1.25rem 0',
              fontSize: '0.85rem',
              lineHeight: '1.45'
            }}
          >
            O aluno pode entrar direto com os dados abaixo ou clicar em{' '}
            <strong>Primeiro Acesso</strong> na tela de login informando matrícula/CPF, data de
            nascimento e nome da mãe.
          </p>

          <div
            style={{
              backgroundColor: 'var(--gray-50)',
              border: '1px dashed var(--gray-300)',
              borderRadius: 'var(--radius-md)',
              padding: '1.15rem',
              textAlign: 'left',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.9rem'
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '0.5rem'
              }}
            >
              <div style={{ minWidth: 0 }}>
                <span
                  style={{
                    fontSize: '0.7rem',
                    fontWeight: 'bold',
                    color: 'var(--gray-500)',
                    textTransform: 'uppercase'
                  }}
                >
                  E-mail de Login
                </span>
                <div
                  style={{
                    fontSize: '0.98rem',
                    fontWeight: 'bold',
                    color: 'var(--primary-700)',
                    wordBreak: 'break-all'
                  }}
                >
                  {credentialsModal?.generatedEmail}
                </div>
              </div>
              <Button
                size="sm"
                variant="secondary"
                icon={copiedField === 'email' ? Check : Copy}
                onClick={() => handleCopyText(credentialsModal?.generatedEmail, 'email')}
              >
                {copiedField === 'email' ? 'Copiado' : 'Copiar'}
              </Button>
            </div>

            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '0.5rem'
              }}
            >
              <div>
                <span
                  style={{
                    fontSize: '0.7rem',
                    fontWeight: 'bold',
                    color: 'var(--gray-500)',
                    textTransform: 'uppercase'
                  }}
                >
                  Senha de Acesso
                </span>
                {credentialsModal?.isInitialPassword ? (
                  <div
                    style={{
                      fontSize: '0.98rem',
                      fontWeight: 'bold',
                      color: 'var(--primary-700)'
                    }}
                  >
                    {credentialsModal?.defaultPassword}
                  </div>
                ) : (
                  <div
                    style={{
                      fontSize: '0.875rem',
                      fontWeight: '500',
                      color: 'var(--gray-600)'
                    }}
                  >
                    Senha pessoal já definida pelo aluno
                  </div>
                )}
              </div>
              {credentialsModal?.isInitialPassword && (
                <Button
                  size="sm"
                  variant="secondary"
                  icon={copiedField === 'pass' ? Check : Copy}
                  onClick={() => handleCopyText(credentialsModal?.defaultPassword, 'pass')}
                >
                  {copiedField === 'pass' ? 'Copiado' : 'Copiar'}
                </Button>
              )}
            </div>
          </div>

          <div style={{ marginTop: '1.5rem' }}>
            <Button
              block
              onClick={() => {
                setCredentialsModal(null);
                setCopiedField('');
              }}
            >
              Concluir
            </Button>
          </div>
        </div>
      </Modal>

      {/* MODAL DE IMPORTAÇÃO DE PLANILHA */}
      <Modal
        isOpen={importModalOpen}
        onClose={() => !isImporting && handleCloseImportModal()}
        title="Importar Alunos"
      >
        <form
          id="import-form"
          onSubmit={handleImport}
          style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}
        >
          <div
            style={{
              backgroundColor: 'var(--primary-50)',
              padding: '1rem',
              borderRadius: 'var(--radius-md)'
            }}
          >
            <p
              style={{
                margin: 0,
                fontSize: '0.875rem',
                color: 'var(--primary-700)',
                lineHeight: '1.5'
              }}
            >
              Envie um arquivo <strong>.xlsx</strong> ou <strong>.xls</strong> (máx. 5 MB) com as
              colunas: <strong>Nome, Matrícula, Turno</strong> e, opcionalmente,{' '}
              <strong>CPF, Nome da Mãe, Data de Nascimento</strong> (para liberar o
              autoatendimento no Primeiro Acesso).
            </p>
          </div>
          <div>
            <label
              style={{
                display: 'block',
                marginBottom: '0.5rem',
                fontWeight: '500',
                fontSize: '0.875rem'
              }}
            >
              Selecione o arquivo Excel
            </label>
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx, .xls"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
              required
              style={{
                width: '100%',
                padding: '0.5rem',
                border: '1px solid var(--gray-300)',
                borderRadius: 'var(--radius-md)'
              }}
            />
          </div>
        </form>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '1rem', marginTop: '2rem' }}>
          <Button variant="secondary" disabled={isImporting} onClick={handleCloseImportModal}>
            Cancelar
          </Button>
          <Button type="submit" form="import-form" loading={isImporting} icon={Upload}>
            Iniciar Importação
          </Button>
        </div>
      </Modal>

      {/* MODAL DE REGISTRAR OCORRÊNCIA */}
      <Modal
        isOpen={occurrenceModalOpen}
        onClose={() => !isSavingOccurrence && setOccurrenceModalOpen(false)}
        title="Registrar Ocorrência"
      >
        <form
          id="occurrence-form"
          autoComplete="off"
          onSubmit={handleSaveOccurrence}
          style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}
        >
          <p style={{ margin: 0, color: 'var(--text-secondary)' }}>
            Aluno: <strong>{currentStudent?.name}</strong> ({currentStudent?.enrollment})
          </p>
          <Select
            label="Tipo de Ocorrência"
            options={occurrenceTypeOptions}
            value={occurrenceData.type}
            onChange={(e) => setOccurrenceData({ ...occurrenceData, type: e.target.value })}
            required
          />
          <Input
            label="Assunto / Título"
            autoComplete="off"
            placeholder="Ex: Agressão no pátio, Encaminhamento Médico..."
            value={occurrenceData.title}
            onChange={(e) => setOccurrenceData({ ...occurrenceData, title: e.target.value })}
            required
          />
          <Input
            label="Data da Ocorrência"
            type="date"
            value={occurrenceData.date}
            onChange={(e) => setOccurrenceData({ ...occurrenceData, date: e.target.value })}
            required
          />
          <div>
            <label
              style={{
                display: 'block',
                marginBottom: '0.25rem',
                fontWeight: '500',
                fontSize: '0.875rem'
              }}
            >
              Descrição Detalhada
            </label>
            <textarea
              rows={4}
              required
              value={occurrenceData.description}
              onChange={(e) => setOccurrenceData({ ...occurrenceData, description: e.target.value })}
              style={{
                width: '100%',
                padding: '0.75rem',
                borderRadius: 'var(--radius-md)',
                border: '1px solid var(--gray-300)',
                fontFamily: 'inherit',
                resize: 'vertical'
              }}
              placeholder="Descreva detalhadamente o que aconteceu..."
            />
          </div>
        </form>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '1rem', marginTop: '2rem' }}>
          <Button
            variant="secondary"
            disabled={isSavingOccurrence}
            onClick={() => setOccurrenceModalOpen(false)}
          >
            Cancelar
          </Button>
          <Button
            type="submit"
            form="occurrence-form"
            loading={isSavingOccurrence}
            icon={AlertCircle}
          >
            Salvar
          </Button>
        </div>
      </Modal>

      {/* MODAL: HISTÓRICO DE OCORRÊNCIAS (TIMELINE) */}
      <Modal
        isOpen={historyModalOpen}
        onClose={handleCloseHistory}
        title={`Histórico: ${currentStudent?.name || ''}`}
        size="lg"
      >
        {loadingHistory ? (
          <Loading text="Carregando histórico do aluno..." />
        ) : studentHistory.length > 0 ? (
          <div className="timeline">
            {studentHistory.map((occ) => (
              <div key={occ.id} className="timeline-item">
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'flex-start',
                    marginBottom: '0.5rem'
                  }}
                >
                  <h4 style={{ margin: 0, fontSize: '1rem', color: 'var(--gray-900)' }}>
                    {occ.title}
                  </h4>
                  {getOccurrenceBadge(occ.type)}
                </div>
                <div
                  style={{ fontSize: '0.75rem', color: 'var(--gray-500)', marginBottom: '0.5rem' }}
                >
                  {formatDateUTC(occ.date)} • Registrado por:{' '}
                  {occ.registeredBy?.name || 'Sistema'}
                </div>
                <p
                  style={{
                    margin: 0,
                    fontSize: '0.875rem',
                    color: 'var(--gray-700)',
                    backgroundColor: 'var(--gray-50)',
                    padding: '0.75rem',
                    borderRadius: 'var(--radius-md)'
                  }}
                >
                  {occ.description}
                </p>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState
            title="Histórico Limpo"
            description="Este aluno não possui ocorrências comportamentais ou médicas registradas."
          />
        )}
      </Modal>

      <ConfirmDialog
        isOpen={deleteConfirmOpen}
        onClose={() => !isDeleting && setDeleteConfirmOpen(false)}
        onConfirm={handleDelete}
        loading={isDeleting}
        title="Excluir Aluno"
        description={`Tem certeza que deseja excluir o aluno ${currentStudent?.name}? Esta ação não pode ser desfeita e exigirá a remoção de notas atreladas primeiro.`}
      />
    </div>
  );
}