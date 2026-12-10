import { useState, useEffect, useMemo } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import Sidebar from '../components/Sidebar';
import Header from '../components/Header';
import { useAuth } from '../hooks/useAuth';
import {
  LayoutDashboard,
  Users,
  GraduationCap,
  BookOpen,
  School,
  Building2,
  BarChart3,
  Settings,
  CreditCard,
  Network,
  ClipboardCheck,
  ShieldCheck,
  DollarSign
} from 'lucide-react';

export default function AdminLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { user } = useAuth();
  const location = useLocation();

  const isSuperAdmin = user?.role === 'SUPER_ADMIN';
  const isAdmin = user?.role === 'ADMIN';

  useEffect(() => {
    setSidebarOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!sidebarOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setSidebarOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [sidebarOpen]);

  const currentLinks = useMemo(() => {
    if (isSuperAdmin) {
      return [
        { section: 'Gestão do Sistema' },
        { to: '/admin', label: 'Dashboard SaaS', icon: LayoutDashboard, exact: true },
        { to: '/admin/institutions', label: 'Escolas Clientes', icon: Building2 },
        { to: '/admin/plans', label: 'Planos e Preços', icon: CreditCard },
        { to: '/admin/redes', label: 'Redes de Ensino', icon: Network }
      ];
    }

    return [
      { section: 'Menu Principal' },
      { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, exact: true },

      { section: 'Gestão Acadêmica' },
      { to: '/admin/alunos', label: 'Alunos', icon: Users },
      { to: '/admin/professores', label: 'Professores', icon: GraduationCap },
      { to: '/admin/turmas', label: 'Turmas', icon: School },
      { to: '/admin/disciplinas', label: 'Disciplinas', icon: BookOpen },

      { section: 'Relatórios & Auditoria' },
      { to: '/admin/relatorios', label: 'Relatórios', icon: BarChart3 },
      { to: '/admin/auditoria', label: 'Auditoria Acadêmica', icon: ClipboardCheck },

      { section: 'Gestão Administrativa' },
      { to: '/admin/financeiro', label: 'Financeiro', icon: DollarSign },

      ...(isAdmin
        ? [
            { section: 'Configurações & Acessos' },
            { to: '/admin/secretaria', label: 'Equipe da Secretaria', icon: ShieldCheck },
            { to: '/admin/configuracoes', label: 'Configurações', icon: Settings },
            { to: '/admin/assinatura', label: 'Assinatura', icon: CreditCard }
          ]
        : [
            { section: 'Configurações' },
            { to: '/admin/configuracoes', label: 'Configurações', icon: Settings }
          ])
    ];
  }, [isSuperAdmin, isAdmin]);

  return (
    <div className="app-layout">
      <div className={`app-layout__sidebar ${sidebarOpen ? 'open' : ''}`}>
        <Sidebar links={currentLinks} />
      </div>

      {sidebarOpen && (
        <div className="sidebar-overlay active" onClick={() => setSidebarOpen(false)} />
      )}

      <div className="app-layout__main">
        <div className="app-layout__header">
          <Header onMenuClick={() => setSidebarOpen((prev) => !prev)} />
        </div>
        <div className="app-layout__content">
          <Outlet />
        </div>
      </div>
    </div>
  );
}