import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ValidationReport } from '../components/ValidationReport.jsx';

const baseSummary = {
  lots: 1,
  applicants: 2,
  rowsRead: 2,
  issues: {
    hoursVaries: 0,
    sameLotAllChoices: 0,
    noLongerOnCampus: 1,
    duplicatePrefs: 0,
    pastOccupancyContextOnly: true,
  },
};

describe('ValidationReport (E2-S2-T3)', () => {
  it('shows row-level errors with their row number, not colour alone', () => {
    render(
      <ValidationReport
        report={{
          errors: [
            {
              file: 'applications',
              row: 14,
              field: 'pref_2',
              message: "pref_2 'LOT-Z' is not a lot in lots.csv.",
            },
          ],
          warnings: [],
          summary: baseSummary,
          canAllocate: false,
        }}
      />,
    );

    expect(screen.getByRole('alert')).toHaveTextContent('Blocking errors found');
    expect(screen.getByText("pref_2 'LOT-Z' is not a lot in lots.csv.")).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: '14' })).toBeInTheDocument();
  });

  it('labels past occupancy as context only and shows known-issue counts', () => {
    render(
      <ValidationReport
        report={{ errors: [], warnings: [], summary: baseSummary, canAllocate: true }}
      />,
    );

    expect(screen.getByText(/No blocking errors/)).toBeInTheDocument();
    expect(screen.getByText(/include visitors and contractors/)).toBeInTheDocument();
    expect(screen.getByText(/No longer on campus: 1/)).toBeInTheDocument();
  });
});
