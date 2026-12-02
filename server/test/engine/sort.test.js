import { describe, it, expect } from 'vitest';
import {
  compareIds,
  distanceTo,
  priorityComparator,
  groupComparator,
  lotsByDistance,
} from '../../src/engine/sort.js';
import { allocationConfig } from '../../src/config/allocation.js';

describe('compareIds', () => {
  it('orders deterministically and is not locale dependent', () => {
    expect(compareIds('APP-0001', 'APP-0002')).toBeLessThan(0);
    expect(compareIds('APP-0002', 'APP-0001')).toBeGreaterThan(0);
    expect(compareIds('APP-0001', 'APP-0001')).toBe(0);
  });
});

describe('distanceTo', () => {
  it('reads the distance for a home block', () => {
    expect(distanceTo({ distances: { A: 80 } }, 'A')).toBe(80);
  });

  it('sorts an unknown distance last', () => {
    expect(distanceTo({ distances: {} }, 'Z')).toBe(Number.POSITIVE_INFINITY);
  });
});

describe('priorityComparator', () => {
  const lot = { distances: { A: 80, B: 330 } };

  it('ranks by campus type first (staff > faculty > contractor > student)', () => {
    const cmp = priorityComparator(lot, allocationConfig);
    const staff = { type: 'staff', homeBlock: 'A', appId: 'APP-0002' };
    const student = { type: 'student', homeBlock: 'A', appId: 'APP-0001' };
    expect(cmp(staff, student)).toBeLessThan(0);
  });

  it('breaks a type tie by distance from the lot to the home block', () => {
    const cmp = priorityComparator(lot, allocationConfig);
    const near = { type: 'staff', homeBlock: 'A', appId: 'APP-0002' };
    const far = { type: 'staff', homeBlock: 'B', appId: 'APP-0001' };
    expect(cmp(near, far)).toBeLessThan(0);
  });

  it('breaks a final tie by application id so results are deterministic', () => {
    const cmp = priorityComparator(lot, allocationConfig);
    const first = { type: 'staff', homeBlock: 'A', appId: 'APP-0001' };
    const second = { type: 'staff', homeBlock: 'A', appId: 'APP-0002' };
    expect(cmp(first, second)).toBeLessThan(0);
    expect(cmp(second, first)).toBeGreaterThan(0);
  });
});

describe('groupComparator', () => {
  it('ranks by type then id, ignoring distance', () => {
    const cmp = groupComparator(allocationConfig);
    const staff = { type: 'staff', appId: 'APP-0002' };
    const student = { type: 'student', appId: 'APP-0001' };
    expect(cmp(staff, student)).toBeLessThan(0);
  });
});

describe('lotsByDistance', () => {
  it('orders lots nearest-first, tie-broken by lot id', () => {
    const lots = [
      { lotId: 'LOT-B', distances: { A: 330 } },
      { lotId: 'LOT-A', distances: { A: 80 } },
      { lotId: 'LOT-C', distances: { A: 80 } },
    ];
    expect(lotsByDistance(lots, 'A').map((l) => l.lotId)).toEqual(['LOT-A', 'LOT-C', 'LOT-B']);
  });
});
