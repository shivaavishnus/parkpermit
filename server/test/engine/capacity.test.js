import { describe, it, expect } from 'vitest';
import { poolCapacity, buildCapacity } from '../../src/engine/capacity.js';
import { allocationConfig } from '../../src/config/allocation.js';

describe('poolCapacity (BR-1)', () => {
  it('computes default capacity: 25 - 2 - 5 - 5 = 13', () => {
    expect(poolCapacity({ total: 25, accessible: 2, visitor: 5, reserved: 5 })).toEqual({
      generalCap: 13,
      accessibleCap: 2,
    });
  });

  it('computes default bike capacity: 25 - 2 - 5 - 0 = 18', () => {
    expect(poolCapacity({ total: 25, accessible: 2, visitor: 5, reserved: 0 })).toEqual({
      generalCap: 18,
      accessibleCap: 2,
    });
  });

  it('handles zero visitor and zero reserved deductions', () => {
    expect(poolCapacity({ total: 25, accessible: 2, visitor: 0, reserved: 0 })).toEqual({
      generalCap: 23,
      accessibleCap: 2,
    });
  });

  it('never returns a negative general capacity, even if deductions exceed total', () => {
    expect(poolCapacity({ total: 10, accessible: 5, visitor: 5, reserved: 5 }).generalCap).toBe(0);
  });

  it('never returns a negative accessible capacity', () => {
    expect(poolCapacity({ total: 10, accessible: -2, visitor: 0, reserved: 0 }).accessibleCap).toBe(
      0,
    );
  });
});

describe('buildCapacity', () => {
  const lots = [
    {
      lotId: 'LOT-A',
      car: { total: 25, accessible: 2, visitor: 5, reserved: 5 },
      bike: { total: 25, accessible: 2, visitor: 5, reserved: 0 },
    },
  ];

  it('builds one empty pool per lot and vehicle with zeroed per-window load', () => {
    const state = buildCapacity(lots, allocationConfig);
    expect(state['LOT-A'].car).toMatchObject({
      generalCap: 13,
      accessibleCap: 2,
      accessibleUsed: 0,
    });
    expect(state['LOT-A'].car.load).toEqual({ early: 0, afternoon: 0, night: 0 });
    expect(state['LOT-A'].bike).toMatchObject({ generalCap: 18, accessibleCap: 2 });
    expect(state['LOT-A'].car.members).toEqual([]);
  });
});
