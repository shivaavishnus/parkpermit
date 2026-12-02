import { describe, it, expect } from 'vitest';
import { summarise } from '../../src/engine/summary.js';

function applicant(id, overrides = {}) {
  return { appId: id, accessibility: false, ...overrides };
}
function placement(appId, overrides = {}) {
  return {
    appId,
    status: 'placed',
    choiceRank: 1,
    bayType: 'general',
    flags: [],
    resolved: false,
    ...overrides,
  };
}

describe('summarise', () => {
  it('counts placements by status and excludes excluded applicants from "considered"', () => {
    const placements = [
      placement('APP-0001'),
      placement('APP-0002', { status: 'suggested', choiceRank: null }),
      placement('APP-0003', { status: 'unplaced', choiceRank: null, bayType: 'none' }),
      placement('APP-0004', {
        status: 'excluded',
        choiceRank: null,
        bayType: 'none',
        flags: ['NO_LONGER_ON_CAMPUS'],
      }),
    ];
    const applicantsById = new Map(placements.map((p) => [p.appId, applicant(p.appId)]));
    const s = summarise({ placements, applicantsById, occupancy: {} });
    expect(s.applicants).toBe(4);
    expect(s.excluded).toBe(1);
    expect(s.considered).toBe(3);
    expect(s.placed).toBe(1);
    expect(s.suggested).toBe(1);
    expect(s.unplaced).toBe(1);
  });

  it('reports the choice-rate KPI by rank, counting only placed applicants', () => {
    const placements = [
      placement('APP-0001', { choiceRank: 1 }),
      placement('APP-0002', { choiceRank: 2 }),
      placement('APP-0003', { status: 'suggested', choiceRank: null }),
    ];
    const applicantsById = new Map(placements.map((p) => [p.appId, applicant(p.appId)]));
    const s = summarise({ placements, applicantsById, occupancy: {} });
    expect(s.byChoiceRank).toEqual({ 1: 1, 2: 1, 3: 0 });
    expect(s.inChoicePct).toBeCloseTo(2 / 3);
  });

  it('counts an unresolved NEEDS_DECISION or NO_LONGER_ON_CAMPUS flag as an open decision', () => {
    const placements = [
      placement('APP-0001', {
        status: 'suggested',
        choiceRank: null,
        flags: ['NEEDS_DECISION'],
        resolved: false,
      }),
      placement('APP-0002', {
        status: 'suggested',
        choiceRank: null,
        flags: ['NEEDS_DECISION'],
        resolved: true,
      }),
    ];
    const applicantsById = new Map(placements.map((p) => [p.appId, applicant(p.appId)]));
    const s = summarise({ placements, applicantsById, occupancy: {} });
    expect(s.openDecisions).toBe(1);
  });

  it('lists lots at risk or over capacity from occupancy, not from placements', () => {
    const placements = [placement('APP-0001')];
    const applicantsById = new Map([['APP-0001', applicant('APP-0001')]]);
    const occupancy = {
      'LOT-A': {
        car: { risk: true, over: false, peakPct: 0.92 },
        bike: { risk: false, over: false, peakPct: 0.1 },
      },
      'LOT-B': {
        car: { risk: false, over: true, peakPct: 1.1 },
        bike: { risk: false, over: false, peakPct: 0 },
      },
    };
    const s = summarise({ placements, applicantsById, occupancy });
    expect(s.lotsAtRisk).toEqual(['LOT-A']);
    expect(s.lotsOverCapacity).toEqual(['LOT-B']);
    expect(s.maxPeakPct).toBeCloseTo(1.1);
  });

  it('ignores Infinity peakPct values when computing maxPeakPct', () => {
    const placements = [placement('APP-0001')];
    const applicantsById = new Map([['APP-0001', applicant('APP-0001')]]);
    const occupancy = { 'LOT-A': { car: { risk: false, over: true, peakPct: Infinity } } };
    const s = summarise({ placements, applicantsById, occupancy });
    expect(Number.isFinite(s.maxPeakPct)).toBe(true);
  });

  it('reports accessibility.ok only when every holder is in an accessible bay or has an open decision resolved', () => {
    const placements = [
      placement('APP-0001', { bayType: 'accessible' }),
      placement('APP-0002', {
        status: 'unplaced',
        choiceRank: null,
        bayType: 'none',
        flags: ['NEEDS_DECISION'],
        resolved: false,
      }),
    ];
    const applicantsById = new Map([
      ['APP-0001', applicant('APP-0001', { accessibility: true })],
      ['APP-0002', applicant('APP-0002', { accessibility: true })],
    ]);
    const s = summarise({ placements, applicantsById, occupancy: {} });
    expect(s.accessibility.holders).toBe(2);
    expect(s.accessibility.inAccessibleBay).toBe(1);
    expect(s.accessibility.pending).toBe(1);
    expect(s.accessibility.ok).toBe(false);
  });

  it('reports accessibility.ok true when there are no holders', () => {
    const placements = [placement('APP-0001')];
    const applicantsById = new Map([['APP-0001', applicant('APP-0001')]]);
    const s = summarise({ placements, applicantsById, occupancy: {} });
    expect(s.accessibility).toMatchObject({ holders: 0, inAccessibleBay: 0, pending: 0, ok: true });
  });
});
