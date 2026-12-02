import { describe, it, expect } from 'vitest';
import { resolveDecision, DECISION_ACTIONS } from '../../src/engine/decisions.js';
import { RuleViolation } from '../../src/engine/checks.js';
import { allocationConfig } from '../../src/config/allocation.js';

const lots = [
  {
    lotId: 'LOT-A',
    name: 'Library Lot',
    car: { total: 25, accessible: 2, visitor: 5, reserved: 5 },
    bike: { total: 25, accessible: 2, visitor: 5, reserved: 0 },
  },
];

function setup(placementOverrides, applicantOverrides = {}) {
  const placements = [
    {
      appId: 'APP-0001',
      lotId: null,
      bayType: 'none',
      status: 'unplaced',
      choiceRank: null,
      flags: [],
      reason: 'held',
      unmet: [],
      resolved: false,
      byAdmin: false,
      decision: null,
      ...placementOverrides,
    },
  ];
  const applicantsById = new Map([
    [
      'APP-0001',
      {
        appId: 'APP-0001',
        type: 'student',
        vehicle: 'car',
        shift: 'early',
        windows: ['early'],
        prefs: ['LOT-A'],
        accessibility: false,
        active: true,
        dataFlags: [],
        ...applicantOverrides,
      },
    ],
  ]);
  return { lots, placements, applicantsById, config: allocationConfig };
}

describe('resolveDecision', () => {
  it('requires a non-empty note', () => {
    const input = setup({ status: 'suggested', lotId: 'LOT-A', bayType: 'general' });
    expect(() =>
      resolveDecision({ ...input, appId: 'APP-0001', action: 'accept_suggestion', note: '' }),
    ).toThrow(RuleViolation);
  });

  it('rejects an unknown action', () => {
    const input = setup({});
    expect(() =>
      resolveDecision({ ...input, appId: 'APP-0001', action: 'nope', note: 'ok' }),
    ).toThrow(RuleViolation);
  });

  it('rejects an appId that is not in the allocation', () => {
    const input = setup({});
    expect(() =>
      resolveDecision({ ...input, appId: 'APP-9999', action: 'waitlist', note: 'ok' }),
    ).toThrow(RuleViolation);
  });

  it('exposes the four decision actions', () => {
    expect(DECISION_ACTIONS).toEqual([
      'accept_suggestion',
      'waitlist',
      'confirm_exclusion',
      'reinstate',
    ]);
  });

  it('accept_suggestion turns a suggestion into a confirmed placement', () => {
    const input = setup({ status: 'suggested', lotId: 'LOT-A', bayType: 'general' });
    const result = resolveDecision({
      ...input,
      appId: 'APP-0001',
      action: 'accept_suggestion',
      note: 'admin ok',
    });
    const p = result.placements[0];
    expect(p.status).toBe('placed');
    expect(p.resolved).toBe(true);
    expect(p.byAdmin).toBe(true);
    expect(p.reason).toMatch(/confirmed by the parking administrator/);
  });

  it('accept_suggestion is rejected unless the current status is suggested', () => {
    const input = setup({ status: 'placed', lotId: 'LOT-A', bayType: 'general' });
    expect(() =>
      resolveDecision({ ...input, appId: 'APP-0001', action: 'accept_suggestion', note: 'ok' }),
    ).toThrow(RuleViolation);
  });

  it('waitlist clears the placement and marks it resolved', () => {
    const input = setup({ status: 'placed', lotId: 'LOT-A', bayType: 'general', choiceRank: 1 });
    const result = resolveDecision({
      ...input,
      appId: 'APP-0001',
      action: 'waitlist',
      note: 'space needed elsewhere',
    });
    const p = result.placements[0];
    expect(p.status).toBe('waitlisted');
    expect(p.lotId).toBeNull();
    expect(p.resolved).toBe(true);
  });

  it('waitlist is rejected for an excluded applicant', () => {
    const input = setup({ status: 'excluded' }, { active: false });
    expect(() =>
      resolveDecision({ ...input, appId: 'APP-0001', action: 'waitlist', note: 'ok' }),
    ).toThrow(RuleViolation);
  });

  it('confirm_exclusion only resolves an already-excluded applicant', () => {
    const excluded = setup(
      { status: 'excluded', flags: ['NO_LONGER_ON_CAMPUS'] },
      { active: false },
    );
    const result = resolveDecision({
      ...excluded,
      appId: 'APP-0001',
      action: 'confirm_exclusion',
      note: 'confirmed with HR',
    });
    expect(result.placements[0].resolved).toBe(true);
    expect(result.placements[0].status).toBe('excluded');

    const notExcluded = setup({ status: 'unplaced' });
    expect(() =>
      resolveDecision({
        ...notExcluded,
        appId: 'APP-0001',
        action: 'confirm_exclusion',
        note: 'ok',
      }),
    ).toThrow(RuleViolation);
  });

  it('reinstate reactivates an excluded applicant and returns an applicant patch', () => {
    const input = setup({ status: 'excluded', flags: ['NO_LONGER_ON_CAMPUS'] }, { active: false });
    const result = resolveDecision({
      ...input,
      appId: 'APP-0001',
      action: 'reinstate',
      note: 'confirmed back on campus',
    });
    expect(result.applicantPatch).toEqual({ active: true });
    const p = result.placements[0];
    expect(p.status).toBe('unplaced');
    expect(p.flags).toContain('NEEDS_DECISION');
  });

  it('reinstate is rejected for an applicant who is not excluded', () => {
    const input = setup({ status: 'unplaced' });
    expect(() =>
      resolveDecision({ ...input, appId: 'APP-0001', action: 'reinstate', note: 'ok' }),
    ).toThrow(RuleViolation);
  });
});
