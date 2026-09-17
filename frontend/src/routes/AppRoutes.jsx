import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import ProtectedRoute from './ProtectedRoute';

import FirstAccess from '../pages/FirstAccess';

// Layouts
import PublicLayout from '../layouts/PublicLayout';
import AdminLayout from '../layouts/AdminLayout';
import TeacherLayout from '../layouts/TeacherLayout';
import StudentLayout from '../layouts/StudentLayout';
import NetworkLayout from '../layouts/NetworkLayout';

// Pages - Public
import LandingPage from '../pages/LandingPage';
import LoginPage from '../pages/LoginPage';
import RegisterPage from '../pages/RegisterPage';
import PlansPage from '../pages/PlansPage';

// Pages - Admin / Super Admin
import AdminDashboard from '../pages/admin/AdminDashboard';
import SuperAdminDashboard from '../pages/superadmin/SuperAdminDashboard';
import InstitutionsPage from '../pages/superadmin/InstitutionsPage';
import PlansAdminPage from '../pages/superadmin/PlansAdminPage';
import NetworkForm from '../pages/superadmin/NetworkForm';
import StudentsPage from '../pages/admin/StudentsPage';
import TeachersPage from '../pages/admin/TeachersPage';
import ClassesPage from '../pages/admin/ClassesPage';
import SubjectsPage from '../pages/admin/SubjectsPage';
import AcademicReportPage from '../pages/admin/AcademicReportPage';
import AcademicAudit from '../pages/admin/AcademicAudit';
import SecretariesPage from '../pages/admin/SecretariesPage';
import SettingsPage from '../pages/admin/SettingsPage';
import SubscriptionPage from '../pages/admin/SubscriptionPage';
import FinancePage from '../pages/admin/FinancePage'; // <-- IMPORTADO AQUI

// Pages - Teacher
import TeacherDashboard from '../pages/teacher/TeacherDashboard';
import CadernetaPage from '../pages/teacher/CadernetaPage';

// Pages - Student
import StudentDashboard from '../pages/student/StudentDashboard';
import ReportCardPage from '../pages/student/ReportCardPage';
import StudentHistoryPage from '../pages/student/StudentHistoryPage';
import StudentGradesPage from '../pages/student/StudentGradesPage';
import StudentAttendancePage from '../pages/student/StudentAttendancePage';
import StudentSubjectsPage from '../pages/student/StudentSubjectsPage';

// Pages - Network (Secretaria B2G)
import NetworkDashboard from '../pages/network/NetworkDashboard'; 
import NetworkSchoolForm from '../pages/network/NetworkSchoolForm';
import NetworkSchoolDetails from '../pages/network/NetworkSchoolDetails'; 

function LoginRedirect() {
  const { isAuthenticated, user } = useAuth();

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  const dashboards = {
    ADMIN: '/admin',
    SECRETARY: '/admin',
    NETWORK_ADMIN: '/rede', 
    TEACHER: '/professor',
    STUDENT: '/aluno'
  };

  return <Navigate to={dashboards[user.role] || '/admin'} replace />;
}

// Componente que decide qual Dashboard exibir
function AdminHome() {
  const { user } = useAuth();
  
  if (user?.email === 'mestre@educacaomatrix.com.br') {
    return <SuperAdminDashboard />;
  }
  return <AdminDashboard />;
}

export default function AppRoutes() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<PublicLayout />}>
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/cadastro" element={<RegisterPage />} />
          <Route path="/planos" element={<PlansPage />} />
          <Route path="/primeiro-acesso" element={<FirstAccess />} />
        </Route>

        <Route
          path="/admin"
          element={
            <ProtectedRoute allowedRoles={['ADMIN', 'SECRETARY']}>
              <AdminLayout />
            </ProtectedRoute>
          }
        >
          <Route index element={<AdminHome />} />
          <Route path="institutions" element={<InstitutionsPage />} />
          <Route path="plans" element={<PlansAdminPage />} />
          <Route path="redes" element={<NetworkForm />} /> 
          
          <Route path="alunos" element={<StudentsPage />} />
          <Route path="professores" element={<TeachersPage />} />
          <Route path="turmas" element={<ClassesPage />} />
          <Route path="disciplinas" element={<SubjectsPage />} />

          <Route path="relatorios" element={<Navigate to="academico" replace />} />
          <Route path="relatorios/academico" element={<AcademicReportPage />} />
          <Route path="auditoria" element={<AcademicAudit />} />
          
          <Route path="secretaria" element={<SecretariesPage />} />
          
          {/* NOVA ROTA FINANCEIRA AQUI */}
          <Route path="financeiro" element={<FinancePage />} />
          
          <Route path="configuracoes" element={<SettingsPage />} />
          <Route path="assinatura" element={<SubscriptionPage />} />
        </Route>

        {/* NOVA ROTA B2G: SECRETARIA DE EDUCAÇÃO */}
        <Route
          path="/rede"
          element={
            <ProtectedRoute allowedRoles={['NETWORK_ADMIN']}>
              <NetworkLayout />
            </ProtectedRoute>
          }
        >
          <Route index element={<NetworkDashboard />} />
          <Route path="escolas/:id" element={<NetworkSchoolDetails />} /> 
          <Route path="nova-escola" element={<NetworkSchoolForm />} /> 
        </Route>

        <Route
          path="/professor"
          element={
            <ProtectedRoute allowedRoles={['TEACHER']}>
              <TeacherLayout />
            </ProtectedRoute>
          }
        >
          <Route index element={<TeacherDashboard />} />
          <Route path="caderneta/:classId/:subjectId" element={<CadernetaPage />} />
        </Route>

        <Route
          path="/aluno"
          element={
            <ProtectedRoute allowedRoles={['STUDENT']}>
              <StudentLayout />
            </ProtectedRoute>
          }
        >
          <Route index element={<StudentDashboard />} />
          <Route path="boletim" element={<ReportCardPage />} />
          <Route path="historico" element={<StudentHistoryPage />} />
          <Route path="notas" element={<StudentGradesPage />} />
          <Route path="frequencia" element={<StudentAttendancePage />} />
          <Route path="disciplinas" element={<StudentSubjectsPage />} />
        </Route>

        <Route path="/dashboard" element={<LoginRedirect />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}