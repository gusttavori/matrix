import { useState } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import Button from '../components/Button';
import Input from '../components/Input';
import { LogIn, GraduationCap, School, UserCheck, ArrowRight } from 'lucide-react';

const ROLE_DASHBOARDS = {
  SUPER_ADMIN: '/admin',
  NETWORK_ADMIN: '/rede',
  ADMIN: '/admin',
  SECRETARY: '/admin',
  TEACHER: '/professor',
  STUDENT: '/aluno'
};

const ROLE_ALLOWED_PREFIXES = {
  SUPER_ADMIN: ['/admin'],
  NETWORK_ADMIN: ['/rede'],
  ADMIN: ['/admin'],
  SECRETARY: ['/admin'],
  TEACHER: ['/professor'],
  STUDENT: ['/aluno']
};

export default function LoginPage() {
  const [profileTab, setProfileTab] = useState('SCHOOL'); // 'SCHOOL' | 'STUDENT'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const { login } = useAuth();
  const { error } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const handleTabSwitch = (nextTab) => {
    if (nextTab === profileTab) return;
    setProfileTab(nextTab);
    setPassword('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const cleanIdentifier = email.trim();

    if (!cleanIdentifier || !password) {
      error('Preencha a identificação e a senha.');
      return;
    }

    setIsLoading(true);
    try {
      const authenticatedUser = await login(cleanIdentifier, password);

      if (authenticatedUser.forcePasswordChange) {
        navigate('/primeiro-acesso', { replace: true });
        return;
      }

      const defaultDashboard = ROLE_DASHBOARDS[authenticatedUser.role] || '/dashboard';
      const requestedPath = location.state?.from?.pathname;
      const allowedPrefixes = ROLE_ALLOWED_PREFIXES[authenticatedUser.role] || [];

      const canReturnToRequested =
        requestedPath &&
        allowedPrefixes.some((prefix) => requestedPath.startsWith(prefix));

      navigate(canReturnToRequested ? requestedPath : defaultDashboard, { replace: true });
    } catch (err) {
      error(err.message || 'Erro ao realizar login.');
    } finally {
      setIsLoading(false);
    }
  };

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
          maxWidth: '450px',
          padding: '2.25rem',
          margin: '0 auto'
        }}
      >
        <div style={{ textAlign: 'center', marginBottom: '1.5rem' }}>
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '0.875rem' }}>
            <div style={{ backgroundColor: 'var(--primary-100)', padding: '0.875rem', borderRadius: '50%' }}>
              <GraduationCap size={36} color="var(--primary-600)" />
            </div>
          </div>
          <h1 style={{ fontSize: '1.5rem', marginBottom: '0.35rem' }}>Educação Matrix</h1>
          <p className="text-secondary" style={{ fontSize: '0.9rem' }}>
            Selecione seu perfil para acessar o portal
          </p>
        </div>

        {/* Seletor de Perfil: Escola vs Aluno */}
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
            onClick={() => handleTabSwitch('SCHOOL')}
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
              transition: 'all 0.2s ease',
              backgroundColor: profileTab === 'SCHOOL' ? '#ffffff' : 'transparent',
              color: profileTab === 'SCHOOL' ? 'var(--primary-600)' : 'var(--gray-600, #475569)',
              boxShadow: profileTab === 'SCHOOL' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none'
            }}
          >
            <School size={16} />
            Escola
          </button>

          <button
            type="button"
            onClick={() => handleTabSwitch('STUDENT')}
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
              transition: 'all 0.2s ease',
              backgroundColor: profileTab === 'STUDENT' ? '#ffffff' : 'transparent',
              color: profileTab === 'STUDENT' ? 'var(--primary-600)' : 'var(--gray-600, #475569)',
              boxShadow: profileTab === 'STUDENT' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none'
            }}
          >
            <UserCheck size={16} />
            Aluno
          </button>
        </div>

        {/* Destaque de Primeiro Acesso quando a aba Aluno está selecionada */}
        {profileTab === 'STUDENT' && (
          <div
            style={{
              backgroundColor: 'var(--primary-50, #eff6ff)',
              border: '1px solid var(--primary-200, #bfdbfe)',
              borderRadius: '0.625rem',
              padding: '0.875rem 1rem',
              marginBottom: '1.25rem',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.5rem'
            }}
          >
            <div style={{ fontSize: '0.825rem', color: 'var(--gray-800, #1e293b)', lineHeight: '1.4' }}>
              <strong>Primeiro acesso ou não sabe seu e-mail?</strong>
              <br />
              Valide seus dados pessoais para descobrir seu login escolar e criar sua senha.
            </div>
            <Link
              to="/primeiro-acesso?perfil=aluno"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem',
                fontSize: '0.825rem',
                fontWeight: '700',
                color: 'var(--primary-600)',
                textDecoration: 'none'
              }}
            >
              Ativar acesso do aluno agora <ArrowRight size={14} />
            </Link>
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
          <Input
            label={profileTab === 'STUDENT' ? 'E-mail Escolar ou Matrícula' : 'E-mail Institucional'}
            type="text"
            autoComplete={profileTab === 'STUDENT' ? 'username' : 'email'}
            autoCapitalize="none"
            spellCheck={false}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder={
              profileTab === 'STUDENT'
                ? 'matricula@aluno.matrix.com ou código da matrícula'
                : 'gestor@escola.com.br'
            }
            required
          />
          <Input
            label="Senha"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            required
          />

          <Button
            type="submit"
            block
            icon={LogIn}
            loading={isLoading}
            style={{ marginTop: '0.35rem' }}
          >
            {profileTab === 'STUDENT' ? 'Entrar no Portal do Aluno' : 'Entrar no Sistema'}
          </Button>
        </form>

        <div
          style={{
            textAlign: 'center',
            marginTop: '1.75rem',
            paddingTop: '1.25rem',
            borderTop: '1px solid var(--gray-200, #e2e8f0)',
            fontSize: '0.85rem',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.6rem'
          }}
        >
          <p className="text-secondary" style={{ margin: 0 }}>
            É seu primeiro acesso?{' '}
            <Link
              to={profileTab === 'STUDENT' ? '/primeiro-acesso?perfil=aluno' : '/primeiro-acesso?perfil=escola'}
              style={{ color: 'var(--primary-600)', fontWeight: 'bold', textDecoration: 'none' }}
            >
              Validar dados e criar senha
            </Link>
          </p>

          {profileTab === 'SCHOOL' && (
            <p className="text-secondary" style={{ margin: 0 }}>
              Sua instituição ainda não tem conta?{' '}
              <Link to="/planos" style={{ color: 'var(--primary-600)', fontWeight: 'bold', textDecoration: 'none' }}>
                Veja nossos planos
              </Link>
            </p>
          )}
        </div>
      </div>
    </div>
  );
}