import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import { renderWithProviders } from './testUtils.jsx';
import { stubFetch } from './mockFetch.js';
import { TermDashboardPage } from '../pages/TermDashboardPage.jsx';

const dashboardBody = {
  status: 'proposed',
  runAt: '2026-01-01T00:00:00.000Z',
  version: 1,
  summary: {
    considered: 10,
    byChoiceRank: { 1: 7, 2: 2, 3: 0 },
    unplaced: 1,
    openDecisions: 2,
    accessibility: { holders: 1, inAccessibleBay: 1, pending: 0, ok: true },
  },
  lots: {
    'LOT-A': {
      lotId: 'LOT-A',
      name: 'Library Lot',
      block: 'A',
      car: { permits: 12, risk: false, over: false },
      bike: { permits: 3, risk: false, over: false },
      approval: { approved: false, approvedAt: null, overrideReason: null },
    },
  },
  placements: [],
};

afterEach(() => {
  vi.unstubAllGlobals();
});

function renderDashboard() {
  renderWithProviders(
    <Routes>
      <Route path="/terms/:termId" element={<TermDashboardPage />} />
    </Routes>,
    { route: '/terms/term-1' },
  );
}

describe('TermDashboardPage (E4-S1)', () => {
  it('offers a way to upload data when no allocation has run yet', async () => {
    stubFetch([
      {
        path: '/allocation',
        responses: [
          { status: 404, body: { error: { code: 'NOT_FOUND', message: 'No allocation yet.' } } },
        ],
      },
    ]);
    renderDashboard();

    expect(await screen.findByText(/No allocation has been run/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to upload' })).toHaveAttribute(
      'href',
      '/terms/term-1/upload',
    );
  });

  it('shows term KPIs and one card per lot', async () => {
    stubFetch([{ path: '/allocation', responses: [{ status: 200, body: dashboardBody }] }]);
    renderDashboard();

    expect(await screen.findByRole('heading', { name: 'Library Lot' })).toBeInTheDocument();
    expect(screen.getByText(/Car permits: 12/)).toBeInTheDocument();
    expect(screen.getByText('✓ Accessibility confirmed')).toBeInTheDocument();
    expect(screen.getByText('Not approved')).toBeInTheDocument();
    expect(screen.getByText('70%')).toBeInTheDocument(); // choice 1 KPI
    expect(screen.getByRole('link', { name: 'Library Lot' })).toHaveAttribute(
      'href',
      '/terms/term-1/lots/LOT-A',
    );
  });

  it('links the open decisions KPI to the decisions page', async () => {
    stubFetch([{ path: '/allocation', responses: [{ status: 200, body: dashboardBody }] }]);
    renderDashboard();

    await screen.findByRole('heading', { name: 'Library Lot' });
    expect(screen.getByRole('link', { name: '2' })).toHaveAttribute(
      'href',
      '/terms/term-1/decisions',
    );
  });
});

describe('TermDashboardPage undo last move (E6-S3)', () => {
  it('undoes the last move', async () => {
    stubFetch([
      { path: '/allocation', responses: [{ status: 200, body: dashboardBody }] },
      {
        method: 'POST',
        path: '/moves/undo',
        responses: [
          { status: 200, body: { version: 2, placements: [], occupancy: {}, summary: {} } },
        ],
      },
    ]);
    renderDashboard();
    await screen.findByRole('heading', { name: 'Library Lot' });

    await userEvent.click(screen.getByRole('button', { name: 'Undo last move' }));
    expect(await screen.findByRole('button', { name: 'Undo last move' })).toBeEnabled();
  });

  it('shows an inline error when there is no move to undo', async () => {
    stubFetch([
      { path: '/allocation', responses: [{ status: 200, body: dashboardBody }] },
      {
        method: 'POST',
        path: '/moves/undo',
        responses: [
          {
            status: 409,
            body: { error: { code: 'RULE_BLOCKED', message: 'There is no move to undo.' } },
          },
        ],
      },
    ]);
    renderDashboard();
    await screen.findByRole('heading', { name: 'Library Lot' });

    await userEvent.click(screen.getByRole('button', { name: 'Undo last move' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('There is no move to undo.');
  });
});
