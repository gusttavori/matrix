import { NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { LogOut } from 'lucide-react';
import logoMatrixBranco from '../assets/MATRIX.png';

const ROLE_LABELS = {
  SUPER_ADMIN: 'Super Admin',
  ADMIN: 'Administrador',
  SECRETARY: 'Secretaria',
  NETWORK_ADMIN: 'Gestor da Rede',
  TEACHER: 'Professor',
  STUDENT: 'Aluno'
};

export default function Sidebar({ links = [], sectionLabel = '' }) {
  const { user, institution, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  const getInitials = (name) => {
    if (!name || typeof name !== 'string') return '?';
    const parts = name.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return '?';
    return parts
      .map((part) => part[0])
      .slice(0, 2)
      .join('')
      .toUpperCase();
  };

  const getContextSubtitle = () => {
    if (institution?.tradeName || institution?.name) {
      return institution.tradeName || institution.name;
    }
    if (user?.role === 'SUPER_ADMIN') return 'Administração SaaS';
    if (user?.role === 'NETWORK_ADMIN') return 'Gestão da Rede de Ensino';
    return '';
  };

  return (
    <aside className="sidebar">
      <div
        className="sidebar__brand"
        style={{
          flexDirection: 'column',
          alignItems: 'center',
          textAlign: 'center',
          padding: '1.25rem 1rem',
          gap: '0.25rem'
        }}
      >
        <img
          src={logoMatrixBranco}
          alt="Educação Matrix"
          style={{
            maxHeight: '36px',
            width: 'auto',
            objectFit: 'contain',
            filter: 'brightness(0) invert(1)'
          }}
        />
        <div className="sidebar__brand-sub" style={{ fontSize: '0.75rem' }}>
          {getContextSubtitle()}
        </div>
      </div>

      <nav className="sidebar__nav" aria-label="Navegação principal">
        {sectionLabel && (
          <div className="sidebar__section-label">{sectionLabel}</div>
        )}
        {links.map((link, i) => {
          if (link.section) {
            return (
              <div key={`section-${link.section}-${i}`} className="sidebar__section-label">
                {link.section}
              </div>
            );
          }
          const Icon = link.icon;
          return (
            <NavLink
              key={link.to}
              to={link.to}
              end={link.exact}
              className={({ isActive }) =>
                `sidebar__link ${isActive ? 'sidebar__link--active' : ''}`
              }
            >
              {Icon && <Icon size={20} className="sidebar__link-icon" />}
              {link.label}
            </NavLink>
          );
        })}
      </nav>

      <div className="sidebar__footer">
        <div className="sidebar__user">
          <div className="sidebar__avatar" aria-hidden="true">
            {getInitials(user?.name)}
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="sidebar__user-name truncate">{user?.name}</div>
            <div className="sidebar__user-role">
              {ROLE_LABELS[user?.role] || user?.role || ''}
            </div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            title="Sair do Sistema"
            aria-label="Sair do Sistema"
            style={{
              background: 'transparent',
              border: 'none',
              padding: '0.375rem',
              marginRight: '-0.25rem',
              borderRadius: '0.375rem',
              color: 'var(--gray-400)',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0
            }}
          >
            <LogOut size={18} />
          </button>
        </div>
      </div>
    </aside>
  );
}