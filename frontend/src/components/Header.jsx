import { Menu } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import Badge from './Badge';

const SUBSCRIPTION_BADGES = {
  TRIAL: { variant: 'warning', label: 'Período de teste' },
  PAST_DUE: { variant: 'danger', label: 'Inadimplente' },
  CANCELED: { variant: 'danger', label: 'Cancelado' },
  EXPIRED: { variant: 'neutral', label: 'Expirado' }
};

export default function Header({ onMenuClick, breadcrumb }) {
  const { user, subscription } = useAuth();

  const getSubscriptionBadge = () => {
    if (user?.role !== 'ADMIN' || !subscription) return null;
    if (subscription.status === 'ACTIVE') return null;

    const badge = SUBSCRIPTION_BADGES[subscription.status];
    if (!badge) return null;

    return <Badge variant={badge.variant}>{badge.label}</Badge>;
  };

  return (
    <header className="header">
      <div className="header__left">
        <button
          type="button"
          className="header__menu-btn"
          onClick={onMenuClick}
          aria-label="Abrir menu de navegação"
        >
          <Menu size={20} />
        </button>
        {breadcrumb && (
          <span className="header__breadcrumb">{breadcrumb}</span>
        )}
      </div>
      <div className="header__right">
        {getSubscriptionBadge()}
      </div>
    </header>
  );
}