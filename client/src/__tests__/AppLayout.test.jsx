import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import { renderWithProviders } from './testUtils.jsx';
import { stubFetch } from './mockFetch.js';
import { AppLayout } from '../components/AppLayout.jsx';

const lotPool = (extra = {}) => ({
  generalCap: 13,
  load: { early: 0, afternoon: 0, night: 0 },
  risk: false,
  over: false,
  ...extra,
});

afterEach(() => {
  vi.unstubAllGlobals();
  document.documentElement.removeAttribute('data-theme');
});

function renderShell(route) {
  stubFetch([
    {
      path: '/auth/me',
      responses: [{ status: 200, body: { email: 'admin@parkpermit.test', role: 'admin' } }],
    },
    {
      path: '/terms/term-1/allocation',
      responses: [
        {
          status: 200,
          body: {
            version: 1,
            summary: { openDecisions: 5 },
            lots: {
              'LOT-B': {
                lotId: 'LOT-B',
                name: 'Science Lot',
                car: lotPool({ risk: true }),
                bike: lotPool(),
              },
              'LOT-A': { lotId: 'LOT-A', name: 'Library Lot', car: lotPool(), bike: lotPool() },
            },
          },
        },
      ],
    },
    {
      path: '/terms/term-1',
      responses: [
        { status: 200, body: { id: 'term-1', name: 'Spring 2027', status: 'allocated' } },
      ],
    },
  ]);
  renderWithProviders(
    <Routes>
      <Route element={<AppLayout />}>
        <Route path="/" element={<p>Home</p>} />
        <Route path="/terms/:termId" element={<p>Overview content</p>} />
      </Route>
    </Routes>,
    { route },
  );
}

describe('AppLayout', () => {
  it('shows term navigation with the open-decision count and each lot, flagging near-capacity lots', async () => {
    renderShell('/terms/term-1');
    expect(await screen.findByText('Overview content')).toBeInTheDocument();
    const termNav = screen.getByRole('navigation', { name: 'Term' });
    expect(await within(termNav).findByRole('link', { name: /Decisions.*5 open/ })).toHaveAttribute(
      'href',
      '/terms/term-1/decisions',
    );
    expect(within(termNav).getByRole('link', { name: 'Library Lot' })).toBeInTheDocument();
    expect(
      within(termNav).getByRole('link', { name: /Science Lot.*Near capacity/ }),
    ).toBeInTheDocument();
    expect(await screen.findByText('Spring 2027')).toBeInTheDocument();
  });

  it('has a skip link, log out, and a theme toggle that sets the document theme', async () => {
    renderShell('/');
    expect(screen.getByRole('link', { name: 'Skip to content' })).toHaveAttribute('href', '#main');
    expect(await screen.findByRole('button', { name: 'Log out' })).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Term' })).not.toBeInTheDocument();

    const toggle = screen.getByRole('button', { name: /Switch to (dark|light) theme/ });
    const before = document.documentElement.dataset.theme;
    await userEvent.click(toggle);
    expect(document.documentElement.dataset.theme).not.toBe(before);
  });
});
