import { useState, useEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import Sidebar from '../components/Sidebar';
import Header from '../components/Header';
import {
  LayoutDashboard,
  ClipboardList,
  CalendarCheck,
  BookOpen,
  History,
  FileText
} from 'lucide-react';

const studentLinks = [
  { section: 'Menu Principal' },
  { to: '/aluno', label: 'Início', icon: LayoutDashboard, exact: true },
  { section: 'Acadêmico' },
  { to: '/aluno/notas', label: 'Minhas Notas', icon: ClipboardList },
  { to: '/aluno/frequencia', label: 'Minha Frequência', icon: CalendarCheck },
  { to: '/aluno/disciplinas', label: 'Minhas Disciplinas', icon: BookOpen },
  { to: '/aluno/historico', label: 'Histórico', icon: History },
  { to: '/aluno/boletim', label: 'Boletim', icon: FileText }
];

export default function StudentLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const location = useLocation();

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

  return (
    <div className="app-layout">
      <div className={`app-layout__sidebar ${sidebarOpen ? 'open' : ''}`}>
        <Sidebar links={studentLinks} />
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