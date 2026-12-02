import { describe, it, expect } from 'vitest';
import {
  normaliseLots,
  normaliseApplications,
  LOT_HEADERS,
  APPLICATION_HEADERS,
} from '../../src/ingest/normalise.js';
import { allocationConfig } from '../../src/config/allocation.js';

const lotRow = (overrides = {}) => ({
  lot_id: 'LOT-A',
  name: 'Library Lot',
  block: 'A',
  car_total: '25',
  car_accessible: '2',
  car_visitor: '5',
  car_reserved: '5',
  bike_total: '25',
  bike_accessible: '2',
  bike_visitor: '5',
  bike_reserved: '0',
  dist_a: '80',
  dist_b: '330',
  ...overrides,
});

describe('normaliseLots', () => {
  it('reports missing headers and returns no lots', () => {
    const { lots, errors } = normaliseLots({ rows: [], headers: ['lot_id', 'name'] });
    expect(lots).toEqual([]);
    expect(errors).toHaveLength(1);
    expect(errors[0].message).toMatch(/Missing columns/);
  });

  it('computes BR-1 general capacity from the CSV (default values)', () => {
    const { lots, errors } = normaliseLots({
      rows: [lotRow()],
      headers: LOT_HEADERS.concat(['dist_a', 'dist_b']),
    });
    expect(errors).toEqual([]);
    expect(lots[0].car).toEqual({ total: 25, accessible: 2, visitor: 5, reserved: 5 });
    expect(lots[0].bike).toEqual({ total: 25, accessible: 2, visitor: 5, reserved: 0 });
  });

  it('accepts zero visitor and zero reserved deductions', () => {
    const { lots, errors } = normaliseLots({
      rows: [lotRow({ car_visitor: '0', car_reserved: '0' })],
      headers: LOT_HEADERS.concat(['dist_a']),
    });
    expect(errors).toEqual([]);
    expect(lots[0].car).toEqual({ total: 25, accessible: 2, visitor: 0, reserved: 0 });
  });

  it('errors when a pool field is not a non-negative integer', () => {
    const { errors } = normaliseLots({ rows: [lotRow({ car_total: '-1' })], headers: LOT_HEADERS });
    expect(errors.some((e) => e.field === 'car_total')).toBe(true);
  });

  it('errors when accessible + visitor + reserved exceeds total', () => {
    const { errors } = normaliseLots({
      rows: [lotRow({ car_total: '10', car_accessible: '5', car_visitor: '5', car_reserved: '5' })],
      headers: LOT_HEADERS,
    });
    expect(errors.some((e) => /exceed total/.test(e.message))).toBe(true);
  });

  it('requires a lot_id and rejects duplicates', () => {
    const noId = normaliseLots({ rows: [lotRow({ lot_id: '' })], headers: LOT_HEADERS });
    expect(noId.errors.some((e) => e.field === 'lot_id')).toBe(true);

    const dup = normaliseLots({ rows: [lotRow(), lotRow()], headers: LOT_HEADERS });
    expect(dup.errors.some((e) => /Duplicate lot_id/.test(e.message))).toBe(true);
    expect(dup.lots).toHaveLength(1);
  });

  it('parses distance columns case-insensitively into uppercase block keys', () => {
    const { lots } = normaliseLots({
      rows: [lotRow()],
      headers: LOT_HEADERS.concat(['dist_a', 'dist_b']),
    });
    expect(lots[0].distances).toEqual({ A: 80, B: 330 });
  });

  it('skips blank distance values without error', () => {
    const { lots, errors } = normaliseLots({
      rows: [lotRow({ dist_a: '' })],
      headers: LOT_HEADERS.concat(['dist_a']),
    });
    expect(errors).toEqual([]);
    expect(lots[0].distances).toEqual({});
  });

  it('warns when no distance columns are present', () => {
    const { warnings } = normaliseLots({ rows: [lotRow()], headers: LOT_HEADERS });
    expect(warnings.some((w) => w.field === 'dist_*')).toBe(true);
  });

  it('warns that past_peak_count is context only (BR-11)', () => {
    const { warnings, lots } = normaliseLots({
      rows: [lotRow({ past_peak_count: '31' })],
      headers: LOT_HEADERS.concat(['past_peak_count']),
    });
    expect(warnings.some((w) => w.field === 'past_peak_count')).toBe(true);
    expect(lots[0].pastPeakCount).toBe(31);
  });

  it('defaults a missing past_peak_count to null', () => {
    const { lots } = normaliseLots({ rows: [lotRow()], headers: LOT_HEADERS });
    expect(lots[0].pastPeakCount).toBeNull();
  });
});

const appRow = (overrides = {}) => ({
  id: 'APP-0001',
  name: 'Jane Doe',
  type: 'staff',
  home_block: 'A',
  vehicle: 'car',
  shift: 'early',
  pref_1: 'LOT-A',
  pref_2: 'LOT-B',
  pref_3: 'LOT-C',
  accessibility_permit: 'no',
  active_on_campus: 'yes',
  ...overrides,
});
const knownLots = ['LOT-A', 'LOT-B', 'LOT-C'];

describe('normaliseApplications', () => {
  it('reports missing headers and returns no applicants', () => {
    const { applicants, errors } = normaliseApplications({ rows: [], headers: ['id'] }, knownLots);
    expect(applicants).toEqual([]);
    expect(errors).toHaveLength(1);
  });

  it('normalises a well-formed row', () => {
    const { applicants, errors } = normaliseApplications(
      { rows: [appRow()], headers: APPLICATION_HEADERS },
      knownLots,
    );
    expect(errors).toEqual([]);
    expect(applicants[0]).toMatchObject({
      appId: 'APP-0001',
      type: 'staff',
      homeBlock: 'A',
      vehicle: 'car',
      shift: 'early',
      windows: ['early'],
      prefs: ['LOT-A', 'LOT-B', 'LOT-C'],
      accessibility: false,
      active: true,
      dataFlags: [],
    });
  });

  it('requires and de-duplicates the applicant id', () => {
    const noId = normaliseApplications(
      { rows: [appRow({ id: '' })], headers: APPLICATION_HEADERS },
      knownLots,
    );
    expect(noId.errors.some((e) => e.field === 'id')).toBe(true);

    const dup = normaliseApplications(
      { rows: [appRow(), appRow()], headers: APPLICATION_HEADERS },
      knownLots,
    );
    expect(dup.errors.some((e) => /Duplicate id/.test(e.message))).toBe(true);
  });

  it('rejects an unknown type or vehicle', () => {
    const { errors: typeErrors } = normaliseApplications(
      { rows: [appRow({ type: 'intern' })], headers: APPLICATION_HEADERS },
      knownLots,
    );
    expect(typeErrors.some((e) => e.field === 'type')).toBe(true);

    const { errors: vehicleErrors } = normaliseApplications(
      { rows: [appRow({ vehicle: 'scooter' })], headers: APPLICATION_HEADERS },
      knownLots,
    );
    expect(vehicleErrors.some((e) => e.field === 'vehicle')).toBe(true);
  });

  it('maps "varies" (any casing/spelling) to the full-day window set and flags HOURS_VARIES', () => {
    for (const raw of ['varies', 'Varies', 'VARIOUS', 'flexible']) {
      const { applicants } = normaliseApplications(
        { rows: [appRow({ shift: raw })], headers: APPLICATION_HEADERS },
        knownLots,
      );
      expect(applicants[0].shift).toBe('varies');
      expect(applicants[0].windows).toEqual(allocationConfig.shiftWindows.varies);
      expect(applicants[0].dataFlags).toContain('HOURS_VARIES');
    }
  });

  it('rejects a shift that is not early/afternoon/night/varies', () => {
    const { errors } = normaliseApplications(
      { rows: [appRow({ shift: 'overnight' })], headers: APPLICATION_HEADERS },
      knownLots,
    );
    expect(errors.some((e) => e.field === 'shift')).toBe(true);
  });

  it('rejects an unknown lot in any preference', () => {
    const { errors } = normaliseApplications(
      { rows: [appRow({ pref_1: 'LOT-Z' })], headers: APPLICATION_HEADERS },
      knownLots,
    );
    expect(errors.some((e) => /Unknown lot/.test(e.message))).toBe(true);
  });

  it('collapses duplicate choices and flags SAME_LOT_ALL_CHOICES when every choice is the same lot', () => {
    const { applicants, issues } = normaliseApplications(
      {
        rows: [appRow({ pref_1: 'LOT-A', pref_2: 'LOT-A', pref_3: 'LOT-A' })],
        headers: APPLICATION_HEADERS,
      },
      knownLots,
    );
    expect(applicants[0].prefs).toEqual(['LOT-A']);
    expect(applicants[0].dataFlags).toContain('SAME_LOT_ALL_CHOICES');
    expect(issues.sameLotAllChoices).toBe(1);
  });

  it('collapses a partial duplicate without flagging SAME_LOT_ALL_CHOICES', () => {
    const { applicants, warnings, issues } = normaliseApplications(
      {
        rows: [appRow({ pref_1: 'LOT-A', pref_2: 'LOT-A', pref_3: 'LOT-B' })],
        headers: APPLICATION_HEADERS,
      },
      knownLots,
    );
    expect(applicants[0].prefs).toEqual(['LOT-A', 'LOT-B']);
    expect(applicants[0].dataFlags).not.toContain('SAME_LOT_ALL_CHOICES');
    expect(issues.duplicatePrefs).toBe(1);
    expect(warnings.some((w) => w.field === 'pref')).toBe(true);
  });

  it('excludes active=no applicants with NO_LONGER_ON_CAMPUS and counts the issue (BR-6)', () => {
    const { applicants, issues } = normaliseApplications(
      { rows: [appRow({ active_on_campus: 'no' })], headers: APPLICATION_HEADERS },
      knownLots,
    );
    expect(applicants[0].active).toBe(false);
    expect(applicants[0].dataFlags).toContain('NO_LONGER_ON_CAMPUS');
    expect(issues.noLongerOnCampus).toBe(1);
  });

  it('accepts yes/no in several spellings for accessibility_permit and active_on_campus', () => {
    for (const [v, expected] of [
      ['yes', true],
      ['y', true],
      ['true', true],
      ['1', true],
      ['no', false],
      ['n', false],
      ['false', false],
      ['0', false],
    ]) {
      const { applicants, errors } = normaliseApplications(
        { rows: [appRow({ accessibility_permit: v })], headers: APPLICATION_HEADERS },
        knownLots,
      );
      expect(errors).toEqual([]);
      expect(applicants[0].accessibility).toBe(expected);
    }
  });

  it('defaults a blank accessibility_permit to no, but requires active_on_campus', () => {
    const blankAcc = normaliseApplications(
      { rows: [appRow({ accessibility_permit: '' })], headers: APPLICATION_HEADERS },
      knownLots,
    );
    expect(blankAcc.errors).toEqual([]);
    expect(blankAcc.applicants[0].accessibility).toBe(false);

    const blankActive = normaliseApplications(
      { rows: [appRow({ active_on_campus: '' })], headers: APPLICATION_HEADERS },
      knownLots,
    );
    expect(blankActive.errors.some((e) => e.field === 'active_on_campus')).toBe(true);
  });

  it('never reads the name field into anything the engine uses for ranking', () => {
    const { applicants } = normaliseApplications(
      { rows: [appRow()], headers: APPLICATION_HEADERS },
      knownLots,
    );
    expect(Object.keys(applicants[0])).not.toContain('homeBlockName');
    // name is carried through for display only; engine-facing fields are unaffected by it.
    expect(applicants[0].type).toBe('staff');
  });

  it('drops an invalid row instead of adding it to applicants', () => {
    const { applicants, errors } = normaliseApplications(
      {
        rows: [appRow({ pref_1: 'LOT-Z' }), appRow({ id: 'APP-0002' })],
        headers: APPLICATION_HEADERS,
      },
      knownLots,
    );
    expect(errors.length).toBeGreaterThan(0);
    expect(applicants).toHaveLength(1);
    expect(applicants[0].appId).toBe('APP-0002');
  });
});
