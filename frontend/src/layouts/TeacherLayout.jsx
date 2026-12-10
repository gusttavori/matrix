import { useState, useEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import Sidebar from '../components/Sidebar';
import Header from '../components/Header';
import { LayoutDashboard } from 'lucide-react';

const teacherLinks = [
  { section: 'Menu Principal' },
  { to: '/professor', label: 'Dashboard', icon: LayoutDashboard, exact: true }
];

export default function TeacherLayout() {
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
        <Sidebar links={teacherLinks} />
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