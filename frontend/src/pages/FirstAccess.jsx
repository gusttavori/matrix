import { useState } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import api from '../services/api';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import Button from '../components/Button';
import Input from '../components/Input';
import {
  KeyRound,
  GraduationCap,
  School,
  UserCheck,
  ShieldCheck,
  Copy,
  Check,
  ArrowLeft,
  Mail
} from 'lucide-react';

export default function FirstAccess() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user, login, updateUser, refreshSession } = useAuth();
  const { success, error } = useToast();

  // Se o usuário já está autenticado com senha provisória (forcePasswordChange), vai direto para troca obrigatória
  const isForcedPasswordSession = Boolean(user && user.forcePasswordChange);

  const initialTab = searchParams.get('perfil') === 'escola' ? 'SCHOOL' : 'STUDENT';
  const [profileTab, setProfileTab] = useState(initialTab);

  // Estados da Etapa 1 (Verificação de dados do Aluno)
  const [step, setStep] = useState(1); // 1 = Validar dados | 2 = E-mail revelado + Criar senha
  const [identifier, setIdentifier] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [motherName, setMotherName] = useState('');
  const [verifiedData, setVerifiedData] = useState(null);
  const [copied, setCopied] = useState(false);

  // Estados de Senha (usado tanto na Etapa 2 do Aluno quanto na troca obrigatória da Escola)
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const clearSensitiveFields = () => {
    setIdentifier('');
    setBirthDate('');
    setMotherName('');
    setVerifiedData(null);
    setNewPassword('');
    setConfirmPassword('');
    setCopied(false);
  };

  // Fluxo A: Usuário já logado com senha provisória (Escola / Professor / Aluno via matrícula)
  const handleForcedPasswordSubmit = async (e) => {
    e.preventDefault();

    if (newPassword.length < 6) {
      error('A nova senha deve ter no mínimo 6 caracteres.');
      return;
    }
    if (newPassword !== confirmPassword) {
      error('As senhas não coincidem.');
      return;
    }

    setIsLoading(true);
    try {
      await api.post('/api/auth/change-first-password', { newPassword });

      setNewPassword('');
      setConfirmPassword('');
      updateUser({ forcePasswordChange: false });
      await refreshSession();

      success('Senha atualizada com sucesso! Bem-vindo ao Educação Matrix.');
      navigate('/dashboard', { replace: true });
    } catch (err) {
      error(err.response?.data?.message || 'Erro ao atualizar a senha. Tente novamente.');
    } finally {
      setIsLoading(false);
    }
  };

  // Fluxo B - Etapa 1: Validar dados pessoais do Aluno
  const handleVerifyStudent = async (e) => {
    e.preventDefault();

    if (!identifier.trim() || !birthDate || !motherName.trim()) {
      error('Preencha a matrícula (ou CPF), a data de nascimento e o nome completo da mãe.');
      return;
    }

    setIsLoading(true);
    try {
      const res = await api.post('/api/auth/student-first-access/verify', {
        identifier: identifier.trim(),
        birthDate,
        motherName: motherName.trim()
      });

      setVerifiedData(res.data.data);
      setStep(2);
      success('Dados validados! Confira seu e-mail escolar e crie sua senha.');
    } catch (err) {
      error(err.response?.data?.message || 'Não foi possível validar os dados informados.');
    } finally {
      setIsLoading(false);
    }
  };

  // Fluxo B - Etapa 2: Criar senha pessoal e entrar direto no Portal do Aluno
  const handleCompleteStudentAccess = async (e) => {
    e.preventDefault();

    if (!verifiedData?.verificationToken) {
      error('Sessão de verificação expirada. Valide seus dados novamente.');
      setStep(1);
      return;
    }

    if (newPassword.length < 6) {
      error('A senha deve ter no mínimo 6 caracteres.');
      return;
    }
    if (newPassword !== confirmPassword) {
      error('As senhas não coincidem.');
      return;
    }

    setIsLoading(true);
    try {
      await api.post('/api/auth/student-first-access/complete', {
        verificationToken: verifiedData.verificationToken,
        newPassword
      });

      const studentEmail = verifiedData.email;
      const chosenPassword = newPassword;

      clearSensitiveFields();
      await login(studentEmail, chosenPassword);

      success('Acesso ativado com sucesso! Bem-vindo ao Portal do Aluno.');
      navigate('/aluno', { replace: true });
    } catch (err) {
      const status = err.response?.status;
      if (status === 401 || status === 403) {
        setStep(1);
        setVerifiedData(null);
      }
      error(err.response?.data?.message || 'Erro ao concluir o primeiro acesso.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleCopyEmail = async () => {
    if (!verifiedData?.email) return;
    try {
      await navigator.clipboard.writeText(verifiedData.email);
      setCopied(true);
      success('E-mail copiado para a área de transferência!');
      setTimeout(() => setCopied(false), 2500);
    } catch {
      error('Não foi possível copiar o e-mail automaticamente.');
    }
  };

  // ==================== TELA 1: TROCA OBRIGATÓRIA (USUÁRIO JÁ AUTENTICADO) ====================
  if (isForcedPasswordSession) {
    return (
      <div
        className="auth-container"
        style={{
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: 'var(--bg-secondary)',
          padding: '1rem'
        }}
      >
        <div
          className="card"
          style={{
            width: '100%',
            maxWidth: '440px',
            padding: '2.5rem',
            margin: '0 auto'
          }}
        >
          <div style={{ textAlign: 'center', marginBottom: '2rem' }}>
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '1rem' }}>
              <div style={{ backgroundColor: 'var(--primary-100)', padding: '1rem', borderRadius: '50%' }}>
                <GraduationCap size={40} color="var(--primary-600)" />
              </div>
            </div>
            <h1 style={{ fontSize: '1.5rem', marginBottom: '0.5rem' }}>Crie sua nova senha</h1>
            <p className="text-secondary" style={{ fontSize: '0.875rem', lineHeight: '1.4' }}>
              Por segurança, defina uma senha pessoal antes de continuar no Educação Matrix.
            </p>
          </div>

          <form
            onSubmit={handleForcedPasswordSubmit}
            autoComplete="off"
            style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}
          >
            <Input
              label="Nova Senha"
              type="password"
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Mínimo de 6 caracteres"
              required
            />
            <Input
              label="Confirme a Nova Senha"
              type="password"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Repita a senha"
              required
            />

            <Button type="submit" block icon={KeyRound} loading={isLoading} style={{ marginTop: '0.5rem' }}>
              Atualizar Senha e Continuar
            </Button>
          </form>
        </div>
      </div>
    );
  }

  // ==================== TELA 2: AUTOATENDIMENTO (DIVISÃO ALUNO / ESCOLA) ====================
  return (
    <div
      className="auth-container"
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: 'var(--bg-secondary)',
        padding: '1rem'
      }}
    >
      <div
        className="card"
        style={{
          width: '100%',
          maxWidth: '480px',
          padding: '2.25rem',
          margin: '0 auto'
        }}
      >
        <div style={{ marginBottom: '1rem' }}>
          <Link
            to="/login"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.35rem',
              fontSize: '0.85rem',
              color: 'var(--gray-600, #475569)',
              textDecoration: 'none',
              fontWeight: '500'
            }}
          >
            <ArrowLeft size={15} /> Voltar para o Login
          </Link>
        </div>

        <div style={{ textAlign: 'center', marginBottom: '1.5rem' }}>
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '0.875rem' }}>
            <div style={{ backgroundColor: 'var(--primary-100)', padding: '0.875rem', borderRadius: '50%' }}>
              <ShieldCheck size={36} color="var(--primary-600)" />
            </div>
          </div>
          <h1 style={{ fontSize: '1.45rem', marginBottom: '0.35rem' }}>Primeiro Acesso</h1>
          <p className="text-secondary" style={{ fontSize: '0.875rem' }}>
            Escolha o tipo de perfil para liberar seu acesso
          </p>
        </div>

        {/* Divisão Aluno / Escola */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: '0.5rem',
            backgroundColor: 'var(--gray-100, #f1f5f9)',
            padding: '0.35rem',
            borderRadius: '0.625rem',
            marginBottom: '1.5rem'
          }}
        >
          <button
            type="button"
            onClick={() => {
              setProfileTab('STUDENT');
              setStep(1);
              clearSensitiveFields();
            }}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.5rem',
              padding: '0.625rem',
              borderRadius: '0.45rem',
              border: 'none',
              cursor: 'pointer',
              fontWeight: '600',
              fontSize: '0.875rem',
              backgroundColor: profileTab === 'STUDENT' ? '#ffffff' : 'transparent',
              color: profileTab === 'STUDENT' ? 'var(--primary-600)' : 'var(--gray-600, #475569)',
              boxShadow: profileTab === 'STUDENT' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none'
            }}
          >
            <UserCheck size={16} />
            Aluno / Responsável
          </button>

          <button
            type="button"
            onClick={() => {
              setProfileTab('SCHOOL');
              setStep(1);
              clearSensitiveFields();
            }}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.5rem',
              padding: '0.625rem',
              borderRadius: '0.45rem',
              border: 'none',
              cursor: 'pointer',
              fontWeight: '600',
              fontSize: '0.875rem',
              backgroundColor: profileTab === 'SCHOOL' ? '#ffffff' : 'transparent',
              color: profileTab === 'SCHOOL' ? 'var(--primary-600)' : 'var(--gray-600, #475569)',
              boxShadow: profileTab === 'SCHOOL' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none'
            }}
          >
            <School size={16} />
            Escola / Professor
          </button>
        </div>

        {/* CONTEÚDO ABA ESCOLA */}
        {profileTab === 'SCHOOL' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div
              style={{
                backgroundColor: 'var(--gray-50, #f8fafc)',
                border: '1px solid var(--gray-200, #e2e8f0)',
                borderRadius: '0.625rem',
                padding: '1.15rem',
                fontSize: '0.875rem',
                color: 'var(--gray-700, #334155)',
                lineHeight: '1.55'
              }}
            >
              <p style={{ marginTop: 0, fontWeight: '600', color: 'var(--gray-900, #0f172a)' }}>
                Como funciona o primeiro acesso da equipe escolar?
              </p>
              <ul style={{ paddingLeft: '1.2rem', margin: '0.5rem 0 0 0', display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                <li>
                  <strong>Direção / Secretaria:</strong> Utilize o e-mail institucional e a senha provisória enviados na criação da escola.
                </li>
                <li>
                  <strong>Professores:</strong> Solicite seu e-mail cadastrado e senha inicial à secretaria da sua unidade escolar.
                </li>
                <li>
                  No primeiro login, o sistema solicitará automaticamente a definição da sua senha definitiva.
                </li>
              </ul>
            </div>

            <Button block onClick={() => navigate('/login')}>
              Ir para a Tela de Login
            </Button>
          </div>
        )}

        {/* CONTEÚDO ABA ALUNO — ETAPA 1: VALIDAÇÃO DE DADOS PESSOAIS */}
        {profileTab === 'STUDENT' && step === 1 && (
          <form
            onSubmit={handleVerifyStudent}
            autoComplete="off"
            style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem' }}
          >
            <p className="text-secondary" style={{ fontSize: '0.84rem', margin: 0, lineHeight: '1.45' }}>
              Informe seus dados exatamente como constam na ficha da escola para localizar seu cadastro e revelar seu e-mail de acesso.
            </p>

            <Input
              label="Código da Matrícula ou CPF do Aluno"
              type="text"
              autoComplete="off"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="Ex: 2026001 ou 000.000.000-00"
              required
            />

            <Input
              label="Data de Nascimento"
              type="date"
              autoComplete="off"
              value={birthDate}
              onChange={(e) => setBirthDate(e.target.value)}
              required
            />

            <Input
              label="Nome Completo da Mãe"
              type="text"
              autoComplete="off"
              value={motherName}
              onChange={(e) => setMotherName(e.target.value)}
              placeholder="Digite o nome completo da mãe sem abreviações"
              required
            />

            <Button type="submit" block icon={ShieldCheck} loading={isLoading} style={{ marginTop: '0.4rem' }}>
              Validar Dados e Localizar Acesso
            </Button>
          </form>
        )}

        {/* CONTEÚDO ABA ALUNO — ETAPA 2: E-MAIL REVELADO + CADASTRO DE SENHA */}
        {profileTab === 'STUDENT' && step === 2 && verifiedData && (
          <form
            onSubmit={handleCompleteStudentAccess}
            autoComplete="off"
            style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem' }}
          >
            <div
              style={{
                backgroundColor: 'var(--success-50, #f0fdf4)',
                border: '1px solid var(--success-200, #bbf7d0)',
                borderRadius: '0.625rem',
                padding: '1rem'
              }}
            >
              <div style={{ fontSize: '0.75rem', fontWeight: '700', color: 'var(--success-700, #15803d)', textTransform: 'uppercase' }}>
                Cadastro Confirmado
              </div>
              <div style={{ fontSize: '1rem', fontWeight: '700', color: 'var(--gray-900, #0f172a)', marginTop: '0.2rem' }}>
                {verifiedData.studentName}
              </div>
              <div style={{ fontSize: '0.8rem', color: 'var(--gray-600, #475569)' }}>
                {verifiedData.institutionName} • Matrícula: {verifiedData.enrollment}
              </div>

              <div
                style={{
                  marginTop: '0.85rem',
                  padding: '0.75rem',
                  backgroundColor: '#ffffff',
                  border: '1px dashed var(--gray-300, #cbd5e1)',
                  borderRadius: '0.5rem',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '0.5rem'
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: '0.7rem', fontWeight: '700', color: 'var(--gray-500, #64748b)', textTransform: 'uppercase', display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                    <Mail size={12} /> Seu E-mail de Login
                  </div>
                  <div
                    style={{
                      fontSize: '0.95rem',
                      fontWeight: '700',
                      color: 'var(--primary-700, #1d4ed8)',
                      wordBreak: 'break-all'
                    }}
                  >
                    {verifiedData.email}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleCopyEmail}
                  title="Copiar e-mail"
                  style={{
                    border: '1px solid var(--gray-200, #e2e8f0)',
                    backgroundColor: 'var(--gray-50, #f8fafc)',
                    borderRadius: '0.4rem',
                    padding: '0.45rem 0.65rem',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.3rem',
                    fontSize: '0.75rem',
                    fontWeight: '600',
                    color: 'var(--gray-700, #334155)',
                    flexShrink: 0
                  }}
                >
                  {copied ? <Check size={14} color="#16a34a" /> : <Copy size={14} />}
                  {copied ? 'Copiado' : 'Copiar'}
                </button>
              </div>
            </div>

            <Input
              label={verifiedData.alreadyActivated ? 'Definir Nova Senha' : 'Crie sua Senha de Acesso'}
              type="password"
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Mínimo de 6 caracteres"
              required
            />

            <Input
              label="Confirme sua Senha"
              type="password"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Digite a senha novamente"
              required
            />

            <div style={{ display: 'flex', gap: '0.75rem', marginTop: '0.35rem' }}>
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setStep(1);
                  setVerifiedData(null);
                  setNewPassword('');
                  setConfirmPassword('');
                }}
              >
                Voltar
              </Button>
              <Button type="submit" block icon={KeyRound} loading={isLoading}>
                Salvar Senha e Entrar
              </Button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}