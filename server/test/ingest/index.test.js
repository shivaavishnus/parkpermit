import { describe, it, expect } from 'vitest';
import { ingest } from '../../src/ingest/index.js';

const LOTS_CSV =
  'lot_id,name,block,car_total,car_accessible,car_visitor,car_reserved,bike_total,bike_accessible,bike_visitor,bike_reserved,dist_a\n' +
  'LOT-A,Library Lot,A,25,2,5,5,25,2,5,0,80\n';

const APPS_CSV =
  'id,name,type,home_block,vehicle,shift,pref_1,pref_2,pref_3,accessibility_permit,active_on_campus\n' +
  'APP-0001,Jane,staff,A,car,early,LOT-A,,,no,yes\n';

describe('ingest', () => {
  it('composes parsing and normalisation for both files', () => {
    const result = ingest({ applicationsCsv: APPS_CSV, lotsCsv: LOTS_CSV });
    expect(result.errors).toEqual([]);
    expect(result.lots).toHaveLength(1);
    expect(result.applicants).toHaveLength(1);
    expect(result.summary).toMatchObject({ lots: 1, applicants: 1, rowsRead: 1 });
  });

  it('aggregates lot and application errors together', () => {
    const result = ingest({ applicationsCsv: 'id\n', lotsCsv: 'lot_id\n' });
    expect(result.errors.length).toBeGreaterThanOrEqual(2);
    expect(result.errors.some((e) => e.file === 'lots')).toBe(true);
    expect(result.errors.some((e) => e.file === 'applications')).toBe(true);
  });

  it('flags an empty lots.csv even when every header is present', () => {
    const header = LOTS_CSV.split('\n')[0] + '\n';
    const result = ingest({ applicationsCsv: APPS_CSV, lotsCsv: header });
    expect(result.errors.some((e) => /lots\.csv has no rows/.test(e.message))).toBe(true);
  });

  it('flags an empty applications.csv even when every header is present', () => {
    const header = APPS_CSV.split('\n')[0] + '\n';
    const result = ingest({ applicationsCsv: header, lotsCsv: LOTS_CSV });
    expect(result.errors.some((e) => /applications\.csv has no rows/.test(e.message))).toBe(true);
  });

  it('surfaces the past-occupancy-context-only issue flag when the column is present (BR-11)', () => {
    const lotsWithPpc = LOTS_CSV.replace('dist_a\n', 'dist_a,past_peak_count\n').replace(
      '80\n',
      '80,31\n',
    );
    const result = ingest({ applicationsCsv: APPS_CSV, lotsCsv: lotsWithPpc });
    expect(result.summary.issues.pastOccupancyContextOnly).toBe(true);
  });
});
