import { describe, it, expect } from 'vitest';
import {
  fitsGeneral,
  fitsAccessible,
  findViolations,
  assertInvariants,
  RuleViolation,
} from '../../src/engine/checks.js';

describe('fitsGeneral (BR-3)', () => {
  it('fits when load + 1 <= generalCap for every window the shift covers', () => {
    expect(fitsGeneral({ generalCap: 13, load: { early: 12 } }, ['early'])).toBe(true);
  });

  it('does not fit when any covered window would exceed capacity', () => {
    const pool = { generalCap: 13, load: { early: 5, afternoon: 13 } };
    expect(fitsGeneral(pool, ['early', 'afternoon'])).toBe(false);
  });

  it('treats generalCap as the limit, not load alone', () => {
    const pool = { generalCap: 13, load: { early: 13 } };
    expect(fitsGeneral(pool, ['early'])).toBe(false);
    expect(fitsGeneral({ ...pool, load: { early: 12 } }, ['early'])).toBe(true);
  });
});

describe('fitsAccessible (BR-4)', () => {
  it('fits only while a bay is free, one holder per bay', () => {
    expect(fitsAccessible({ accessibleUsed: 1, accessibleCap: 2 })).toBe(true);
    expect(fitsAccessible({ accessibleUsed: 2, accessibleCap: 2 })).toBe(false);
  });
});

function basePlacement(overrides = {}) {
  return {
    appId: 'APP-0001',
    lotId: 'LOT-A',
    bayType: 'general',
    status: 'placed',
    choiceRank: 1,
    flags: [],
    reason:
      'Placed in Library Lot, your first choice, which has space for early (05:00-13:00) hours.',
    unmet: [],
    resolved: false,
    byAdmin: false,
    decision: null,
    ...overrides,
  };
}
function baseApplicant(overrides = {}) {
  return { appId: 'APP-0001', type: 'staff', accessibility: false, active: true, ...overrides };
}
function baseOccupancy() {
  return { 'LOT-A': { car: { accessibleUsed: 0, accessibleCap: 2 } } };
}

describe('findViolations / assertInvariants', () => {
  it('passes for a valid placement', () => {
    const v = findViolations({
      lots: [{ lotId: 'LOT-A' }],
      placements: [basePlacement()],
      applicantsById: new Map([['APP-0001', baseApplicant()]]),
      occupancy: baseOccupancy(),
    });
    expect(v).toEqual([]);
  });

  it('flags a non-holder placed in an accessible bay (BR-4)', () => {
    const v = findViolations({
      lots: [{ lotId: 'LOT-A' }],
      placements: [basePlacement({ bayType: 'accessible' })],
      applicantsById: new Map([['APP-0001', baseApplicant({ accessibility: false })]]),
      occupancy: baseOccupancy(),
    });
    expect(v.some((m) => /non-holder in accessible bay/.test(m))).toBe(true);
  });

  it('flags oversold accessible bays', () => {
    const v = findViolations({
      lots: [{ lotId: 'LOT-A' }],
      placements: [],
      applicantsById: new Map(),
      occupancy: { 'LOT-A': { car: { accessibleUsed: 3, accessibleCap: 2 } } },
    });
    expect(v.some((m) => /accessible bays oversold/.test(m))).toBe(true);
  });

  it('flags an inactive applicant who is placed (BR-6)', () => {
    const v = findViolations({
      lots: [{ lotId: 'LOT-A' }],
      placements: [basePlacement()],
      applicantsById: new Map([['APP-0001', baseApplicant({ active: false })]]),
      occupancy: baseOccupancy(),
    });
    expect(v.some((m) => /inactive applicant placed/.test(m))).toBe(true);
  });

  it('flags a placement with no reason (every outcome needs one)', () => {
    const v = findViolations({
      lots: [{ lotId: 'LOT-A' }],
      placements: [basePlacement({ reason: '' })],
      applicantsById: new Map([['APP-0001', baseApplicant()]]),
      occupancy: baseOccupancy(),
    });
    expect(v.some((m) => /missing reason/.test(m))).toBe(true);
  });

  it('flags a placement referencing an unknown lot', () => {
    const v = findViolations({
      lots: [],
      placements: [basePlacement()],
      applicantsById: new Map([['APP-0001', baseApplicant()]]),
      occupancy: baseOccupancy(),
    });
    expect(v.some((m) => /placed in unknown lot/.test(m))).toBe(true);
  });

  it('flags a non-occupying status that still carries a lotId', () => {
    const v = findViolations({
      lots: [{ lotId: 'LOT-A' }],
      placements: [basePlacement({ status: 'unplaced', lotId: 'LOT-A' })],
      applicantsById: new Map([['APP-0001', baseApplicant()]]),
      occupancy: baseOccupancy(),
    });
    expect(v.some((m) => /but has a lot/.test(m))).toBe(true);
  });

  it('flags a placement with an unknown applicant', () => {
    const v = findViolations({
      lots: [{ lotId: 'LOT-A' }],
      placements: [basePlacement()],
      applicantsById: new Map(),
      occupancy: baseOccupancy(),
    });
    expect(v.some((m) => /unknown applicant/.test(m))).toBe(true);
  });

  it('flags a duplicate placement for the same applicant', () => {
    const v = findViolations({
      lots: [{ lotId: 'LOT-A' }],
      placements: [basePlacement(), basePlacement()],
      applicantsById: new Map([['APP-0001', baseApplicant()]]),
      occupancy: baseOccupancy(),
    });
    expect(v.some((m) => /duplicate placement/.test(m))).toBe(true);
  });

  it('assertInvariants throws a RuleViolation carrying the list when invalid', () => {
    expect(() =>
      assertInvariants({
        lots: [{ lotId: 'LOT-A' }],
        placements: [basePlacement({ reason: '' })],
        applicantsById: new Map([['APP-0001', baseApplicant()]]),
        occupancy: baseOccupancy(),
      }),
    ).toThrow(RuleViolation);
  });

  it('assertInvariants does not throw when everything holds', () => {
    expect(() =>
      assertInvariants({
        lots: [{ lotId: 'LOT-A' }],
        placements: [basePlacement()],
        applicantsById: new Map([['APP-0001', baseApplicant()]]),
        occupancy: baseOccupancy(),
      }),
    ).not.toThrow();
  });
});
