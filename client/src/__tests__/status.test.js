import { describe, expect, it } from 'vitest';
import { lotStatus, pctLabel, poolStatus, ratio, windowStatus } from '../lib/status.js';

describe('status helpers', () => {
  it.each([
    [11, 13, 'ok'], // 85%
    [12, 13, 'risk'], // 92% ≥ 90%
    [13, 13, 'risk'], // 100% is not over
    [14, 13, 'over'], // > 100%
    [0, 0, 'ok'],
    [1, 0, 'over'], // any load on zero capacity
  ])('window %i / %i is %s', (load, cap, expected) => {
    expect(windowStatus(load, cap)).toBe(expected);
  });

  it('takes pool status from the API flags, and the worst pool for a lot', () => {
    expect(poolStatus({ risk: false, over: false })).toBe('ok');
    expect(poolStatus({ risk: true, over: false })).toBe('risk');
    expect(poolStatus({ risk: true, over: true })).toBe('over');
    expect(lotStatus({ car: { risk: true }, bike: { over: true } })).toBe('over');
    expect(lotStatus({ car: { risk: true }, bike: {} })).toBe('risk');
  });

  it('formats ratios, including zero capacity', () => {
    expect(pctLabel(ratio(12, 13))).toBe('92%');
    expect(pctLabel(ratio(1, 0))).toBe('∞%');
  });
});
