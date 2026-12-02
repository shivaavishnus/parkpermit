import { Navigate, Route, Routes } from 'react-router-dom';
import { RequireAuth } from './components/RequireAuth.jsx';
import { DashboardPage } from './pages/DashboardPage.jsx';
import { LoginPage } from './pages/LoginPage.jsx';
import { LotDetailPage } from './pages/LotDetailPage.jsx';
import { TermDashboardPage } from './pages/TermDashboardPage.jsx';
import { UploadPage } from './pages/UploadPage.jsx';

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route element={<RequireAuth />}>
        <Route path="/" element={<DashboardPage />} />
        <Route path="/terms/:termId/upload" element={<UploadPage />} />
        <Route path="/terms/:termId" element={<TermDashboardPage />} />
        <Route path="/terms/:termId/lots/:lotId" element={<LotDetailPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
