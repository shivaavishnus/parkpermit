import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { app } from '../../src/app.js';
import { seedTwoTerms } from '../../src/seed/seedTwoTerms.js';
import { Allocation } from '../../src/models/Allocation.js';
import { Applicant } from '../../src/models/Applicant.js';
import { Term } from '../../src/models/Term.js';
import {
  AccessibilityRecord,
  OccupancyReading,
  Permit,
  PermitUsage,
  WaitlistEntry,
} from '../../src/models/History.js';
import { startTestDb, stopTestDb, loginAsTestAdmin } from './setup.js';

const SLOW = 180000;
let cookie;
let spring;
let autumn;

beforeAll(async () => {
  await startTestDb();
  cookie = await loginAsTestAdmin(app);
  await seedTwoTerms({ log: () => {} });
  autumn = await Term.findOne({ code: '2026-autumn' });
  spring = await Term.findOne({ code: '2027-spring' });
}, SLOW);
afterAll(async () => {
  await stopTestDb();
});

describe('seed:two-terms loads every brief dataset into MongoDB', () => {
  it('stores both terms: Autumn finalized through the admin workflow, Spring as a proposal', async () => {
    expect(autumn.status).toBe('finalized');
    expect(spring.status).toBe('allocated');
    expect(await Applicant.countDocuments({ termId: autumn._id })).toBe(240);
    expect(await Applicant.countDocuments({ termId: spring._id })).toBe(262);
    const hours = await Applicant.findOne({ termId: spring._id, arrivalTime: /^\d\d:\d\d$/ });
    expect(hours.departureTime).toMatch(/^\d\d:\d\d$/);
  });

  it("stores the previous term's permits, usage, hourly occupancy and waitlist", async () => {
    const termId = autumn._id;
    expect(await Permit.countDocuments({ termId })).toBe(184);
    expect(await PermitUsage.countDocuments({ termId })).toBe(184);
    expect(await OccupancyReading.countDocuments({ termId })).toBe(2400);
    expect(await WaitlistEntry.countDocuments({ termId })).toBe(52);

    // The finalized allocation is exactly the issued permits.
    const final = await Allocation.findOne({ termId }).lean();
    const placed = final.placements.filter((p) => p.status === 'placed');
    const permits = await Permit.find({ termId }).lean();
    expect(placed).toHaveLength(permits.length);
    const lotOf = new Map(placed.map((p) => [p.appId, p.lotId]));
    for (const permit of permits) expect(lotOf.get(permit.appId)).toBe(permit.lotId);
  });

  it('stores accessibility records without medical details, one per permit holder', async () => {
    const records = await AccessibilityRecord.find().lean();
    expect(records).toHaveLength(11);
    const fields = Object.keys(records[0]).filter((k) => !k.startsWith('_'));
    expect(fields.sort()).toEqual(
      ['appId', 'issuedBy', 'permitType', 'recordId', 'validFrom', 'validUntil'].sort(),
    );
    const holders = await Applicant.find({ termId: spring._id, accessibility: true }).lean();
    const withRecord = new Set(records.map((r) => r.appId));
    for (const h of holders) expect(withRecord.has(h.appId)).toBe(true);
  });

  it('serves history and campus rules over the API', async () => {
    const res = await request(app).get('/api/history').set('Cookie', cookie);
    expect(res.status).toBe(200);
    expect(res.body.accessibilityRecords).toBe(11);
    expect(res.body.campusRules.priority.order).toEqual([
      'staff',
      'faculty',
      'contractor',
      'student',
    ]);
    const a = res.body.terms.find((t) => t.code === '2026-autumn');
    expect(a).toMatchObject({ permits: 184, usage: 184, occupancyReadings: 2400, waitlist: 52 });
  });

  it("shows the previous term's hourly occupancy on the current term's lot, labelled", async () => {
    const res = await request(app).get(`/api/terms/${spring._id}/lots/LOT-A`).set('Cookie', cookie);
    expect(res.body.pastOccupancy).toMatchObject({
      termName: 'Autumn 2026',
      days: 10,
      note: 'Includes visitors and contractors; context only.',
    });
    expect(res.body.pastOccupancy.car).toHaveLength(24);
  });

  it('exports the previous term without names', async () => {
    const res = await request(app).get(`/api/terms/${autumn._id}/export.csv`).set('Cookie', cookie);
    expect(res.status).toBe(200);
    expect(res.text.split('\n')[0]).not.toMatch(/name/);
  });

  it('skips terms that already exist unless asked to replace them', async () => {
    const result = await seedTwoTerms({ log: () => {} });
    expect(result).toEqual({ '2026-autumn': 'skipped', '2027-spring': 'skipped' });
    expect(await Term.countDocuments()).toBe(2);
  });
});
