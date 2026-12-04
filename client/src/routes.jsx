import { Navigate, Route, Routes } from 'react-router-dom';
import { AuditPage } from './pages/AuditPage.jsx';
import { AppLayout } from './components/AppLayout.jsx';
import { RequireAuth } from './components/RequireAuth.jsx';
import { CampusPage } from './pages/CampusPage.jsx';
import { DashboardPage } from './pages/DashboardPage.jsx';
import { DecisionsPage } from './pages/DecisionsPage.jsx';
import { LoginPage } from './pages/LoginPage.jsx';
import { LotDetailPage } from './pages/LotDetailPage.jsx';
import { TermDashboardPage } from './pages/TermDashboardPage.jsx';
import { UploadPage } from './pages/UploadPage.jsx';

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route element={<RequireAuth />}>
        <Route element={<AppLayout />}>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/terms/:termId/upload" element={<UploadPage />} />
          <Route path="/terms/:termId" element={<TermDashboardPage />} />
          <Route path="/terms/:termId/lots/:lotId" element={<LotDetailPage />} />
          <Route path="/terms/:termId/decisions" element={<DecisionsPage />} />
          <Route path="/terms/:termId/campus" element={<CampusPage />} />
          <Route path="/terms/:termId/audit" element={<AuditPage />} />
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
