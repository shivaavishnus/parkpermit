import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useMe } from '../api/auth.js';

/**
 * Guards every protected screen (E1-S2-T3): no session, or an expired one, redirects to
 * login instead of rendering the route. `useMe` has `retry: false`, so a 401 resolves fast.
 */
export function RequireAuth() {
  const location = useLocation();
  const { data: me, isLoading, isError } = useMe();

  if (isLoading) {
    return (
      <div className="auth-form-col" style={{ minHeight: '100vh' }}>
        <p role="status" className="muted">
          Checking your session…
        </p>
      </div>
    );
  }
  if (isError || !me) return <Navigate to="/login" state={{ from: location }} replace />;

  return <Outlet />;
}
