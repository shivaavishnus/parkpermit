import { Navigate, Route, Routes } from 'react-router-dom';
import { AuditPage } from './pages/AuditPage.jsx';
import { ApplicantHistoryPage } from './pages/ApplicantHistoryPage.jsx';
import { CarryOverPage } from './pages/CarryOverPage.jsx';
import { DataSourcesPage } from './pages/DataSourcesPage.jsx';
import { HistoryPage } from './pages/HistoryPage.jsx';
import { LotsPage } from './pages/LotsPage.jsx';
import { RulesPage } from './pages/RulesPage.jsx';
import { TermHistoryPage } from './pages/TermHistoryPage.jsx';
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
          <Route path="/terms/:termId/lots" element={<LotsPage />} />
          <Route path="/terms/:termId/carry-over" element={<CarryOverPage />} />
          <Route path="/history" element={<HistoryPage />} />
          <Route path="/history/:termId" element={<TermHistoryPage />} />
          <Route path="/applicants/:appId" element={<ApplicantHistoryPage />} />
          <Route path="/data-sources" element={<DataSourcesPage />} />
          <Route path="/rules" element={<RulesPage />} />
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
