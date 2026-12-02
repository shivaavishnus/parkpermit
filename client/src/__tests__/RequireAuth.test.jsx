import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import { renderWithProviders } from './testUtils.jsx';
import { stubFetch } from './mockFetch.js';
import { RequireAuth } from '../components/RequireAuth.jsx';
import { useLogout } from '../api/auth.js';

afterEach(() => {
  vi.unstubAllGlobals();
});

function ProtectedApp() {
  return (
    <Routes>
      <Route path="/login" element={<p>Login screen</p>} />
      <Route element={<RequireAuth />}>
        <Route path="/" element={<DashboardWithLogout />} />
      </Route>
    </Routes>
  );
}

function DashboardWithLogout() {
  const logout = useLogout();
  return (
    <>
      <p>Dashboard screen</p>
      <button type="button" onClick={() => logout.mutate()}>
        Log out
      </button>
    </>
  );
}

describe('RequireAuth (E1-S2-T3)', () => {
  it('redirects direct navigation to a protected screen when there is no session', async () => {
    stubFetch([
      {
        path: '/auth/me',
        responses: [
          {
            status: 401,
            body: { error: { code: 'UNAUTHORIZED', message: 'Authentication required.' } },
          },
        ],
      },
    ]);
    renderWithProviders(<ProtectedApp />, { route: '/' });

    expect(await screen.findByText('Login screen')).toBeInTheDocument();
  });

  it('renders the protected screen when a session exists', async () => {
    stubFetch([
      { path: '/auth/me', responses: [{ status: 200, body: { email: 'a@b.com', role: 'admin' } }] },
    ]);
    renderWithProviders(<ProtectedApp />, { route: '/' });

    expect(await screen.findByText('Dashboard screen')).toBeInTheDocument();
  });

  it('redirects to login once the admin logs out', async () => {
    stubFetch([
      { path: '/auth/me', responses: [{ status: 200, body: { email: 'a@b.com', role: 'admin' } }] },
      { method: 'POST', path: '/auth/logout', responses: [{ status: 204 }] },
    ]);
    renderWithProviders(<ProtectedApp />, { route: '/' });

    await screen.findByText('Dashboard screen');
    await userEvent.click(screen.getByRole('button', { name: 'Log out' }));

    expect(await screen.findByText('Login screen')).toBeInTheDocument();
  });
});
