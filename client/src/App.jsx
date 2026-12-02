import { useLogout, useMe } from './api/auth.js';
import { AppRoutes } from './routes.jsx';

export function App() {
  return (
    <div className="app">
      <header className="app-header">
        <span className="brand">ParkPermit</span>
        <HeaderActions />
      </header>
      <AppRoutes />
    </div>
  );
}

function HeaderActions() {
  const { data: me } = useMe();
  const logout = useLogout();

  if (!me) return null;
  return (
    <button type="button" onClick={() => logout.mutate()}>
      Log out
    </button>
  );
}
