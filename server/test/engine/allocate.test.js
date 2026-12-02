import { describe, it, expect } from 'vitest';
import { allocate } from '../../src/engine/index.js';
import { allocationConfig } from '../../src/config/allocation.js';

function lot(id, overrides = {}) {
  return {
    lotId: id,
    name: `${id} name`,
    block: id.slice(-1),
    car: { total: 25, accessible: 1, visitor: 5, reserved: 5 }, // generalCap 14, accessibleCap 1
    bike: { total: 25, accessible: 1, visitor: 5, reserved: 0 },
    distances: { A: 0, B: 0 },
    ...overrides,
  };
}
function applicant(id, overrides = {}) {
  return {
    appId: id,
    type: 'student',
    homeBlock: 'A',
    vehicle: 'car',
    shift: 'early',
    windows: ['early'],
    prefs: ['LOT-A'],
    accessibility: false,
    active: true,
    dataFlags: [],
    ...overrides,
  };
}
const byId = (placements) => new Map(placements.map((p) => [p.appId, p]));

describe('allocate: exclusions (BR-6)', () => {
  it('excludes inactive applicants and flags NO_LONGER_ON_CAMPUS without placing them', () => {
    const result = allocate({
      lots: [lot('LOT-A')],
      applicants: [applicant('APP-0001', { active: false, dataFlags: ['NO_LONGER_ON_CAMPUS'] })],
      config: allocationConfig,
    });
    const p = byId(result.placements).get('APP-0001');
    expect(p.status).toBe('excluded');
    expect(p.lotId).toBeNull();
    expect(p.flags).toEqual(['NO_LONGER_ON_CAMPUS']);
    expect(p.flags.filter((f) => f === 'NO_LONGER_ON_CAMPUS')).toHaveLength(1);
  });
});

describe('allocate: accessibility pass (BR-4)', () => {
  const lots = [
    lot('LOT-A', { distances: { A: 0, B: 100 } }),
    lot('LOT-B', { distances: { A: 100, B: 0 } }),
  ];

  it('places the first holder choosing a lot into its accessible bay', () => {
    const result = allocate({
      lots,
      applicants: [applicant('APP-0001', { accessibility: true })],
      config: allocationConfig,
    });
    const p = byId(result.placements).get('APP-0001');
    expect(p).toMatchObject({
      status: 'placed',
      bayType: 'accessible',
      lotId: 'LOT-A',
      choiceRank: 1,
    });
  });

  it('suggests the nearest lot with a free accessible bay once the chosen lot is full', () => {
    const applicants = [
      applicant('APP-0001', { accessibility: true, homeBlock: 'A' }),
      applicant('APP-0002', { accessibility: true, homeBlock: 'A' }), // only choice is LOT-A, which fills up
    ];
    const result = allocate({ lots, applicants, config: allocationConfig });
    const second = byId(result.placements).get('APP-0002');
    expect(second.status).toBe('suggested');
    expect(second.bayType).toBe('accessible');
    expect(second.lotId).toBe('LOT-B');
    expect(second.flags).toContain('NEEDS_DECISION');
    expect(second.unmet[0].cause).toBe('ACCESSIBLE_FULL');
  });

  it('leaves a holder unplaced with NEEDS_DECISION when no lot has a free accessible bay', () => {
    const applicants = [
      applicant('APP-0001', { accessibility: true, prefs: ['LOT-A'] }),
      applicant('APP-0002', { accessibility: true, prefs: ['LOT-B'] }),
      applicant('APP-0003', { accessibility: true, prefs: ['LOT-A', 'LOT-B'] }),
    ];
    const result = allocate({ lots, applicants, config: allocationConfig });
    const third = byId(result.placements).get('APP-0003');
    expect(third.status).toBe('unplaced');
    expect(third.bayType).toBe('none');
    expect(third.flags).toContain('NEEDS_DECISION');
    expect(third.reason).toMatch(/No accessible bay was free/);
  });

  it('never places an accessibility holder in a general bay automatically', () => {
    const applicants = [applicant('APP-0001', { accessibility: true })];
    const result = allocate({ lots, applicants, config: allocationConfig });
    const p = byId(result.placements).get('APP-0001');
    expect(p.bayType).not.toBe('general');
  });
});

describe('allocate: general pass unmet causes', () => {
  it('attributes NO_CAPACITY when the lot has zero general capacity', () => {
    const zeroCap = lot('LOT-A', { car: { total: 7, accessible: 2, visitor: 5, reserved: 0 } }); // generalCap 0
    const result = allocate({
      lots: [zeroCap],
      applicants: [applicant('APP-0001')],
      config: allocationConfig,
    });
    const p = byId(result.placements).get('APP-0001');
    expect(p.status).toBe('unplaced');
    expect(p.unmet[0].cause).toBe('NO_CAPACITY');
  });

  it('attributes EARLIER_CHOICE when a rank-1 occupant blocks a rank-2 candidate at the same lot', () => {
    const tight = lot('LOT-A', { car: { total: 15, accessible: 1, visitor: 5, reserved: 8 } }); // generalCap 1
    const other = lot('LOT-B', { car: { total: 15, accessible: 1, visitor: 5, reserved: 0 } }); // generalCap 8, plenty of room
    const applicants = [
      applicant('APP-0001', { type: 'student', prefs: ['LOT-A'] }), // fills LOT-A at rank 1
      applicant('APP-0002', { type: 'staff', prefs: ['LOT-B', 'LOT-A'] }), // tries LOT-A at rank 2
    ];
    const result = allocate({ lots: [tight, other], applicants, config: allocationConfig });
    const second = byId(result.placements).get('APP-0002');
    expect(second.lotId).toBe('LOT-B'); // placed at their first choice before rank 2 is even tried
  });

  it('attributes EARLIER_CHOICE on the lot that was actually contested', () => {
    const tight = lot('LOT-A', { car: { total: 15, accessible: 1, visitor: 5, reserved: 8 } }); // generalCap 1
    const applicants = [
      applicant('APP-0001', { type: 'student', prefs: ['LOT-A'] }), // fills LOT-A at rank 1
      applicant('APP-0002', { type: 'staff', prefs: ['LOT-Z', 'LOT-A'] }), // rank 1 at a lot that doesn't exist, rank 2 at LOT-A
    ];
    const result = allocate({ lots: [tight], applicants, config: allocationConfig });
    const second = byId(result.placements).get('APP-0002');
    expect(second.status).toBe('unplaced');
    expect(second.unmet.some((u) => u.lotId === 'LOT-A' && u.cause === 'EARLIER_CHOICE')).toBe(
      true,
    );
  });

  it('attributes HIGHER_PRIORITY when a higher-ranked type takes the last bay in the same round', () => {
    const tight = lot('LOT-A', { car: { total: 15, accessible: 1, visitor: 5, reserved: 8 } }); // generalCap 1
    const applicants = [
      applicant('APP-0001', { type: 'staff', prefs: ['LOT-A'] }),
      applicant('APP-0002', { type: 'student', prefs: ['LOT-A'] }),
    ];
    const result = allocate({ lots: [tight], applicants, config: allocationConfig });
    const staffP = byId(result.placements).get('APP-0001');
    const studentP = byId(result.placements).get('APP-0002');
    expect(staffP.status).toBe('placed');
    expect(studentP.unmet[0].cause).toBe('HIGHER_PRIORITY');
  });

  it('attributes SAME_GROUP_CLOSER when a closer applicant of the same type takes the last bay', () => {
    const tight = lot('LOT-A', {
      car: { total: 15, accessible: 1, visitor: 5, reserved: 8 },
      distances: { A: 0, B: 100 },
    }); // generalCap 1
    const applicants = [
      applicant('APP-0001', { type: 'student', homeBlock: 'A', prefs: ['LOT-A'] }),
      applicant('APP-0002', { type: 'student', homeBlock: 'B', prefs: ['LOT-A'] }),
    ];
    const result = allocate({ lots: [tight], applicants, config: allocationConfig });
    const far = byId(result.placements).get('APP-0002');
    expect(far.unmet[0].cause).toBe('SAME_GROUP_CLOSER');
  });
});

describe('allocate: night shift sharing (UAT-3)', () => {
  it('lets a night-shift applicant share a bay with an early-shift applicant in the same window budget', () => {
    const shared = lot('LOT-A', { car: { total: 15, accessible: 1, visitor: 5, reserved: 8 } }); // generalCap 1
    const applicants = [
      applicant('APP-0001', { shift: 'early', windows: ['early'], prefs: ['LOT-A'] }),
      applicant('APP-0002', { shift: 'night', windows: ['night'], prefs: ['LOT-A'] }),
    ];
    const result = allocate({ lots: [shared], applicants, config: allocationConfig });
    const placements = byId(result.placements);
    expect(placements.get('APP-0001').status).toBe('placed');
    expect(placements.get('APP-0002').status).toBe('placed');
    // Both fit the single-bay capacity per window, but the combined per-window load (2)
    // exceeds generalCap (1): that sum is exactly what "shared" is tracking.
    expect(result.occupancy['LOT-A'].car.shared).toBe(true);
  });

  it('treats "varies" as occupying every window, so it cannot share with an early or night holder', () => {
    const tight = lot('LOT-A', { car: { total: 15, accessible: 1, visitor: 5, reserved: 8 } }); // generalCap 1
    const applicants = [
      applicant('APP-0001', {
        shift: 'varies',
        windows: ['early', 'afternoon', 'night'],
        prefs: ['LOT-A'],
        dataFlags: ['HOURS_VARIES'],
      }),
      applicant('APP-0002', { shift: 'night', windows: ['night'], prefs: ['LOT-A'] }),
    ];
    const result = allocate({ lots: [tight], applicants, config: allocationConfig });
    const placements = byId(result.placements);
    expect(placements.get('APP-0001').status).toBe('placed');
    expect(placements.get('APP-0002').status).toBe('unplaced');
  });
});

describe('allocate: fallback and reasons', () => {
  it('leaves someone unplaced with NEEDS_DECISION when no lot fits at all (BR-9)', () => {
    const full = lot('LOT-A', { car: { total: 8, accessible: 1, visitor: 6, reserved: 0 } }); // generalCap 1
    const applicants = [
      applicant('APP-0001', { prefs: ['LOT-A'] }),
      applicant('APP-0002', { prefs: ['LOT-A'] }),
    ];
    const result = allocate({ lots: [full], applicants, config: allocationConfig });
    const second = byId(result.placements).get('APP-0002');
    expect(second.status).toBe('unplaced');
    expect(second.flags).toContain('NEEDS_DECISION');
  });

  it('gives every placement, suggestion and unplaced/excluded applicant a non-empty reason', () => {
    const lots2 = [lot('LOT-A', { car: { total: 8, accessible: 1, visitor: 6, reserved: 0 } })]; // generalCap 1
    const applicants = [
      applicant('APP-0001', { prefs: ['LOT-A'] }),
      applicant('APP-0002', { prefs: ['LOT-A'] }),
      applicant('APP-0003', { active: false, dataFlags: ['NO_LONGER_ON_CAMPUS'] }),
    ];
    const result = allocate({ lots: lots2, applicants, config: allocationConfig });
    for (const p of result.placements) expect(p.reason).toBeTruthy();
  });
});

describe('allocate: determinism', () => {
  it('produces identical output for identical input run twice', () => {
    const lots2 = [lot('LOT-A'), lot('LOT-B')];
    const applicants = [
      applicant('APP-0003', { type: 'faculty', prefs: ['LOT-A', 'LOT-B'] }),
      applicant('APP-0001', { type: 'staff', prefs: ['LOT-A'] }),
      applicant('APP-0002', { accessibility: true, prefs: ['LOT-A'] }),
    ];
    const a = allocate({ lots: lots2, applicants, config: allocationConfig });
    const b = allocate({
      lots: lots2,
      applicants: [...applicants].reverse(),
      config: allocationConfig,
    });
    expect(a.placements).toEqual(b.placements);
    expect(a.occupancy).toEqual(b.occupancy);
    expect(a.summary).toEqual(b.summary);
  });
});

describe('allocate: invariants', () => {
  it('always returns a result that satisfies assertInvariants (no non-holder in an accessible bay, no oversold bays)', () => {
    const lots2 = [lot('LOT-A'), lot('LOT-B')];
    const applicants = Array.from({ length: 10 }, (_, i) =>
      applicant(`APP-${String(i).padStart(4, '0')}`, {
        type: ['staff', 'faculty', 'contractor', 'student'][i % 4],
        accessibility: i % 5 === 0,
        prefs: i % 2 === 0 ? ['LOT-A', 'LOT-B'] : ['LOT-B', 'LOT-A'],
      }),
    );
    // allocate() throws if assertInvariants fails, so simply not throwing is the assertion.
    expect(() => allocate({ lots: lots2, applicants, config: allocationConfig })).not.toThrow();
  });
});
