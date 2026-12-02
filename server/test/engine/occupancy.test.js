import { describe, it, expect } from 'vitest';
import { computeOccupancy, lotFlags } from '../../src/engine/occupancy.js';
import { allocationConfig } from '../../src/config/allocation.js';

const lots = [
  {
    lotId: 'LOT-A',
    car: { total: 25, accessible: 2, visitor: 5, reserved: 5 }, // generalCap 13
    bike: { total: 25, accessible: 2, visitor: 5, reserved: 0 }, // generalCap 18
  },
];

function applicant(id, overrides = {}) {
  return { appId: id, vehicle: 'car', windows: ['early'], ...overrides };
}

describe('computeOccupancy', () => {
  it('starts every pool at zero load with no permits', () => {
    const occ = computeOccupancy({
      lots,
      placements: [],
      applicantsById: new Map(),
      config: allocationConfig,
    });
    expect(occ['LOT-A'].car).toMatchObject({
      generalCap: 13,
      accessibleCap: 2,
      permits: 0,
      peak: 0,
      peakPct: 0,
      risk: false,
      over: false,
      shared: false,
    });
  });

  it('counts placed and suggested applicants toward load and permits, but not unplaced/excluded', () => {
    const applicantsById = new Map([
      ['APP-0001', applicant('APP-0001')],
      ['APP-0002', applicant('APP-0002')],
      ['APP-0003', applicant('APP-0003')],
    ]);
    const placements = [
      { appId: 'APP-0001', lotId: 'LOT-A', bayType: 'general', status: 'placed' },
      { appId: 'APP-0002', lotId: 'LOT-A', bayType: 'general', status: 'suggested' },
      { appId: 'APP-0003', lotId: 'LOT-A', bayType: 'general', status: 'unplaced' },
    ];
    const occ = computeOccupancy({ lots, placements, applicantsById, config: allocationConfig });
    expect(occ['LOT-A'].car.permits).toBe(2);
    expect(occ['LOT-A'].car.load.early).toBe(2);
  });

  it('tracks accessible usage separately from general load', () => {
    const applicantsById = new Map([['APP-0001', applicant('APP-0001')]]);
    const placements = [
      { appId: 'APP-0001', lotId: 'LOT-A', bayType: 'accessible', status: 'placed' },
    ];
    const occ = computeOccupancy({ lots, placements, applicantsById, config: allocationConfig });
    expect(occ['LOT-A'].car.accessibleUsed).toBe(1);
    expect(occ['LOT-A'].car.load.early).toBe(0);
  });

  it('flags OVERCROWDING_RISK at >= 90% of general capacity (BR-8)', () => {
    const applicantsById = new Map(
      Array.from({ length: 12 }, (_, i) => [`APP-${i}`, applicant(`APP-${i}`)]),
    );
    const placements = Array.from({ length: 12 }, (_, i) => ({
      appId: `APP-${i}`,
      lotId: 'LOT-A',
      bayType: 'general',
      status: 'placed',
    }));
    const occ = computeOccupancy({ lots, placements, applicantsById, config: allocationConfig });
    // 12/13 = 92.3% >= 90%
    expect(occ['LOT-A'].car.risk).toBe(true);
    expect(occ['LOT-A'].car.over).toBe(false);
  });

  it('flags over-capacity above 100% of general capacity', () => {
    const applicantsById = new Map(
      Array.from({ length: 14 }, (_, i) => [`APP-${i}`, applicant(`APP-${i}`)]),
    );
    const placements = Array.from({ length: 14 }, (_, i) => ({
      appId: `APP-${i}`,
      lotId: 'LOT-A',
      bayType: 'general',
      status: 'placed',
    }));
    const occ = computeOccupancy({ lots, placements, applicantsById, config: allocationConfig });
    expect(occ['LOT-A'].car.over).toBe(true);
  });

  it('marks a pool as shared when a night shift and a day shift occupy the same general bay', () => {
    const applicantsById = new Map([
      ['APP-0001', applicant('APP-0001', { windows: ['early'] })],
      ['APP-0002', applicant('APP-0002', { windows: ['night'] })],
    ]);
    // Both share one bay in different windows; sum of loads (2) can exceed generalCap only
    // when capacity is small enough, so use a near-zero-capacity lot to exercise the flag.
    const tightLots = [
      {
        lotId: 'LOT-A',
        car: { total: 7, accessible: 2, visitor: 4, reserved: 0 },
        bike: lots[0].bike,
      },
    ]; // generalCap 1
    const placements = [
      { appId: 'APP-0001', lotId: 'LOT-A', bayType: 'general', status: 'placed' },
      { appId: 'APP-0002', lotId: 'LOT-A', bayType: 'general', status: 'placed' },
    ];
    const occ = computeOccupancy({
      lots: tightLots,
      placements,
      applicantsById,
      config: allocationConfig,
    });
    expect(occ['LOT-A'].car.shared).toBe(true);
  });

  it('reports peakPct as Infinity when a lot has zero general capacity but is occupied', () => {
    const zeroCapLots = [
      {
        lotId: 'LOT-A',
        car: { total: 7, accessible: 2, visitor: 5, reserved: 0 },
        bike: lots[0].bike,
      },
    ]; // generalCap 0
    const applicantsById = new Map([['APP-0001', applicant('APP-0001')]]);
    const placements = [
      { appId: 'APP-0001', lotId: 'LOT-A', bayType: 'general', status: 'placed' },
    ];
    const occ = computeOccupancy({
      lots: zeroCapLots,
      placements,
      applicantsById,
      config: allocationConfig,
    });
    expect(occ['LOT-A'].car.peakPct).toBe(Infinity);
    expect(occ['LOT-A'].car.over).toBe(true);
  });
});

describe('lotFlags', () => {
  it('flags OVERCROWDING_RISK and OVER_CAPACITY when any pool in the lot triggers them', () => {
    const lotOcc = {
      car: { risk: true, over: false },
      bike: { risk: false, over: true },
    };
    expect(lotFlags(lotOcc)).toEqual(['OVERCROWDING_RISK', 'OVER_CAPACITY']);
  });

  it('returns no flags for a healthy lot', () => {
    const lotOcc = { car: { risk: false, over: false }, bike: { risk: false, over: false } };
    expect(lotFlags(lotOcc)).toEqual([]);
  });
});
