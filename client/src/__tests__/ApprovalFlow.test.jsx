import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import { renderWithProviders } from './testUtils.jsx';
import { stubFetch } from './mockFetch.js';
import { LotDetailPage } from '../pages/LotDetailPage.jsx';
import { TermDashboardPage } from '../pages/TermDashboardPage.jsx';
import { AuditPage } from '../pages/AuditPage.jsx';
import { DashboardPage } from '../pages/DashboardPage.jsx';

afterEach(() => {
  vi.unstubAllGlobals();
});

const pool = (over = false) => ({
  generalCap: 13,
  accessibleCap: 2,
  accessibleUsed: 0,
  load: { early: over ? 14 : 5, afternoon: 2, night: 1 },
  risk: over,
  over,
});

const lotBody = ({
  over = false,
  approved = false,
  termStatus = 'allocated',
  flags = [],
} = {}) => ({
  lot: { lotId: 'LOT-A', name: 'Library Lot', block: 'A' },
  approval: {
    approved,
    approvedAt: approved ? '2027-03-02T10:00:00.000Z' : null,
    overrideReason: null,
  },
  accessibility: { ok: true },
  occupancy: { car: pool(over), bike: pool() },
  version: 4,
  termStatus,
  pastOccupancy: {
    termName: 'Autumn 2026',
    days: 10,
    note: 'Includes visitors and contractors; context only.',
    car: [{ hour: 8, avg: 21.5, max: 25 }],
    bike: [{ hour: 8, avg: 9, max: 12 }],
  },
  placements: [
    {
      appId: 'APP-0001',
      type: 'staff',
      shift: 'early',
      choiceRank: 1,
      status: 'placed',
      flags,
      reason: 'Placed in Library Lot, your choice 1.',
    },
  ],
});

function renderAt(path, route, element) {
  renderWithProviders(
    <Routes>
      <Route path={path} element={element} />
    </Routes>,
    { route },
  );
}

describe('lot approval (E7-S1)', () => {
  it('approves a ready lot and sends the loaded version', async () => {
    const fetchMock = stubFetch([
      {
        method: 'POST',
        path: '/lots/LOT-A/approve',
        responses: [{ status: 200, body: { lotId: 'LOT-A', approval: { approved: true } } }],
      },
      { path: '/lots/LOT-A', responses: [{ status: 200, body: lotBody() }] },
    ]);
    renderAt('/terms/:termId/lots/:lotId', '/terms/t1/lots/LOT-A', <LotDetailPage />);

    await userEvent.click(await screen.findByRole('button', { name: 'Approve lot' }));
    const call = fetchMock.mock.calls.find(([url]) => String(url).includes('/approve'));
    expect(JSON.parse(call[1].body)).toEqual({ expectedVersion: 4 });
  });

  it('needs an override reason before approving a lot over 100%', async () => {
    const fetchMock = stubFetch([
      {
        method: 'POST',
        path: '/lots/LOT-A/approve',
        responses: [{ status: 200, body: { lotId: 'LOT-A', approval: { approved: true } } }],
      },
      { path: '/lots/LOT-A', responses: [{ status: 200, body: lotBody({ over: true }) }] },
    ]);
    renderAt('/terms/:termId/lots/:lotId', '/terms/t1/lots/LOT-A', <LotDetailPage />);

    const button = await screen.findByRole('button', { name: 'Approve lot' });
    expect(button).toBeDisabled();
    await userEvent.type(screen.getByLabelText(/Override reason/), 'Exam week only');
    expect(button).toBeEnabled();
    await userEvent.click(button);
    const call = fetchMock.mock.calls.find(([url]) => String(url).includes('/approve'));
    expect(JSON.parse(call[1].body)).toMatchObject({ overrideReason: 'Exam week only' });
  });

  it('cannot approve while a decision in the lot is open', async () => {
    stubFetch([
      {
        path: '/lots/LOT-A',
        responses: [{ status: 200, body: lotBody({ flags: ['NEEDS_DECISION'] }) }],
      },
    ]);
    renderAt('/terms/:termId/lots/:lotId', '/terms/t1/lots/LOT-A', <LotDetailPage />);
    expect(await screen.findByRole('button', { name: 'Approve lot' })).toBeDisabled();
    expect(screen.getByText('1 decision(s) open')).toBeInTheDocument();
  });

  it('is read-only once the term is finalized and shows labelled past occupancy', async () => {
    stubFetch([
      {
        path: '/lots/LOT-A',
        responses: [{ status: 200, body: lotBody({ approved: true, termStatus: 'finalized' }) }],
      },
    ]);
    renderAt('/terms/:termId/lots/:lotId', '/terms/t1/lots/LOT-A', <LotDetailPage />);
    expect(await screen.findByText(/finalized and read-only/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /approve lot/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Move APP-0001/ })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Past occupancy by hour' })).toBeInTheDocument();
    expect(screen.getAllByText(/Includes visitors and contractors/).length).toBeGreaterThan(0);
  });
});

const allocationBody = (overrides = {}) => ({
  status: 'proposed',
  termStatus: 'allocated',
  runAt: '2027-03-01T00:00:00.000Z',
  version: 7,
  summary: {
    considered: 1,
    byChoiceRank: { 1: 1, 2: 0, 3: 0 },
    unplaced: 0,
    openDecisions: 0,
    accessibility: { holders: 0, inAccessibleBay: 0, pending: 0, ok: true },
  },
  lots: {
    'LOT-A': {
      lotId: 'LOT-A',
      name: 'Library Lot',
      block: 'A',
      car: { permits: 1, risk: false, over: false },
      bike: { permits: 0, risk: false, over: false },
      approval: { approved: true },
    },
  },
  placements: [],
  ...overrides,
});

describe('finalize and export (E7-S2)', () => {
  it('finalizes only after an explicit confirmation', async () => {
    const fetchMock = stubFetch([
      {
        method: 'POST',
        path: '/finalize',
        responses: [{ status: 200, body: { status: 'finalized' } }],
      },
      { path: '/allocation', responses: [{ status: 200, body: allocationBody() }] },
    ]);
    renderAt('/terms/:termId', '/terms/t1', <TermDashboardPage />);

    await userEvent.click(await screen.findByRole('button', { name: 'Finalize term' }));
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/finalize'))).toBe(false);
    await userEvent.click(screen.getByRole('button', { name: 'Yes, finalize' }));
    const call = fetchMock.mock.calls.find(([url]) => String(url).includes('/finalize'));
    expect(JSON.parse(call[1].body)).toEqual({ expectedVersion: 7 });
  });

  it('keeps finalize disabled while a lot is unapproved', async () => {
    const body = allocationBody();
    body.lots['LOT-A'].approval = { approved: false };
    stubFetch([{ path: '/allocation', responses: [{ status: 200, body }] }]);
    renderAt('/terms/:termId', '/terms/t1', <TermDashboardPage />);
    expect(await screen.findByRole('button', { name: 'Finalize term' })).toBeDisabled();
  });

  it('offers the CSV export once finalized and hides undo', async () => {
    stubFetch([
      {
        path: '/allocation',
        responses: [
          {
            status: 200,
            body: allocationBody({ termStatus: 'finalized', finalizedAt: '2027-03-05T00:00:00Z' }),
          },
        ],
      },
    ]);
    renderAt('/terms/:termId', '/terms/t1', <TermDashboardPage />);
    const link = await screen.findByRole('link', { name: /Export CSV/ });
    expect(link.getAttribute('href')).toMatch(/\/terms\/t1\/export\.csv$/);
    expect(screen.queryByRole('button', { name: /Undo last move/ })).not.toBeInTheDocument();
  });
});

describe('audit log and saved terms', () => {
  it('lists audit events with their notes and override reasons', async () => {
    stubFetch([
      {
        path: '/audit',
        responses: [
          {
            status: 200,
            body: {
              count: 2,
              items: [
                {
                  id: '2',
                  action: 'approve:override',
                  lotId: 'LOT-A',
                  before: { approved: false },
                  after: { approved: true },
                  note: '',
                  overrideReason: 'Exam week',
                  at: '2027-03-02T10:00:00Z',
                },
                {
                  id: '1',
                  action: 'move',
                  appId: 'APP-0001',
                  before: { lotId: 'LOT-B', status: 'placed' },
                  after: { lotId: 'LOT-A', status: 'placed' },
                  note: 'Closer to work',
                  at: '2027-03-02T09:00:00Z',
                },
              ],
            },
          },
        ],
      },
    ]);
    renderAt('/terms/:termId/audit', '/terms/t1/audit', <AuditPage />);
    expect(await screen.findByText('Lot approved with override')).toBeInTheDocument();
    expect(screen.getByText(/Override: Exam week/)).toBeInTheDocument();
    expect(screen.getByText('LOT-B · placed → LOT-A · placed')).toBeInTheDocument();
  });

  it('lists saved terms from the database with links', async () => {
    stubFetch([
      {
        path: '/terms',
        responses: [
          {
            status: 200,
            body: {
              items: [
                {
                  id: 's',
                  name: 'Spring 2027',
                  status: 'allocated',
                  uploadSummary: { applicants: 262 },
                },
                {
                  id: 'a',
                  name: 'Autumn 2026',
                  status: 'finalized',
                  uploadSummary: { applicants: 240 },
                },
              ],
            },
          },
        ],
      },
    ]);
    renderAt('/', '/', <DashboardPage />);
    expect(await screen.findByRole('link', { name: 'Spring 2027' })).toHaveAttribute(
      'href',
      '/terms/s',
    );
    expect(screen.getByText('Finalized — read-only')).toBeInTheDocument();
    expect(screen.getByText('262')).toBeInTheDocument();
  });
});
