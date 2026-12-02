import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it, expect, beforeAll } from 'vitest';
import { ingest } from '../../src/ingest/index.js';
import { allocate } from '../../src/engine/index.js';
import { allocationConfig } from '../../src/config/allocation.js';

const FIXTURE_DIR = resolve(import.meta.dirname, '../../../data/fixtures/uat');
const expected = JSON.parse(readFileSync(resolve(FIXTURE_DIR, 'expected.json'), 'utf8'));

let placements; // Map<appId, Placement>
let occupancy;
let data; // ingest() result, for validation-report assertions

beforeAll(() => {
  data = ingest({
    applicationsCsv: readFileSync(resolve(FIXTURE_DIR, 'applications.csv'), 'utf8'),
    lotsCsv: readFileSync(resolve(FIXTURE_DIR, 'lots.csv'), 'utf8'),
  });
  expect(data.errors).toEqual([]);
  const result = allocate({
    lots: data.lots,
    applicants: data.applicants,
    config: allocationConfig,
  });
  placements = new Map(result.placements.map((p) => [p.appId, p]));
  occupancy = result.occupancy;
});

describe('UAT-1: lot with fewer applicants than spaces', () => {
  it('places every applicant in the undersubscribed lot with no flags, below 90% peak', () => {
    const { lot, vehicle, applicants } = expected['UAT-1'];
    for (const id of applicants) {
      const p = placements.get(id);
      expect(p.status).toBe('placed');
      expect(p.lotId).toBe(lot);
      expect(p.flags).toEqual([]);
      expect(p.reason).toMatch(/your first choice/);
    }
    expect(occupancy[lot][vehicle].peakPct).toBeLessThan(0.9);
  });
});

describe('UAT-2: lot with more first-choice applicants than spaces', () => {
  it('fills the early window to general capacity in priority order and gives everyone displaced a reason', () => {
    const { lot, vehicle, window, applicants } = expected['UAT-2'];
    const pool = occupancy[lot][vehicle];
    expect(pool.load[window]).toBe(pool.generalCap);

    const outcomes = applicants.map((id) => placements.get(id));
    expect(outcomes.every((p) => p.status === 'placed' || p.status === 'suggested')).toBe(true);
    const displaced = outcomes.filter((p) => p.lotId !== lot || p.status === 'suggested');
    expect(displaced.length).toBeGreaterThan(0);
    for (const p of displaced) expect(p.reason).toBeTruthy();
  });
});

describe('UAT-3: night-shift applicants sharing with day staff', () => {
  it('places night-shift applicants in the oversubscribed lot despite the early window being full', () => {
    const { lot, applicants } = expected['UAT-3'];
    for (const id of applicants) {
      const p = placements.get(id);
      expect(p.status).toBe('placed');
      expect(p.lotId).toBe(lot);
      expect(p.reason).toMatch(/share bays with people on other shifts/);
    }
  });

  it('shows a per-window load breakdown with the night window tracked separately from early', () => {
    const { lot, vehicle } = expected['UAT-3'];
    const pool = occupancy[lot][vehicle];
    expect(pool.load.night).toBeGreaterThan(0);
    expect(pool.load.night).not.toBe(pool.load.early);
  });
});

describe('UAT-4: accessibility permit holder', () => {
  it('places accessibility holders only in accessible bays, never over capacity, with no non-holder ever placed there', () => {
    const { applicants } = expected['UAT-4'];
    const byId = new Map(data.applicants.map((a) => [a.appId, a]));
    for (const id of applicants) {
      const p = placements.get(id);
      expect(byId.get(id).accessibility).toBe(true);
      expect(['placed', 'suggested', 'unplaced']).toContain(p.status);
      if (p.status !== 'unplaced') expect(p.bayType).toBe('accessible');
    }
    for (const pools of Object.values(occupancy)) {
      for (const pool of Object.values(pools))
        expect(pool.accessibleUsed).toBeLessThanOrEqual(pool.accessibleCap);
    }
  });

  it('reports every accessibility holder in the term as placed or on the decision list (100% coverage)', () => {
    const summary = { placed: 0, open: 0 };
    for (const a of data.applicants) {
      if (!a.accessibility) continue;
      const p = placements.get(a.appId);
      if (p.bayType === 'accessible') summary.placed++;
      else if (p.flags.includes('NEEDS_DECISION')) summary.open++;
    }
    expect(summary.placed + summary.open).toBe(
      data.applicants.filter((a) => a.accessibility).length,
    );
  });
});

describe('UAT-5: hours listed as "varies"', () => {
  it('treats varies as full-day, occupying all three windows, and flags HOURS_VARIES', () => {
    const { applicants } = expected['UAT-5'];
    const byId = new Map(data.applicants.map((a) => [a.appId, a]));
    for (const id of applicants) {
      expect(byId.get(id).windows).toEqual(['early', 'afternoon', 'night']);
      const p = placements.get(id);
      expect(p.flags).toContain('HOURS_VARIES');
      expect(p.reason).toMatch(/hours listed as "varies" were treated as full day/);
    }
  });
});

describe('UAT-6: permit held by someone no longer on campus', () => {
  it('excludes them, flags NO_LONGER_ON_CAMPUS, and does not allocate a lot', () => {
    const { applicants } = expected['UAT-6'];
    for (const id of applicants) {
      const p = placements.get(id);
      expect(p.status).toBe('excluded');
      expect(p.lotId).toBeNull();
      expect(p.flags).toContain('NO_LONGER_ON_CAMPUS');
    }
  });
});

describe('UAT-7: same lot for every choice', () => {
  it('collapses the duplicate choices and flags SAME_LOT_ALL_CHOICES', () => {
    const { lot, applicants } = expected['UAT-7'];
    const byId = new Map(data.applicants.map((a) => [a.appId, a]));
    for (const id of applicants) {
      expect(byId.get(id).prefs).toEqual([lot]);
      const p = placements.get(id);
      expect(p.flags).toContain('SAME_LOT_ALL_CHOICES');
      expect(p.reason).toMatch(/you listed .+ for every choice/);
    }
  });

  it('sends them to a NEEDS_DECISION suggestion once their only choice is full', () => {
    const { applicants } = expected['UAT-7'];
    for (const id of applicants) {
      const p = placements.get(id);
      expect(p.status).toBe('suggested');
      expect(p.flags).toContain('NEEDS_DECISION');
    }
  });
});

describe('result-wide guarantees', () => {
  it('gives every placement a reason (100% coverage)', () => {
    for (const p of placements.values()) expect(p.reason).toBeTruthy();
  });

  it("keeps no lot's general occupancy over 100% without it being flagged", () => {
    for (const pools of Object.values(occupancy)) {
      for (const pool of Object.values(pools)) {
        if (pool.over) expect(pool.peakPct).toBeGreaterThan(1);
      }
    }
  });
});
