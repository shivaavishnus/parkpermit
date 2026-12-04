import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import { renderWithProviders } from './testUtils.jsx';
import { stubFetch } from './mockFetch.js';
import { UploadPage } from '../pages/UploadPage.jsx';

afterEach(() => {
  vi.unstubAllGlobals();
});

const baseSummary = {
  lots: 1,
  applicants: 2,
  rowsRead: 2,
  issues: {
    hoursVaries: 0,
    sameLotAllChoices: 0,
    noLongerOnCampus: 0,
    duplicatePrefs: 0,
    pastOccupancyContextOnly: false,
  },
};

function renderUploadPage() {
  renderWithProviders(
    <Routes>
      <Route path="/terms/:termId/upload" element={<UploadPage />} />
    </Routes>,
    { route: '/terms/term-1/upload' },
  );
}

async function selectBothFiles() {
  const applications = new File(['id\nAPP-0001'], 'applications.csv', { type: 'text/csv' });
  const lots = new File(['lot_id\nLOT-A'], 'lots.csv', { type: 'text/csv' });
  await userEvent.upload(screen.getByLabelText('Applications CSV'), applications);
  await userEvent.upload(screen.getByLabelText('Lots CSV'), lots);
}

describe('UploadPage (E2-S1-T3, E2-S2-T3)', () => {
  it('uploads both files and shows the validation report', async () => {
    stubFetch([
      {
        method: 'POST',
        path: '/upload',
        responses: [
          {
            status: 200,
            body: { errors: [], warnings: [], summary: baseSummary, canAllocate: true },
          },
        ],
      },
    ]);
    renderUploadPage();
    await selectBothFiles();
    await userEvent.click(screen.getByRole('button', { name: 'Upload' }));

    expect(await screen.findByRole('heading', { name: 'Validation report' })).toBeInTheDocument();
    expect(screen.getByText(/2 application rows read/)).toBeInTheDocument();
  });

  it('asks before replacing existing data, and cancelling sends no further request', async () => {
    const fetchMock = stubFetch([
      {
        method: 'POST',
        path: '/upload',
        responses: [
          {
            status: 409,
            body: {
              error: {
                code: 'RULE_BLOCKED',
                message: "Re-uploading replaces this term's data; confirm to continue.",
                details: { requiresConfirmation: true },
              },
            },
          },
        ],
      },
    ]);
    renderUploadPage();
    await selectBothFiles();
    await userEvent.click(screen.getByRole('button', { name: 'Upload' }));

    expect(await screen.findByRole('heading', { name: /Replace this term/ })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(screen.queryByRole('heading', { name: /Replace this term/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Validation report' })).not.toBeInTheDocument();
    const uploads = fetchMock.mock.calls.filter(
      ([url, init]) => init?.method === 'POST' && String(url).includes('/upload'),
    );
    expect(uploads).toHaveLength(1);
  });

  it('replaces the data and shows the new report once confirmed', async () => {
    stubFetch([
      {
        method: 'POST',
        path: '/upload',
        responses: [
          {
            status: 409,
            body: {
              error: {
                code: 'RULE_BLOCKED',
                message: "Re-uploading replaces this term's data; confirm to continue.",
                details: { requiresConfirmation: true },
              },
            },
          },
          {
            status: 200,
            body: { errors: [], warnings: [], summary: baseSummary, canAllocate: true },
          },
        ],
      },
    ]);
    renderUploadPage();
    await selectBothFiles();
    await userEvent.click(screen.getByRole('button', { name: 'Upload' }));
    await screen.findByRole('heading', { name: /Replace this term/ });

    await userEvent.click(screen.getByRole('button', { name: 'Replace and clear proposal' }));

    expect(await screen.findByRole('heading', { name: 'Validation report' })).toBeInTheDocument();
  });

  it('disables Run allocation when the report has blocking errors', async () => {
    stubFetch([
      {
        method: 'POST',
        path: '/upload',
        responses: [
          {
            status: 200,
            body: {
              errors: [{ file: 'applications', row: 2, field: 'id', message: 'id is required.' }],
              warnings: [],
              summary: baseSummary,
              canAllocate: false,
            },
          },
        ],
      },
    ]);
    renderUploadPage();
    await selectBothFiles();
    await userEvent.click(screen.getByRole('button', { name: 'Upload' }));

    expect(await screen.findByRole('button', { name: 'Run allocation' })).toBeDisabled();
  });

  it('runs the allocation once the report can allocate and shows the run summary', async () => {
    stubFetch([
      {
        method: 'POST',
        path: '/upload',
        responses: [
          {
            status: 200,
            body: { errors: [], warnings: [], summary: baseSummary, canAllocate: true },
          },
        ],
      },
      {
        method: 'POST',
        path: '/allocation/run',
        responses: [
          {
            status: 201,
            body: {
              status: 'proposed',
              summary: { placed: 2, suggested: 0, unplaced: 0, openDecisions: 0 },
            },
          },
        ],
      },
    ]);
    renderUploadPage();
    await selectBothFiles();
    await userEvent.click(screen.getByRole('button', { name: 'Upload' }));

    const runButton = await screen.findByRole('button', { name: 'Run allocation' });
    expect(runButton).toBeEnabled();
    await userEvent.click(runButton);

    expect(await screen.findByText(/2 placed/)).toBeInTheDocument();
  });
});
