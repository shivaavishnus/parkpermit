import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { app } from '../../src/app.js';
import { seedTwoTerms } from '../../src/seed/seedTwoTerms.js';
import { Term } from '../../src/models/Term.js';
import { Permit, ImportRun } from '../../src/models/History.js';
import { AuditEvent } from '../../src/models/AuditEvent.js';
import { startTestDb, stopTestDb, loginAsTestAdmin } from './setup.js';

// E10 read views against the seeded two-term data (Autumn 2026 finalized, Spring 2027 proposed).
let cookie;
let autumn;
let spring;
const get = (path) => request(app).get(path).set('Cookie', cookie);

beforeAll(async () => {
  await startTestDb();
  cookie = await loginAsTestAdmin(app);
  await seedTwoTerms({ log: () => {} });
  autumn = await Term.findOne({ code: '2026-autumn' });
  spring = await Term.findOne({ code: '2027-spring' });
}, 180000);
afterAll(async () => {
  await stopTestDb();
});

describe('E10-S2 review past terms', () => {
  it('lists every term with its results and history counts, newest first', async () => {
    const res = await get('/api/history/terms');
    expect(res.status).toBe(200);
    expect(res.body.items.map((t) => t.name)).toEqual(['Spring 2027', 'Autumn 2026']);
    const a = res.body.items[1];
    expect(a).toMatchObject({
      status: 'finalized',
      applicants: 240,
      placed: 184,
      accessibilityOk: true,
      activePermits: 180, // 4 of the 184 issued were cancelled during the term
      waitlist: 52,
      occupancyReadings: 2400,
    });
    expect(a.inChoicePct).toBeGreaterThan(0.7);
    expect(a.maxPeakPct).toBeLessThanOrEqual(1);
  });

  it("returns a term's permits with usage, without names", async () => {
    const res = await get(`/api/terms/${autumn._id}/permits`);
    expect(res.body.items).toHaveLength(184);
    const p = res.body.items[0];
    expect(p).toMatchObject({ permitId: 'PMT-2026-autumn-0001', status: 'active' });
    expect(p.usage).toMatchObject({ termWeekdays: expect.any(Number) });
    expect(JSON.stringify(res.body)).not.toMatch(/"name"|accessibility/);
  });

  it("returns a term's waitlist in position order", async () => {
    const res = await get(`/api/terms/${autumn._id}/waitlist`);
    expect(res.body.items).toHaveLength(52);
    expect(res.body.items.map((w) => w.position)).toEqual(
      Array.from({ length: 52 }, (_, i) => i + 1),
    );
  });
});

describe("E10-S3 an applicant's history", () => {
  it('shows every term the applicant applied in, with outcome, permit and use', async () => {
    const res = await get('/api/history/applicants/app-0001');
    expect(res.status).toBe(200);
    expect(res.body.appId).toBe('APP-0001');
    expect(res.body.items.map((i) => i.termName)).toEqual(['Spring 2027', 'Autumn 2026']);
    const autumnRow = res.body.items[1];
    expect(autumnRow.outcome.status).toBe('placed');
    expect(autumnRow.permit).toMatchObject({ lotId: autumnRow.outcome.lotId, status: 'active' });
    expect(autumnRow.permit.daysUsed).toEqual(expect.any(Number));
  });

  it('never includes name or accessibility fields', async () => {
    const res = await get('/api/history/applicants/APP-0053');
    const text = JSON.stringify(res.body);
    // The applicant's own reason may say "accessible bay"; no field carries the flag or a name.
    expect(text).not.toMatch(/"accessibility[^"]*"\s*:|"name"\s*:|"bayType"\s*:/);
  });

  it('404s for an unknown applicant', async () => {
    expect((await get('/api/history/applicants/APP-9999')).status).toBe(404);
  });
});

describe('E10-S5 carry-over from the previous term', () => {
  it('compares Spring with Autumn: returning, waitlist, stale permits, accessibility records', async () => {
    const res = await get(`/api/terms/${spring._id}/carry-over`);
    expect(res.status).toBe(200);
    expect(res.body.previousTerm.name).toBe('Autumn 2026');
    expect(res.body.returning.length).toBeGreaterThan(150);
    expect(res.body.previousWaitlist).toHaveLength(52);
    expect(res.body.previousWaitlist.some((w) => w.reapplied)).toBe(true);
    // UAT-6: Autumn permits still active for people marked not on campus in Spring.
    expect(res.body.stalePermits.length).toBeGreaterThan(0);
    for (const p of res.body.stalePermits) expect(p.reason).toMatch(/not on campus/);
    // Every Spring accessibility permit holder has a valid record.
    expect(res.body.accessibilityWithoutRecord).toEqual([]);
  });

  it('lets the admin cancel a stale permit with a note, once, audited', async () => {
    const { body } = await get(`/api/terms/${spring._id}/carry-over`);
    const stale = body.stalePermits[0];
    const url = `/api/terms/${stale.termId}/permits/${stale.permitId}/cancel`;
    const noNote = await request(app).post(url).set('Cookie', cookie).send({});
    expect(noNote.status).toBe(400);

    const res = await request(app)
      .post(url)
      .set('Cookie', cookie)
      .send({ note: 'Left campus in November.' });
    expect(res.status).toBe(200);
    const permit = await Permit.findOne({ permitId: stale.permitId }).lean();
    expect(permit).toMatchObject({ status: 'cancelled', cancelNote: 'Left campus in November.' });
    expect(await AuditEvent.findOne({ action: 'permit:cancel', appId: stale.appId })).toBeTruthy();

    const again = await request(app).post(url).set('Cookie', cookie).send({ note: 'x' });
    expect(again.body.error.code).toBe('RULE_BLOCKED');
    const after = await get(`/api/terms/${spring._id}/carry-over`);
    expect(after.body.stalePermits.map((p) => p.permitId)).not.toContain(stale.permitId);
  });
});

describe('E10-S7 planned vs observed', () => {
  it('pairs planned peaks with gate-count peaks per lot, vehicle and window', async () => {
    const res = await get(`/api/terms/${autumn._id}/planned-vs-observed`);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ days: 10, hasAllocation: true });
    expect(res.body.note).toMatch(/visitors and contractors/);
    expect(res.body.rows).toHaveLength(5 * 2 * 3);
    const row = res.body.rows.find(
      (r) => r.lotId === 'LOT-A' && r.vehicle === 'car' && r.window === 'early',
    );
    expect(row.planned.generalCap).toBe(13);
    expect(row.observed.totalBays).toBe(25);
    expect(row.observed.peak).toBeLessThanOrEqual(25);
    expect(['within', 'near', 'over']).toContain(row.observedState);
  });

  it('returns no observations for a term without gate counts', async () => {
    const res = await get(`/api/terms/${spring._id}/planned-vs-observed`);
    expect(res.body.days).toBe(0);
    expect(res.body.rows.every((r) => r.observed === null)).toBe(true);
  });
});

describe('E10-S8 campus rules', () => {
  it('shows current and published rules and which rules each term ran with', async () => {
    const res = await get('/api/rules');
    expect(res.status).toBe(200);
    expect(res.body.current.typeRank).toEqual({ staff: 0, faculty: 1, contractor: 2, student: 3 });
    expect(res.body.published.priority.order).toEqual([
      'staff',
      'faculty',
      'contractor',
      'student',
    ]);
    expect(res.body.terms).toHaveLength(2);
    expect(res.body.terms.every((t) => t.sameAsCurrent)).toBe(true);
  });
});

describe('E10-S6 seeded imports are logged', () => {
  it('records the seed runs for gate counts and accessibility records', async () => {
    const res = await get('/api/imports');
    expect(res.body['gate-counts'][0]).toMatchObject({ via: 'seed', stored: 2400, rejected: 0 });
    expect(res.body['accessibility-records'][0]).toMatchObject({ via: 'seed', stored: 11 });
    expect(await ImportRun.countDocuments()).toBe(2);
  });
});

describe('E6-S1-T3 move preview responsiveness', () => {
  it('answers each preview within 500 ms on a full 262-applicant term, and every answer matches its inputs', async () => {
    const { body } = await get(`/api/terms/${spring._id}/allocation`);
    const movers = body.placements
      .filter((p) => p.status === 'placed' && p.bayType === 'general')
      .slice(0, 10);
    const timings = [];
    // Rapid changes: each applicant previewed against every other lot in turn.
    for (const p of movers) {
      for (const target of ['LOT-A', 'LOT-B', 'LOT-C', 'LOT-D', 'LOT-E'].filter(
        (l) => l !== p.lotId,
      )) {
        const started = performance.now();
        const res = await request(app)
          .post(`/api/terms/${spring._id}/moves/preview`)
          .set('Cookie', cookie)
          .send({ appId: p.appId, targetLotId: target });
        timings.push(performance.now() - started);
        expect(res.status).toBe(200);
        expect(res.body.target.lotId).toBe(target);
        expect(res.body.source.lotId).toBe(p.lotId);
      }
    }
    timings.sort((a, b) => a - b);
    const p95 = timings[Math.floor(timings.length * 0.95)];
    expect(timings).toHaveLength(40);
    expect(p95).toBeLessThan(500);
  });
});
