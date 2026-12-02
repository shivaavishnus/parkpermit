import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import { renderWithProviders } from './testUtils.jsx';
import { stubFetch } from './mockFetch.js';
import { LoginPage } from '../pages/LoginPage.jsx';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('LoginPage (E1-S1-T3)', () => {
  it('shows the server-provided generic error on invalid credentials', async () => {
    stubFetch([
      {
        method: 'POST',
        path: '/auth/login',
        responses: [
          {
            status: 401,
            body: { error: { code: 'UNAUTHORIZED', message: 'Invalid email or password.' } },
          },
        ],
      },
    ]);
    renderWithProviders(<LoginPage />);

    await userEvent.type(screen.getByLabelText('Email'), 'admin@parkpermit.test');
    await userEvent.type(screen.getByLabelText('Password'), 'wrong-password');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password.');
  });

  it('opens the screen the admin was redirected from on valid credentials', async () => {
    stubFetch([
      {
        method: 'POST',
        path: '/auth/login',
        responses: [{ status: 200, body: { email: 'admin@parkpermit.test', role: 'admin' } }],
      },
    ]);
    renderWithProviders(
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/terms/:termId/upload" element={<p>Upload screen</p>} />
      </Routes>,
      { route: { pathname: '/login', state: { from: { pathname: '/terms/term-1/upload' } } } },
    );

    await userEvent.type(screen.getByLabelText('Email'), 'admin@parkpermit.test');
    await userEvent.type(screen.getByLabelText('Password'), 'correct-password');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByText('Upload screen')).toBeInTheDocument();
  });
});
