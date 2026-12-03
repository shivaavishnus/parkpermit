import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import { renderWithProviders } from './testUtils.jsx';
import { stubFetch } from './mockFetch.js';
import { LotDetailPage } from '../pages/LotDetailPage.jsx';

const lotDetailBody = {
  lot: { lotId: 'LOT-A', name: 'Library Lot', block: 'A' },
  approval: { approved: false, approvedAt: null, overrideReason: null },
  accessibility: { holders: 1, inAccessibleBay: 0, pending: 1, ok: false },
  occupancy: {
    car: {
      generalCap: 13,
      accessibleCap: 2,
      accessibleUsed: 0,
      load: { early: 13, afternoon: 2, night: 1 },
      risk: true,
      over: false,
    },
    bike: {
      generalCap: 18,
      accessibleCap: 2,
      accessibleUsed: 1,
      load: { early: 0, afternoon: 0, night: 0 },
      risk: false,
      over: false,
    },
  },
  placements: [
    {
      appId: 'APP-0001',
      type: 'staff',
      shift: 'early',
      choiceRank: 1,
      status: 'placed',
      flags: [],
      reason: 'Placed in Library Lot, your first choice, which has space for early hours.',
    },
    {
      appId: 'APP-0002',
      type: 'student',
      shift: 'night',
      choiceRank: null,
      status: 'suggested',
      flags: ['NEEDS_DECISION'],
      reason: 'None of your chosen lots had space; Library Lot is the nearest with space.',
    },
  ],
};

function renderLotDetail() {
  renderWithProviders(
    <Routes>
      <Route path="/terms/:termId/lots/:lotId" element={<LotDetailPage />} />
    </Routes>,
    { route: '/terms/term-1/lots/LOT-A' },
  );
}

beforeEach(() => {
  Object.defineProperty(navigator, 'clipboard', {
    value: { writeText: vi.fn().mockResolvedValue(undefined) },
    configurable: true,
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('LotDetailPage (E4-S2, E4-S3, E4-S4)', () => {
  it('shows night load separately from daytime load (UAT-3)', async () => {
    stubFetch([{ path: '/lots/LOT-A', responses: [{ status: 200, body: lotDetailBody }] }]);
    renderLotDetail();

    expect(await screen.findByRole('heading', { name: 'Library Lot' })).toBeInTheDocument();
    expect(
      screen.getByLabelText('Early (05:00–13:00): 13 of 13 bays, 100%, near capacity'),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText('Night (21:00–05:00): 1 of 13 bays, 8%, within capacity'),
    ).toBeInTheDocument();
  });

  it('shows the accessibility panel with per-pool counts and the term-wide confirmation state', async () => {
    stubFetch([{ path: '/lots/LOT-A', responses: [{ status: 200, body: lotDetailBody }] }]);
    renderLotDetail();

    await screen.findByRole('heading', { name: 'Library Lot' });
    expect(screen.getByText('Car accessible bays: 0 / 2 used.')).toBeInTheDocument();
    expect(screen.getByText(/Needs attention/)).toBeInTheDocument();
  });

  it('searches and filters the applicant table, and distinguishes suggested rows', async () => {
    stubFetch([{ path: '/lots/LOT-A', responses: [{ status: 200, body: lotDetailBody }] }]);
    renderLotDetail();

    await screen.findByRole('heading', { name: 'Library Lot' });
    expect(screen.getByText('APP-0001')).toBeInTheDocument();
    expect(screen.getByText('APP-0002')).toBeInTheDocument();
    expect(screen.getByText('Suggested (pending review)')).toBeInTheDocument();

    await userEvent.selectOptions(screen.getByLabelText('Status'), 'placed');
    expect(screen.getByText('APP-0001')).toBeInTheDocument();
    expect(screen.queryByText('APP-0002')).not.toBeInTheDocument();

    await userEvent.selectOptions(screen.getByLabelText('Status'), 'all');
    await userEvent.type(screen.getByLabelText('Search by applicant ID'), '0002');
    expect(screen.queryByText('APP-0001')).not.toBeInTheDocument();
    expect(screen.getByText('APP-0002')).toBeInTheDocument();
  });

  it('copies a placement reason to the clipboard and announces it', async () => {
    stubFetch([{ path: '/lots/LOT-A', responses: [{ status: 200, body: lotDetailBody }] }]);
    renderLotDetail();

    await screen.findByRole('heading', { name: 'Library Lot' });
    await userEvent.click(screen.getByRole('button', { name: 'Copy reason for APP-0001' }));

    expect(navigator.clipboard.writeText).toHaveBeenCalledWith(
      'Placed in Library Lot, your first choice, which has space for early hours.',
    );
    expect(await screen.findByText('Copied.')).toBeInTheDocument();
  });

  it('opens the Move dialog for a placed applicant (E6)', async () => {
    stubFetch([
      { path: '/lots/LOT-A', responses: [{ status: 200, body: lotDetailBody }] },
      {
        path: '/allocation',
        responses: [
          {
            status: 200,
            body: { version: 1, lots: { 'LOT-A': { lotId: 'LOT-A', name: 'Library Lot' } } },
          },
        ],
      },
    ]);
    renderLotDetail();

    await screen.findByRole('heading', { name: 'Library Lot' });
    await userEvent.click(screen.getByRole('button', { name: 'Move APP-0001' }));

    expect(await screen.findByRole('heading', { name: 'Move APP-0001' })).toBeInTheDocument();
  });
});
