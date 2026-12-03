import { AppRoutes } from './routes.jsx';

/** Sign-in renders full screen; every other route renders inside AppLayout (routes.jsx). */
export function App() {
  return <AppRoutes />;
}
