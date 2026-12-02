import { describe, it, expect } from 'vitest';
import { previewMove, applyMove, restorePlacement } from '../../src/engine/moves.js';
import { RuleViolation } from '../../src/engine/checks.js';
import { allocationConfig } from '../../src/config/allocation.js';

const lots = [
  {
    lotId: 'LOT-A',
    name: 'Library Lot',
    car: { total: 25, accessible: 2, visitor: 5, reserved: 5 },
    bike: { total: 25, accessible: 2, visitor: 5, reserved: 0 },
  },
  {
    lotId: 'LOT-B',
    name: 'Science Lot',
    car: { total: 25, accessible: 2, visitor: 5, reserved: 5 },
    bike: { total: 25, accessible: 2, visitor: 5, reserved: 0 },
  },
];

function filler(n, { id = 'FILL', lotId = 'LOT-B', window = 'early' } = {}) {
  const placements = [];
  const applicants = [];
  for (let i = 0; i < n; i++) {
    const appId = `${id}-${i}`;
    placements.push({
      appId,
      lotId,
      bayType: 'general',
      status: 'placed',
      choiceRank: 1,
      flags: [],
      reason: 'filler placement',
      unmet: [],
      resolved: true,
      byAdmin: false,
      decision: null,
    });
    applicants.push([
      appId,
      {
        appId,
        type: 'student',
        vehicle: 'car',
        shift: window,
        windows: [window],
        prefs: [lotId],
        accessibility: false,
        active: true,
        dataFlags: [],
      },
    ]);
  }
  return { placements, applicants };
}

function subject(overrides = {}) {
  return {
    appId: 'APP-0001',
    lotId: 'LOT-A',
    bayType: 'general',
    status: 'placed',
    choiceRank: 1,
    flags: [],
    reason: 'current placement',
    unmet: [],
    resolved: false,
    byAdmin: false,
    decision: null,
    ...overrides,
  };
}
function subjectApplicant(overrides = {}) {
  return {
    appId: 'APP-0001',
    type: 'student',
    vehicle: 'car',
    shift: 'early',
    windows: ['early'],
    prefs: ['LOT-A', 'LOT-B'],
    accessibility: false,
    active: true,
    dataFlags: [],
    ...overrides,
  };
}

function state({ fillCount = 0, placementOverrides = {}, applicantOverrides = {} } = {}) {
  const { placements: fillPlacements, applicants: fillApplicants } = filler(fillCount);
  const placements = [subject(placementOverrides), ...fillPlacements];
  const applicantsById = new Map([
    ['APP-0001', subjectApplicant(applicantOverrides)],
    ...fillApplicants,
  ]);
  return { lots, placements, applicantsById, config: allocationConfig };
}

describe('previewMove', () => {
  it('allows a move to a lot with room, computing before/after for source and target', () => {
    const input = state();
    const result = previewMove({ ...input, appId: 'APP-0001', targetLotId: 'LOT-B' });
    expect(result.allowed).toBe(true);
    expect(result.warnings).toEqual([]);
    expect(result.source.lotId).toBe('LOT-A');
    expect(result.source.before.load.early).toBe(1);
    expect(result.source.after.load.early).toBe(0);
    expect(result.target.lotId).toBe('LOT-B');
    expect(result.target.before.load.early).toBe(0);
    expect(result.target.after.load.early).toBe(1);
    expect(result.choiceRank).toBe(2); // LOT-B is this applicant's 2nd preference
  });

  it('blocks moving into a lot that does not exist', () => {
    const input = state();
    const result = previewMove({ ...input, appId: 'APP-0001', targetLotId: 'LOT-Z' });
    expect(result.allowed).toBe(false);
    expect(result.blocking.some((m) => /does not exist/.test(m))).toBe(true);
  });

  it('blocks moving an applicant who is already in the target lot', () => {
    const input = state();
    const result = previewMove({ ...input, appId: 'APP-0001', targetLotId: 'LOT-A' });
    expect(result.allowed).toBe(false);
    expect(result.blocking.some((m) => /Already in/.test(m))).toBe(true);
  });

  it('blocks moving an excluded or inactive applicant until reinstated', () => {
    const input = state({
      placementOverrides: { status: 'excluded', lotId: null, bayType: 'none', choiceRank: null },
      applicantOverrides: { active: false },
    });
    const result = previewMove({ ...input, appId: 'APP-0001', targetLotId: 'LOT-B' });
    expect(result.allowed).toBe(false);
    expect(result.blocking.some((m) => /reinstate/.test(m))).toBe(true);
  });

  it("warns when the target is not one of the applicant's choices", () => {
    const input = state({ applicantOverrides: { prefs: ['LOT-A'] } });
    const result = previewMove({ ...input, appId: 'APP-0001', targetLotId: 'LOT-B' });
    expect(result.warnings.some((m) => /not one of this applicant's choices/.test(m))).toBe(true);
  });

  it('blocks putting a non-holder into an accessible bay (accessible bays are sacred)', () => {
    const input = state();
    const result = previewMove({
      ...input,
      appId: 'APP-0001',
      targetLotId: 'LOT-B',
      bayType: 'accessible',
    });
    expect(result.allowed).toBe(false);
    expect(result.blocking.some((m) => /only for accessibility permit holders/.test(m))).toBe(true);
  });

  it('allows a holder into a free accessible bay', () => {
    const input = state({ applicantOverrides: { accessibility: true } });
    const result = previewMove({
      ...input,
      appId: 'APP-0001',
      targetLotId: 'LOT-B',
      bayType: 'accessible',
    });
    expect(result.allowed).toBe(true);
    expect(result.bayType).toBe('accessible');
  });

  it("blocks a holder from an explicitly-requested accessible bay once the lot's accessible bays are full", () => {
    const fullAccessible = filler(2, { id: 'HOLD', lotId: 'LOT-B' });
    const input = state({ applicantOverrides: { accessibility: true } });
    input.placements.push(
      ...fullAccessible.placements.map((p) => ({ ...p, bayType: 'accessible' })),
    );
    for (const [id, a] of fullAccessible.applicants)
      input.applicantsById.set(id, { ...a, accessibility: true });
    const result = previewMove({
      ...input,
      appId: 'APP-0001',
      targetLotId: 'LOT-B',
      bayType: 'accessible',
    });
    expect(result.allowed).toBe(false);
    expect(result.blocking.some((m) => /No free accessible car bay/.test(m))).toBe(true);
  });

  it('falls back a holder to a general bay with a warning when no bayType is forced and accessible bays are full', () => {
    const fullAccessible = filler(2, { id: 'HOLD', lotId: 'LOT-B' });
    const input = state({ applicantOverrides: { accessibility: true } });
    input.placements.push(
      ...fullAccessible.placements.map((p) => ({ ...p, bayType: 'accessible' })),
    );
    for (const [id, a] of fullAccessible.applicants)
      input.applicantsById.set(id, { ...a, accessibility: true });
    const result = previewMove({ ...input, appId: 'APP-0001', targetLotId: 'LOT-B' });
    expect(result.bayType).toBe('general');
    expect(result.warnings.some((m) => /would use a general bay/.test(m))).toBe(true);
  });

  it('warns (without requiring an override) at or above 90% of general capacity', () => {
    const input = state({ fillCount: 12 }); // LOT-B at 12/13 before the move
    const result = previewMove({ ...input, appId: 'APP-0001', targetLotId: 'LOT-B' });
    expect(result.requiresOverride).toBe(false);
    expect(result.warnings.some((m) => /at \d+% of general car capacity at peak/.test(m))).toBe(
      true,
    );
  });

  it('requires an override reason above 100% of general capacity', () => {
    const input = state({ fillCount: 13 }); // LOT-B already full before the move
    const result = previewMove({ ...input, appId: 'APP-0001', targetLotId: 'LOT-B' });
    expect(result.requiresOverride).toBe(true);
    expect(result.warnings.some((m) => /override reason is required/.test(m))).toBe(true);
  });
});

describe('applyMove', () => {
  it('requires a note', () => {
    const input = state();
    expect(() =>
      applyMove({ ...input, appId: 'APP-0001', targetLotId: 'LOT-B', note: '' }),
    ).toThrow(RuleViolation);
  });

  it('throws when the move is blocked', () => {
    const input = state();
    expect(() =>
      applyMove({ ...input, appId: 'APP-0001', targetLotId: 'LOT-A', note: 'test' }),
    ).toThrow(RuleViolation);
  });

  it('requires an override reason above 100% capacity', () => {
    const input = state({ fillCount: 13 });
    expect(() =>
      applyMove({ ...input, appId: 'APP-0001', targetLotId: 'LOT-B', note: 'admin call' }),
    ).toThrow(RuleViolation);
  });

  it('commits a move with an admin reason, decision record, and updated occupancy', () => {
    const input = state();
    const result = applyMove({
      ...input,
      appId: 'APP-0001',
      targetLotId: 'LOT-B',
      note: 'closer to new desk',
    });
    const p = result.placements.find((x) => x.appId === 'APP-0001');
    expect(p.lotId).toBe('LOT-B');
    expect(p.byAdmin).toBe(true);
    expect(p.decision).toMatchObject({ action: 'move', note: 'closer to new desk' });
    expect(p.reason).toMatch(
      /Placed in Science Lot by the parking administrator: closer to new desk/,
    );
    expect(result.occupancy['LOT-B'].car.load.early).toBe(1);
    expect(result.occupancy['LOT-A'].car.load.early).toBe(0);
  });

  it('commits an over-capacity move once an override reason is supplied', () => {
    const input = state({ fillCount: 13 });
    const result = applyMove({
      ...input,
      appId: 'APP-0001',
      targetLotId: 'LOT-B',
      note: 'urgent reassignment',
      overrideReason: 'admin approved over capacity for one term',
    });
    const p = result.placements.find((x) => x.appId === 'APP-0001');
    expect(p.decision.overrideReason).toBe('admin approved over capacity for one term');
    expect(result.occupancy['LOT-B'].car.over).toBe(true);
  });
});

describe('restorePlacement (undo)', () => {
  it('restores a previous placement and recomputes occupancy without violation', () => {
    const input = state();
    const previous = input.placements.find((p) => p.appId === 'APP-0001');
    const moved = applyMove({
      ...input,
      appId: 'APP-0001',
      targetLotId: 'LOT-B',
      note: 'temporary move',
    });

    const restored = restorePlacement({
      lots,
      placements: moved.placements,
      applicantsById: input.applicantsById,
      config: allocationConfig,
      previous,
    });
    const p = restored.placements.find((x) => x.appId === 'APP-0001');
    expect(p).toEqual(previous);
    expect(restored.occupancy['LOT-A'].car.load.early).toBe(1);
    expect(restored.occupancy['LOT-B'].car.load.early).toBe(0);
  });
});
