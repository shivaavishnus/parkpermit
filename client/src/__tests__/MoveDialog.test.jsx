import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from './testUtils.jsx';
import { stubFetch } from './mockFetch.js';
import { MoveDialog } from '../components/MoveDialog.jsx';

const allocationBody = {
  version: 5,
  lots: {
    'LOT-A': { lotId: 'LOT-A', name: 'Library Lot', distances: { A: 80 } },
    'LOT-B': { lotId: 'LOT-B', name: 'Science Lot', distances: { A: 200 } },
  },
};

const pool = (load, extra = {}) => ({
  generalCap: 1,
  accessibleCap: 0,
  accessibleUsed: 0,
  load: { early: load, afternoon: 0, night: 0 },
  risk: false,
  over: false,
  ...extra,
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function renderDialog({ placement, onClose = vi.fn(), triggerRef } = {}) {
  const defaultPlacement = {
    appId: 'APP-0002',
    lotId: 'LOT-B',
    bayType: 'general',
    status: 'suggested',
    homeBlock: 'A',
    prefs: ['LOT-A'],
    accessibility: false,
  };
  renderWithProviders(
    <MoveDialog
      termId="term-1"
      placement={placement ?? defaultPlacement}
      onClose={onClose}
      triggerRef={triggerRef}
    />,
  );
  return { onClose };
}

describe('MoveDialog (E6-S1)', () => {
  it('lists the target lot and the applicant’s chosen lot first, with distance', async () => {
    stubFetch([{ path: '/allocation', responses: [{ status: 200, body: allocationBody }] }]);
    renderDialog();

    const select = screen.getByLabelText('Target lot');
    await within(select).findByRole('option', { name: /Library Lot/ });
    const options = within(select)
      .getAllByRole('option')
      .map((o) => o.textContent);
    expect(options[1]).toMatch(/Library Lot.*your choice.*80 m/);
    expect(options[2]).toMatch(/Science Lot.*200 m/);
  });

  it('shows a live before/after preview and disables submit while blocked', async () => {
    stubFetch([
      { path: '/allocation', responses: [{ status: 200, body: allocationBody }] },
      {
        method: 'POST',
        path: '/moves/preview',
        responses: [
          {
            status: 200,
            body: {
              appId: 'APP-0002',
              allowed: false,
              requiresOverride: false,
              blocking: ['Accessible bays are only for accessibility permit holders.'],
              warnings: [],
              bayType: 'general',
              choiceRank: null,
              source: { lotId: 'LOT-B', before: pool(1), after: pool(0) },
              target: { lotId: 'LOT-A', before: pool(1), after: pool(2, { over: true }) },
            },
          },
        ],
      },
    ]);
    renderDialog();

    const select = screen.getByLabelText('Target lot');
    await within(select).findByRole('option', { name: /Library Lot/ });
    await userEvent.selectOptions(select, 'LOT-A');
    await userEvent.type(screen.getByLabelText('Note'), 'try it');

    expect(
      await screen.findByText('Accessible bays are only for accessibility permit holders.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Confirm move' })).toBeDisabled();
  });

  it('requires an override reason before enabling submit, then commits the move', async () => {
    stubFetch([
      { path: '/allocation', responses: [{ status: 200, body: allocationBody }] },
      {
        method: 'POST',
        path: '/moves/preview',
        responses: [
          {
            status: 200,
            body: {
              appId: 'APP-0002',
              allowed: true,
              requiresOverride: true,
              blocking: [],
              warnings: ['Library Lot would exceed 100% of general car capacity.'],
              bayType: 'general',
              choiceRank: 1,
              source: { lotId: 'LOT-B', before: pool(1), after: pool(0) },
              target: { lotId: 'LOT-A', before: pool(1), after: pool(2, { over: true }) },
            },
          },
        ],
      },
      {
        method: 'POST',
        path: '/terms/term-1/moves',
        responses: [
          { status: 200, body: { version: 6, placements: [], occupancy: {}, summary: {} } },
        ],
      },
    ]);
    const onClose = vi.fn();
    renderDialog({ onClose });

    const select = screen.getByLabelText('Target lot');
    await within(select).findByRole('option', { name: /Library Lot/ });
    await userEvent.selectOptions(select, 'LOT-A');
    await userEvent.type(screen.getByLabelText('Note'), 'closer to home');
    await screen.findByText(/would exceed 100%/);

    const submit = screen.getByRole('button', { name: 'Confirm move' });
    expect(submit).toBeDisabled();

    await userEvent.type(
      screen.getByLabelText(/Override reason/),
      'admin override, lot can take the overflow',
    );
    expect(submit).toBeEnabled();
    await userEvent.click(submit);

    await waitFor(() => expect(onClose).toHaveBeenCalled());
  });
});
