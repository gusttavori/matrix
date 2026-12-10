import { useState, useEffect } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import api from '../services/api';
import Button from '../components/Button';
import Input from '../components/Input';
import { Building, User, CreditCard } from 'lucide-react';

function formatCNPJ(value) {
  const digits = String(value || '').replace(/\D/g, '').slice(0, 14);
  return digits
    .replace(/^(\d{2})(\d)/, '$1.$2')
    .replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3')
    .replace(/\.(\d{3})(\d)/, '.$1/$2')
    .replace(/(\d{4})(\d)/, '$1-$2');
}

function formatPhone(value) {
  const digits = String(value || '').replace(/\D/g, '').slice(0, 11);
  if (digits.length <= 10) {
    return digits
      .replace(/^(\d{2})(\d)/, '($1) $2')
      .replace(/(\d{4})(\d)/, '$1-$2');
  }
  return digits
    .replace(/^(\d{2})(\d)/, '($1) $2')
    .replace(/(\d{5})(\d)/, '$1-$2');
}

export default function RegisterPage() {
  const [searchParams] = useSearchParams();
  const preSelectedPlan = searchParams.get('planId');

  const [step, setStep] = useState(1);
  const [isLoading, setIsLoading] = useState(false);
  const [plans, setPlans] = useState([]);

  const { register } = useAuth();
  const { error, success } = useToast();
  const navigate = useNavigate();

  const [formData, setFormData] = useState({
    institutionName: '',
    tradeName: '',
    document: '',
    phone: '',
    adminName: '',
    email: '',
    password: '',
    confirmPassword: '',
    planId: preSelectedPlan || ''
  });

  useEffect(() => {
    let isMounted = true;

    async function loadPlans() {
      try {
        const res = await api.get('/api/plans');
        if (isMounted && res.data?.success && Array.isArray(res.data.data)) {
          setPlans(res.data.data);
          if (res.data.data.length > 0) {
            setFormData((prev) => ({
              ...prev,
              planId: prev.planId || String(res.data.data[0].id)
            }));
          }
        }
      } catch {
        if (isMounted) {
          error('Erro ao carregar planos.');
        }
      }
    }

    loadPlans();
    return () => {
      isMounted = false;
    };
  }, [error]);

  const handleChange = (e) => {
    const { id, value } = e.target;
    let formattedValue = value;

    if (id === 'document') {
      formattedValue = formatCNPJ(value);
    } else if (id === 'phone') {
      formattedValue = formatPhone(value);
    }

    setFormData((prev) => ({ ...prev, [id]: formattedValue }));
  };

  const nextStep = () => {
    if (step === 1) {
      if (formData.institutionName.trim().length < 3 || formData.tradeName.trim().length < 2) {
        error('Preencha corretamente a Razão Social e o Nome Fantasia da instituição.');
        return;
      }
      const cnpjDigits = formData.document.replace(/\D/g, '');
      if (cnpjDigits.length > 0 && cnpjDigits.length !== 14) {
        error('O CNPJ informado deve conter 14 dígitos.');
        return;
      }
    } else if (step === 2) {
      if (formData.adminName.trim().length < 3 || !formData.email.trim() || !formData.password) {
        error('Preencha todos os dados do administrador.');
        return;
      }
      if (!formData.email.includes('@')) {
        error('Informe um e-mail válido.');
        return;
      }
      if (formData.password !== formData.confirmPassword) {
        error('As senhas não coincidem.');
        return;
      }
      if (formData.password.length < 6) {
        error('A senha deve ter no mínimo 6 caracteres.');
        return;
      }
    }
    setStep((s) => s + 1);
  };

  const prevStep = () => setStep((s) => s - 1);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const parsedPlanId = parseInt(formData.planId, 10);

    if (!Number.isInteger(parsedPlanId) || parsedPlanId <= 0) {
      error('Selecione um plano válido.');
      return;
    }

    setIsLoading(true);
    try {
      const dataToSubmit = {
        institutionName: formData.institutionName.trim(),
        tradeName: formData.tradeName.trim(),
        document: formData.document.trim(),
        phone: formData.phone.trim(),
        adminName: formData.adminName.trim(),
        email: formData.email.trim().toLowerCase(),
        password: formData.password,
        planId: parsedPlanId
      };

      await register(dataToSubmit);
      success('Instituição cadastrada com sucesso! Bem-vindo.');
      navigate('/admin', { replace: true });
    } catch (err) {
      error(err.message || 'Erro ao realizar cadastro.');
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
        padding: '2rem 1rem'
      }}
    >
      <div
        className="card"
        style={{
          width: '100%',
          maxWidth: '600px',
          padding: '2.5rem',
          margin: '0 auto'
        }}
      >
        <div style={{ textAlign: 'center', marginBottom: '2rem' }}>
          <h1 style={{ fontSize: '1.5rem', marginBottom: '0.5rem' }}>Crie sua conta</h1>
          <p className="text-secondary">Cadastre sua instituição no Educação Matrix</p>
        </div>

        {/* Progresso */}
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '2rem', position: 'relative' }}>
          <div style={{ position: 'absolute', top: '50%', left: 0, right: 0, height: '2px', backgroundColor: 'var(--gray-200)', zIndex: 1, transform: 'translateY(-50%)' }}>
            <div style={{ height: '100%', backgroundColor: 'var(--primary-500)', width: step === 1 ? '0%' : step === 2 ? '50%' : '100%', transition: 'width 0.3s ease' }}></div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', zIndex: 2, gap: '0.5rem' }}>
            <div style={{ width: '32px', height: '32px', borderRadius: '50%', backgroundColor: step >= 1 ? 'var(--primary-500)' : 'var(--gray-200)', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 'bold' }}>
              <Building size={16} />
            </div>
            <span style={{ fontSize: '0.75rem', fontWeight: step >= 1 ? 'bold' : 'normal', color: step >= 1 ? 'var(--primary-600)' : 'var(--text-tertiary)' }}>Instituição</span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', zIndex: 2, gap: '0.5rem' }}>
            <div style={{ width: '32px', height: '32px', borderRadius: '50%', backgroundColor: step >= 2 ? 'var(--primary-500)' : 'var(--gray-200)', color: step >= 2 ? 'white' : 'var(--text-tertiary)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 'bold', transition: 'all 0.3s ease' }}>
              <User size={16} />
            </div>
            <span style={{ fontSize: '0.75rem', fontWeight: step >= 2 ? 'bold' : 'normal', color: step >= 2 ? 'var(--primary-600)' : 'var(--text-tertiary)' }}>Administrador</span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', zIndex: 2, gap: '0.5rem' }}>
            <div style={{ width: '32px', height: '32px', borderRadius: '50%', backgroundColor: step >= 3 ? 'var(--primary-500)' : 'var(--gray-200)', color: step >= 3 ? 'white' : 'var(--text-tertiary)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 'bold', transition: 'all 0.3s ease' }}>
              <CreditCard size={16} />
            </div>
            <span style={{ fontSize: '0.75rem', fontWeight: step >= 3 ? 'bold' : 'normal', color: step >= 3 ? 'var(--primary-600)' : 'var(--text-tertiary)' }}>Plano</span>
          </div>
        </div>

        <form onSubmit={step === 3 ? handleSubmit : (e) => { e.preventDefault(); nextStep(); }}>
          {step === 1 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              <Input
                id="institutionName"
                label="Razão Social"
                autoComplete="organization"
                value={formData.institutionName}
                onChange={handleChange}
                required
              />
              <Input
                id="tradeName"
                label="Nome Fantasia"
                value={formData.tradeName}
                onChange={handleChange}
                required
              />
              <Input
                id="document"
                label="CNPJ"
                value={formData.document}
                onChange={handleChange}
                placeholder="00.000.000/0001-00"
              />
              <Input
                id="phone"
                label="Telefone"
                type="tel"
                autoComplete="tel"
                value={formData.phone}
                onChange={handleChange}
                placeholder="(00) 00000-0000"
              />
            </div>
          )}

          {step === 2 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              <Input
                id="adminName"
                label="Nome do Administrador"
                autoComplete="name"
                value={formData.adminName}
                onChange={handleChange}
                required
              />
              <Input
                id="email"
                type="email"
                label="E-mail"
                autoComplete="email"
                value={formData.email}
                onChange={handleChange}
                required
                hint="Este será o login do administrador"
              />
              <Input
                id="password"
                type="password"
                label="Senha"
                autoComplete="new-password"
                value={formData.password}
                onChange={handleChange}
                required
                hint="Mínimo de 6 caracteres"
              />
              <Input
                id="confirmPassword"
                type="password"
                label="Confirmar Senha"
                autoComplete="new-password"
                value={formData.confirmPassword}
                onChange={handleChange}
                required
              />
            </div>
          )}

          {step === 3 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
              <p className="text-secondary" style={{ textAlign: 'center' }}>
                Escolha o plano ideal. Todos incluem 14 dias grátis.
              </p>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                {plans.map((plan) => (
                  <label
                    key={plan.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '1rem',
                      padding: '1rem',
                      border: formData.planId === String(plan.id) ? '2px solid var(--primary-500)' : '1px solid var(--border-color)',
                      borderRadius: 'var(--radius-md)',
                      cursor: 'pointer',
                      backgroundColor: formData.planId === String(plan.id) ? 'var(--primary-50)' : 'transparent',
                      transition: 'all 0.2s ease'
                    }}
                  >
                    <input
                      type="radio"
                      id="planId"
                      value={plan.id}
                      checked={formData.planId === String(plan.id)}
                      onChange={handleChange}
                      style={{ width: '20px', height: '20px', cursor: 'pointer' }}
                    />
                    <div style={{ flex: 1 }}>
                      <div style={{ fontWeight: 'bold', fontSize: '1.1rem', color: 'var(--text-color)' }}>{plan.name}</div>
                      <div className="text-secondary" style={{ fontSize: '0.875rem' }}>
                        Até {plan.studentLimit} alunos
                      </div>
                    </div>
                    <div style={{ fontWeight: 'bold', fontSize: '1.25rem', color: 'var(--primary-600)' }}>
                      R$ {Number(plan.price).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                      <span style={{ fontSize: '0.875rem', fontWeight: 'normal', color: 'var(--text-secondary)' }}>/mês</span>
                    </div>
                  </label>
                ))}
              </div>

              <p className="text-secondary" style={{ fontSize: '0.78rem', textAlign: 'center', margin: 0, lineHeight: '1.4' }}>
                Ao finalizar o cadastro, você declara estar ciente de que os dados institucionais e escolares são tratados em conformidade com a Lei Geral de Proteção de Dados (LGPD).
              </p>
            </div>
          )}

          <div style={{ display: 'flex', gap: '1rem', marginTop: '2.5rem' }}>
            {step > 1 && (
              <Button type="button" variant="secondary" onClick={prevStep} style={{ flex: 1 }}>
                Voltar
              </Button>
            )}
            <Button type="submit" variant="primary" style={{ flex: step === 1 ? '1' : '2' }} loading={isLoading}>
              {step === 3 ? 'Finalizar Cadastro' : 'Continuar'}
            </Button>
          </div>
        </form>

        <div style={{ textAlign: 'center', marginTop: '2rem', fontSize: '0.875rem' }}>
          <p className="text-secondary">
            Já possui uma conta?{' '}
            <Link to="/login" style={{ color: 'var(--primary-600)', fontWeight: 'bold', textDecoration: 'none' }}>
              Fazer login
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}