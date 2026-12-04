import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import { renderWithProviders } from './testUtils.jsx';
import { stubFetch } from './mockFetch.js';
import { HistoryPage } from '../pages/HistoryPage.jsx';
import { TermHistoryPage } from '../pages/TermHistoryPage.jsx';
import { ApplicantHistoryPage } from '../pages/ApplicantHistoryPage.jsx';
import { LotsPage } from '../pages/LotsPage.jsx';
import { CarryOverPage } from '../pages/CarryOverPage.jsx';
import { DataSourcesPage } from '../pages/DataSourcesPage.jsx';
import { RulesPage } from '../pages/RulesPage.jsx';
import { DashboardPage } from '../pages/DashboardPage.jsx';
import { UploadPage } from '../pages/UploadPage.jsx';

afterEach(() => {
  vi.unstubAllGlobals();
});

const ok = (body) => [{ status: 200, body }];
function renderAt(path, route, element) {
  renderWithProviders(
    <Routes>
      <Route path={path} element={element} />
    </Routes>,
    { route },
  );
}
const bodyOf = (fetchMock, part) =>
  JSON.parse(fetchMock.mock.calls.find(([url]) => String(url).includes(part))[1].body);

describe('E10-S2 history', () => {
  it('lists past terms with their results', async () => {
    stubFetch([
      {
        path: '/history/terms',
        responses: ok({
          items: [
            {
              id: 'a',
              name: 'Autumn 2026',
              status: 'finalized',
              startsOn: '2026-09-01T00:00:00Z',
              endsOn: '2027-02-26T00:00:00Z',
              applicants: 240,
              placed: 184,
              inChoicePct: 0.754,
              maxPeakPct: 1,
              accessibilityOk: true,
              activePermits: 180,
              waitlist: 52,
            },
          ],
        }),
      },
    ]);
    renderAt('/history', '/history', <HistoryPage />);
    const row = (await screen.findByRole('link', { name: 'Autumn 2026' })).closest('tr');
    expect(row).toHaveTextContent('2026-09-01 → 2027-02-26');
    expect(row).toHaveTextContent('75%');
    expect(row).toHaveTextContent('All honoured');
    expect(screen.getByRole('link', { name: 'Autumn 2026' })).toHaveAttribute('href', '/history/a');
  });

  it("shows a term's planned vs observed peaks, permits and waitlist", async () => {
    stubFetch([
      {
        path: '/terms/a/planned-vs-observed',
        responses: ok({
          days: 10,
          note: 'Includes visitors and contractors; context only.',
          rows: [
            {
              lotId: 'LOT-A',
              lotName: 'Library Lot',
              vehicle: 'car',
              window: 'early',
              hours: '05:00-13:00',
              planned: { load: 13, generalCap: 13 },
              plannedState: 'near',
              observed: { peak: 25, averageDailyPeak: 23.4, totalBays: 25 },
              observedState: 'near',
            },
          ],
        }),
      },
      {
        path: '/terms/a/permits',
        responses: ok({
          items: [
            {
              permitId: 'PMT-1',
              appId: 'APP-0001',
              lotId: 'LOT-A',
              vehicle: 'car',
              status: 'active',
              usage: {
                daysUsed: 45,
                termWeekdays: 129,
                typicalEntry: '13:35',
                typicalExit: '20:05',
                lastSeen: '2026-12-12',
              },
            },
          ],
        }),
      },
      {
        path: '/terms/a/waitlist',
        responses: ok({
          items: [
            {
              position: 1,
              appId: 'APP-0026',
              requestedLot: 'LOT-A',
              vehicle: 'car',
              addedOn: '2026-08-13',
              reason: 'no space in chosen lots',
              statusAtTermEnd: 'still_waiting',
            },
          ],
        }),
      },
      { path: '/terms/a', responses: ok({ id: 'a', name: 'Autumn 2026', status: 'finalized' }) },
    ]);
    renderAt('/history/:termId', '/history/a', <TermHistoryPage />);
    expect(await screen.findByText(/10 counted days/)).toBeInTheDocument();
    expect(screen.getByText('25 / 25')).toBeInTheDocument();
    expect(await screen.findByText('45 of 129')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'APP-0001' })).toHaveAttribute(
      'href',
      '/applicants/APP-0001',
    );
    expect(await screen.findByText('still waiting')).toBeInTheDocument();
  });
});

describe('E10-S3 applicant history', () => {
  it('shows each term without name or accessibility fields', async () => {
    stubFetch([
      {
        path: '/history/applicants/APP-0001',
        responses: ok({
          appId: 'APP-0001',
          items: [
            {
              termId: 'a',
              termName: 'Autumn 2026',
              termStatus: 'finalized',
              application: {
                type: 'faculty',
                homeBlock: 'A',
                vehicle: 'car',
                shift: 'afternoon',
                arrivalTime: '13:45',
                departureTime: '20:00',
                prefs: ['LOT-A', 'LOT-B'],
                activeOnCampus: true,
              },
              outcome: {
                status: 'placed',
                lotId: 'LOT-A',
                choiceRank: 1,
                reason: 'Placed in Library Lot, your choice 1.',
              },
              permit: {
                permitId: 'PMT-1',
                lotId: 'LOT-A',
                status: 'active',
                daysUsed: 45,
                termWeekdays: 129,
                lastSeen: '2026-12-12',
              },
              waitlist: null,
            },
          ],
        }),
      },
    ]);
    renderAt('/applicants/:appId', '/applicants/APP-0001', <ApplicantHistoryPage />);
    expect(await screen.findByRole('link', { name: 'Autumn 2026' })).toBeInTheDocument();
    expect(screen.getByText(/faculty, car, afternoon shift \(13:45–20:00\)/)).toBeInTheDocument();
    expect(screen.getByText(/used 45 of 129 days/)).toBeInTheDocument();
    expect(screen.getByText(/never uses past terms/)).toBeInTheDocument();
  });
});

describe('E10-S4 lots', () => {
  const lotsBody = {
    lotsChangedAt: null,
    items: [
      {
        lotId: 'LOT-A',
        name: 'Library Lot',
        block: 'A',
        car: { total: 25, accessible: 2, visitor: 5, reserved: 5, general: 13 },
        bike: { total: 25, accessible: 2, visitor: 5, reserved: 0, general: 18 },
      },
    ],
  };

  it('edits a lot and sends whole numbers, and shows the server validation message', async () => {
    const fetchMock = stubFetch([
      {
        method: 'PUT',
        path: '/lots/LOT-A',
        responses: [
          {
            status: 400,
            body: {
              error: {
                code: 'VALIDATION',
                message: 'car accessible + visitor + reserved exceed total.',
              },
            },
          },
          { status: 200, body: {} },
        ],
      },
      { path: '/terms/t1/lots', responses: ok(lotsBody) },
      { path: '/terms/t1', responses: ok({ id: 't1', status: 'allocated', lotCount: 1 }) },
    ]);
    renderAt('/terms/:termId/lots', '/terms/t1/lots', <LotsPage />);
    const row = (await screen.findByRole('rowheader', { name: 'Library Lot' })).closest('tr');
    expect(row).toHaveTextContent('25 (13)');
    await userEvent.click(within(row).getByRole('button', { name: 'Edit Library Lot' }));
    const form = screen.getByRole('form', { name: 'Edit Library Lot' });
    const total = within(form).getAllByLabelText('total')[0];
    await userEvent.clear(total);
    await userEvent.type(total, '10');
    await userEvent.click(within(form).getByRole('button', { name: 'Save lot' }));
    expect(await screen.findByText(/exceed total/)).toBeInTheDocument();
    expect(bodyOf(fetchMock, '/lots/LOT-A').car).toEqual({
      total: 10,
      accessible: 2,
      visitor: 5,
      reserved: 5,
    });
  });

  it('is read-only for a finalized term', async () => {
    stubFetch([
      { path: '/terms/t1/lots', responses: ok(lotsBody) },
      { path: '/terms/t1', responses: ok({ id: 't1', status: 'finalized', lotCount: 1 }) },
    ]);
    renderAt('/terms/:termId/lots', '/terms/t1/lots', <LotsPage />);
    expect(await screen.findByText(/finalized and read-only/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Edit/ })).not.toBeInTheDocument();
  });
});

describe('E10-S5 carry-over', () => {
  it('lists stale permits and cancels one with a note', async () => {
    const fetchMock = stubFetch([
      { method: 'POST', path: '/permits/PMT-7/cancel', responses: ok({ status: 'cancelled' }) },
      {
        path: '/carry-over',
        responses: ok({
          previousTerm: { id: 'a', name: 'Autumn 2026' },
          returning: ['APP-0001'],
          previousWaitlist: [
            {
              appId: 'APP-0026',
              position: 1,
              requestedLot: 'LOT-A',
              statusAtTermEnd: 'still_waiting',
              reapplied: true,
            },
          ],
          stalePermits: [
            {
              permitId: 'PMT-7',
              appId: 'APP-0007',
              lotId: 'LOT-B',
              termId: 'a',
              reason: 'Holder is marked not on campus in this term.',
            },
          ],
          accessibilityWithoutRecord: ['APP-0004'],
        }),
      },
    ]);
    renderAt('/terms/:termId/carry-over', '/terms/s/carry-over', <CarryOverPage />);
    expect(await screen.findByText(/Compared with Autumn 2026/)).toBeInTheDocument();
    expect(screen.getByText('APP-0004')).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('Note for cancelling PMT-7'), 'Left in November');
    await userEvent.click(screen.getByRole('button', { name: 'Cancel permit' }));
    expect(bodyOf(fetchMock, '/permits/PMT-7/cancel')).toEqual({ note: 'Left in November' });
  });
});

describe('E10-S6 data sources', () => {
  it('imports a file and reports stored, rejected and dropped columns', async () => {
    stubFetch([
      {
        method: 'POST',
        path: '/imports/accessibility-records',
        responses: ok({
          stored: 1,
          rejected: 1,
          droppedColumns: ['diagnosis'],
          problems: [{ row: 3, message: 'valid_until is before valid_from.' }],
        }),
      },
      { path: '/imports', responses: ok({ 'gate-counts': [], 'accessibility-records': [] }) },
    ]);
    renderAt('/data-sources', '/data-sources', <DataSourcesPage />);
    const card = (
      await screen.findByRole('heading', { name: 'Accessibility permit records' })
    ).closest('section');
    const file = new File(['x'], 'acc.csv', { type: 'text/csv' });
    await userEvent.upload(within(card).getByLabelText('CSV file'), file);
    await userEvent.click(within(card).getByRole('button', { name: 'Import' }));
    expect(await within(card).findByText(/columns dropped: diagnosis/)).toBeInTheDocument();
    expect(within(card).getByText(/Row 3: valid_until is before valid_from/)).toBeInTheDocument();
  });
});

describe('E10-S8 campus rules', () => {
  it('shows the priority order and which rules each term used', async () => {
    stubFetch([
      {
        path: '/rules',
        responses: ok({
          current: {
            windows: ['early', 'afternoon', 'night'],
            windowHours: { early: '05:00-13:00', afternoon: '13:00-21:00', night: '21:00-05:00' },
            typeRank: { staff: 0, faculty: 1, contractor: 2, student: 3 },
            riskThreshold: 0.9,
            maxChoices: 3,
          },
          published: { permit_limits: { per_applicant_per_term: 1 } },
          terms: [
            {
              termId: 'a',
              termName: 'Autumn 2026',
              runAt: '2026-09-01T00:00:00Z',
              sameAsCurrent: true,
            },
          ],
        }),
      },
    ]);
    renderAt('/rules', '/rules', <RulesPage />);
    expect(await screen.findByText(/staff > faculty > contractor > student/)).toBeInTheDocument();
    expect(screen.getByText('90%', { exact: false })).toBeInTheDocument();
    expect(screen.getByText(/same as the current rules/)).toBeInTheDocument();
  });
});

describe('E10-S5 start a term from a previous one', () => {
  it('sends the previous term and dates when creating a term', async () => {
    const fetchMock = stubFetch([
      { method: 'POST', path: '/terms', responses: [{ status: 201, body: { id: 'new' } }] },
      {
        path: '/terms',
        responses: ok({ items: [{ id: 'a', name: 'Autumn 2026', status: 'finalized' }] }),
      },
    ]);
    renderAt('/', '/', <DashboardPage />);
    await userEvent.type(screen.getByLabelText('Term name'), 'Spring 2027');
    await userEvent.selectOptions(await screen.findByLabelText(/Start from a previous term/), 'a');
    await userEvent.type(screen.getByLabelText('Starts on'), '2027-03-01');
    await userEvent.click(screen.getByRole('button', { name: /Create term/ }));
    const call = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST');
    expect(JSON.parse(call[1].body)).toEqual({
      name: 'Spring 2027',
      fromTermId: 'a',
      startsOn: '2027-03-01',
    });
  });

  it('lets a term with lots upload applications only', async () => {
    stubFetch([{ path: '/terms/t1', responses: ok({ id: 't1', status: 'draft', lotCount: 5 }) }]);
    renderAt('/terms/:termId/upload', '/terms/t1/upload', <UploadPage />);
    expect(await screen.findByText(/already has lots/)).toBeInTheDocument();
    const file = new File(['id\n'], 'applications.csv', { type: 'text/csv' });
    await userEvent.upload(screen.getByLabelText(/Applications CSV/), file);
    expect(screen.getByRole('button', { name: /Upload/ })).toBeEnabled();
  });
});
