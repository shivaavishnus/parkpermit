import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import { renderWithProviders } from './testUtils.jsx';
import { stubFetch } from './mockFetch.js';
import { CampusPage, poolToTiles } from '../pages/CampusPage.jsx';

const pool = (early, afternoon, night, extra = {}) => ({
  generalCap: 13,
  accessibleCap: 2,
  accessibleUsed: 2,
  load: { early, afternoon, night },
  permits: 24,
  risk: true,
  over: false,
  ...extra,
});

const allocationBody = {
  version: 1,
  summary: {},
  lots: {
    'LOT-A': {
      lotId: 'LOT-A',
      name: 'Library Lot',
      block: 'A',
      car: pool(13, 6, 9),
      bike: pool(5, 0, 0, { generalCap: 18, accessibleUsed: 0, risk: false }),
    },
    'LOT-E': {
      lotId: 'LOT-E',
      name: 'East Lot',
      block: 'E',
      car: pool(5, 2, 1, { accessibleUsed: 0, risk: false }),
      bike: pool(0, 0, 0, { generalCap: 18, accessibleUsed: 0, risk: false }),
    },
  },
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('poolToTiles (campus view mapping)', () => {
  it('fills general bays up to the window load and keeps accessible bays fixed across shifts', () => {
    const p = pool(13, 6, 9);
    const early = poolToTiles(p, 'early');
    const night = poolToTiles(p, 'night');
    expect(early.general.filter((t) => t.kind === 'used')).toHaveLength(13);
    expect(night.general.filter((t) => t.kind === 'used')).toHaveLength(9);
    expect(night.general.filter((t) => t.kind === 'free')).toHaveLength(4);
    expect(early.accessible).toEqual(night.accessible);
    expect(early.accessible.map((t) => t.kind)).toEqual(['acc-used', 'acc-used']);
  });

  it('draws overflow bays when a window is over capacity', () => {
    const t = poolToTiles(pool(15, 0, 0), 'early');
    expect(t.general).toHaveLength(15);
    expect(t.general.filter((x) => x.kind === 'overflow')).toHaveLength(2);
    expect(t.status).toBe('over');
  });
});

describe('CampusPage', () => {
  function renderCampus() {
    stubFetch([{ path: '/allocation', responses: [{ status: 200, body: allocationBody }] }]);
    renderWithProviders(
      <Routes>
        <Route path="/terms/:termId/campus" element={<CampusPage />} />
      </Routes>,
      { route: '/terms/term-1/campus' },
    );
  }

  it('lists every lot with load, capacity and a status word for the chosen shift', async () => {
    renderCampus();
    const library = await screen.findByRole('button', { name: /Library Lot/ });
    expect(within(library).getByText('13/13 · 100%')).toBeInTheDocument();
    expect(within(library).getByText(/Near capacity/)).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /Night/ }));
    expect(within(library).getByText('9/13 · 69%')).toBeInTheDocument();
    expect(screen.getByText(/Night \(21:00–05:00\)\./)).toBeInTheDocument();
  });

  it('offers the same numbers as a table and links the selected lot to its detail', async () => {
    renderCampus();
    await userEvent.click(await screen.findByRole('button', { name: 'Show as table' }));
    const table = screen.getByRole('table');
    expect(within(table).getByRole('rowheader', { name: 'East Lot' })).toBeInTheDocument();
    expect(within(table).getAllByText(/13 \/ 13 · 100% \(Near capacity\)/)).toHaveLength(1);

    await userEvent.click(screen.getByRole('button', { name: /East Lot/ }));
    expect(screen.getByRole('link', { name: /Open lot/ })).toHaveAttribute(
      'href',
      '/terms/term-1/lots/LOT-E',
    );
  });
});
