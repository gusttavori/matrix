import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import Loading from '../components/Loading';

const ROLE_DASHBOARDS = {
  SUPER_ADMIN: '/admin',
  NETWORK_ADMIN: '/rede',
  ADMIN: '/admin',
  SECRETARY: '/admin',
  TEACHER: '/professor',
  STUDENT: '/aluno'
};

export default function ProtectedRoute({ children, allowedRoles = [] }) {
  const { isAuthenticated, user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return <Loading text="Verificando autenticação..." />;
  }

  if (!isAuthenticated || !user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (user.forcePasswordChange && location.pathname !== '/primeiro-acesso') {
    return <Navigate to="/primeiro-acesso" replace />;
  }

  const hasPermission =
    allowedRoles.length === 0 ||
    allowedRoles.includes(user.role) ||
    (user.role === 'SUPER_ADMIN' && allowedRoles.includes('ADMIN'));

  if (!hasPermission) {
    return <Navigate to={ROLE_DASHBOARDS[user.role] || '/login'} replace />;
  }

  return children;
}