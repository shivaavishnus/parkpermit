import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import { renderWithProviders } from './testUtils.jsx';
import { stubFetch } from './mockFetch.js';
import { DecisionsPage } from '../pages/DecisionsPage.jsx';

const lots = [
  { lotId: 'LOT-A', name: 'Library Lot' },
  { lotId: 'LOT-B', name: 'Science Lot' },
];

const decisionsBody = {
  count: 3,
  flags: ['NEEDS_DECISION', 'NO_LONGER_ON_CAMPUS'],
  lots,
  items: [
    {
      appId: 'APP-0005',
      status: 'excluded',
      lotId: null,
      lotName: null,
      type: 'staff',
      shift: 'early',
      accessibility: false,
      flags: ['NO_LONGER_ON_CAMPUS'],
      reason: 'Not allocated because records show you are no longer on campus.',
    },
    {
      appId: 'APP-0004',
      status: 'unplaced',
      lotId: null,
      lotName: null,
      type: 'student',
      shift: 'early',
      accessibility: false,
      flags: ['NEEDS_DECISION'],
      reason: 'No lot had space for early hours.',
    },
    {
      appId: 'APP-0002',
      status: 'suggested',
      lotId: 'LOT-B',
      lotName: 'Science Lot',
      type: 'student',
      shift: 'early',
      accessibility: false,
      flags: ['NEEDS_DECISION'],
      reason: 'Science Lot is the nearest lot with space.',
    },
  ],
};

beforeEach(() => {
  Object.defineProperty(navigator, 'clipboard', {
    value: { writeText: vi.fn().mockResolvedValue(undefined) },
    configurable: true,
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function renderDecisions() {
  renderWithProviders(
    <Routes>
      <Route path="/terms/:termId/decisions" element={<DecisionsPage />} />
    </Routes>,
    { route: '/terms/term-1/decisions' },
  );
}

describe('DecisionsPage (E5-S1)', () => {
  it('shows the open decision count and lists items ordered by priority', async () => {
    stubFetch([{ path: '/decisions', responses: [{ status: 200, body: decisionsBody }] }]);
    renderDecisions();

    expect(await screen.findByText('3 applicants need a decision.')).toBeInTheDocument();
    const headings = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
    expect(headings[0]).toMatch(/APP-0005/);
    expect(headings[1]).toMatch(/APP-0004/);
    expect(headings[2]).toMatch(/APP-0002/);
    expect(screen.getByText(/Science Lot is the nearest lot with space/)).toBeInTheDocument();
  });

  it('offers a way to upload data when no allocation has run yet', async () => {
    stubFetch([
      {
        path: '/decisions',
        responses: [
          { status: 404, body: { error: { code: 'NOT_FOUND', message: 'No allocation yet.' } } },
        ],
      },
    ]);
    renderDecisions();

    expect(await screen.findByText(/No allocation has been run/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to upload' })).toHaveAttribute(
      'href',
      '/terms/term-1/upload',
    );
  });

  it('filters by lot and flag, sending both as query parameters (E5-S1-T2)', async () => {
    const fetchMock = stubFetch([
      {
        path: '/decisions',
        responses: [
          { status: 200, body: decisionsBody },
          { status: 200, body: { ...decisionsBody, items: [decisionsBody.items[2]], count: 3 } },
        ],
      },
    ]);
    renderDecisions();
    await screen.findByText('3 applicants need a decision.');

    await userEvent.selectOptions(screen.getByLabelText('Lot'), 'LOT-B');
    await userEvent.selectOptions(screen.getByLabelText('Flag'), 'NEEDS_DECISION');

    await screen.findByText(/Science Lot is the nearest lot with space/);
    const lastUrl = fetchMock.mock.calls.at(-1)[0].toString();
    expect(lastUrl).toContain('lot=LOT-B');
    expect(lastUrl).toContain('flag=NEEDS_DECISION');
  });
});

describe('DecisionsPage resolve actions (E5-S2)', () => {
  it('confirms an exclusion with a note and removes it from the refreshed list', async () => {
    stubFetch([
      {
        path: '/decisions',
        responses: [
          { status: 200, body: decisionsBody },
          {
            status: 200,
            body: { ...decisionsBody, count: 2, items: decisionsBody.items.slice(1) },
          },
        ],
      },
      {
        method: 'POST',
        path: '/decisions/APP-0005/resolve',
        responses: [
          {
            status: 200,
            body: { ...decisionsBody, count: 2, items: decisionsBody.items.slice(1) },
          },
        ],
      },
    ]);
    renderDecisions();
    await screen.findByText('3 applicants need a decision.');

    const row = screen.getByRole('heading', { name: /APP-0005/ }).closest('li');
    await userEvent.type(within(row).getByLabelText('Note'), 'confirmed with HR');
    await userEvent.click(within(row).getByRole('button', { name: 'Confirm exclusion' }));

    expect(await screen.findByText('2 applicants need a decision.')).toBeInTheDocument();
    expect(screen.queryByText(/APP-0005/)).not.toBeInTheDocument();
  });

  it('disables submit until a note is entered, and shows a server error inline', async () => {
    stubFetch([
      { path: '/decisions', responses: [{ status: 200, body: decisionsBody }] },
      {
        method: 'POST',
        path: '/decisions/APP-0004/resolve',
        responses: [
          {
            status: 409,
            body: { error: { code: 'RULE_BLOCKED', message: 'Applicant is not excluded.' } },
          },
        ],
      },
    ]);
    renderDecisions();
    await screen.findByText('3 applicants need a decision.');

    const row = screen.getByRole('heading', { name: /APP-0004/ }).closest('li');
    const submit = within(row).getByRole('button', { name: 'Keep unplaced (waitlist)' });
    expect(submit).toBeDisabled();

    await userEvent.type(within(row).getByLabelText('Note'), 'hold for next term');
    expect(submit).toBeEnabled();
    await userEvent.click(submit);

    expect(await within(row).findByRole('alert')).toHaveTextContent('Applicant is not excluded.');
  });

  it('opens the shared Move dialog instead of an inline action (E6)', async () => {
    stubFetch([
      { path: '/decisions', responses: [{ status: 200, body: decisionsBody }] },
      {
        path: '/allocation',
        responses: [
          {
            status: 200,
            body: {
              version: 3,
              lots: { 'LOT-A': { lotId: 'LOT-A', name: 'Library Lot', distances: { A: 80 } } },
            },
          },
        ],
      },
    ]);
    renderDecisions();
    await screen.findByText('3 applicants need a decision.');

    const row = screen.getByRole('heading', { name: /APP-0004/ }).closest('li');
    await userEvent.click(within(row).getByRole('button', { name: 'Move APP-0004' }));

    expect(await screen.findByRole('heading', { name: 'Move APP-0004' })).toBeInTheDocument();
  });
});
