import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useMe } from '../api/auth.js';

/**
 * Guards every protected screen (E1-S2-T3): no session, or an expired one, redirects to
 * login instead of rendering the route. `useMe` has `retry: false`, so a 401 resolves fast.
 */
export function RequireAuth() {
  const location = useLocation();
  const { data: me, isLoading, isError } = useMe();

  if (isLoading) return <p role="status">Checking your session…</p>;
  if (isError || !me) return <Navigate to="/login" state={{ from: location }} replace />;

  return <Outlet />;
}
