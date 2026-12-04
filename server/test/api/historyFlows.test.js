import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach } from 'vitest';
import request from 'supertest';
import { app } from '../../src/app.js';
import { env } from '../../src/config/env.js';
import {
  Permit,
  WaitlistEntry,
  AccessibilityRecord,
  OccupancyReading,
} from '../../src/models/History.js';
import { AuditEvent } from '../../src/models/AuditEvent.js';
import { feedKeyMatches } from '../../src/routes/imports.js';
import { startTestDb, stopTestDb, clearTestDb, loginAsTestAdmin } from './setup.js';

const LOTS_CSV =
  'lot_id,name,block,car_total,car_accessible,car_visitor,car_reserved,bike_total,bike_accessible,bike_visitor,bike_reserved,dist_a\n' +
  'LOT-A,Library Lot,A,2,1,0,0,1,0,0,0,80\n' +
  'LOT-B,Science Lot,B,1,0,0,0,1,0,0,0,200\n';

// APP-0001 staff → LOT-A's one general bay; APP-0003 faculty → suggested LOT-B (accepted);
// APP-0002 student, same lot every choice → unplaced → waitlisted; APP-0004 holder → LOT-A accessible.
const APPS_CSV =
  'id,name,type,home_block,vehicle,shift,pref_1,pref_2,pref_3,accessibility_permit,active_on_campus\n' +
  'APP-0001,Zed Quill,staff,A,car,early,LOT-A,,,no,yes\n' +
  'APP-0002,Yan Brook,student,A,car,early,LOT-A,LOT-A,LOT-A,no,yes\n' +
  'APP-0003,Wil Moss,faculty,A,car,early,LOT-A,,,no,yes\n' +
  'APP-0004,Vee Lark,student,A,car,early,LOT-A,,,yes,yes\n';

let cookie;
const post = (path, body) => request(app).post(path).set('Cookie', cookie).send(body);
const put = (path, body) => request(app).put(path).set('Cookie', cookie).send(body);
const get = (path) => request(app).get(path).set('Cookie', cookie);

beforeAll(async () => {
  await startTestDb();
});
afterAll(async () => {
  await stopTestDb();
});
beforeEach(async () => {
  await clearTestDb();
  cookie = await loginAsTestAdmin(app);
});

async function term(body = { name: 'Autumn 2026', startsOn: '2026-09-01', endsOn: '2027-02-26' }) {
  const res = await post('/api/terms', body);
  expect(res.status).toBe(201);
  return res.body;
}
async function upload(termId, { lots = true, apps = APPS_CSV } = {}) {
  let req = request(app)
    .post(`/api/terms/${termId}/upload`)
    .set('Cookie', cookie)
    .attach('applications', Buffer.from(apps), 'applications.csv');
  if (lots) req = req.attach('lots', Buffer.from(LOTS_CSV), 'lots.csv');
  return req;
}
async function finalizedTerm() {
  const t = await term();
  await upload(t.id);
  await post(`/api/terms/${t.id}/allocation/run`);
  const { body: dec } = await get(`/api/terms/${t.id}/decisions`);
  for (const d of dec.items) {
    await post(`/api/terms/${t.id}/decisions/${d.appId}/resolve`, {
      action: d.status === 'suggested' ? 'accept_suggestion' : 'waitlist',
      note: 'Term close.',
    });
  }
  for (const lot of ['LOT-A', 'LOT-B']) await post(`/api/terms/${t.id}/lots/${lot}/approve`, {});
  const fin = await post(`/api/terms/${t.id}/finalize`, {});
  expect(fin.status).toBe(200);
  return { ...t, finalize: fin.body };
}

describe('E10-S1 finalize builds history', () => {
  it('creates one permit per placed applicant and the waitlist by priority', async () => {
    const t = await finalizedTerm();
    expect(t.finalize.history).toEqual({ permits: 3, waitlist: 1 });

    const permits = await Permit.find({ termId: t.id }).sort({ permitId: 1 }).lean();
    expect(permits.map((p) => [p.appId, p.lotId, p.bayType])).toEqual([
      ['APP-0001', 'LOT-A', 'general'],
      ['APP-0003', 'LOT-B', 'general'],
      ['APP-0004', 'LOT-A', 'accessible'],
    ]);
    expect(permits[0]).toMatchObject({
      status: 'active',
      source: 'finalize',
      validFrom: '2026-09-01',
      validTo: '2027-02-26',
      vehicle: 'car',
    });
    expect(permits[0].permitId).toMatch(/^PMT-[a-f0-9]{6}-0001$/);

    const wait = await WaitlistEntry.find({ termId: t.id }).lean();
    expect(wait).toHaveLength(1);
    expect(wait[0]).toMatchObject({ appId: 'APP-0002', position: 1, requestedLot: 'LOT-A' });
    expect(wait[0].reason).toMatch(/Term close/);

    const audit = await AuditEvent.findOne({ termId: t.id, action: 'finalize' }).lean();
    expect(audit.after.history).toEqual({ permits: 3, waitlist: 1 });
  });
});

describe('E10-S4 manage lots in the app', () => {
  it('lists lots with general capacity', async () => {
    const t = await term();
    await upload(t.id);
    const res = await get(`/api/terms/${t.id}/lots`);
    expect(res.body.items[0]).toMatchObject({
      lotId: 'LOT-A',
      car: { total: 2, accessible: 1, general: 1 },
    });
  });

  it('edits a lot with upload validation, audits it and marks the proposal stale', async () => {
    const t = await term();
    await upload(t.id);
    await post(`/api/terms/${t.id}/allocation/run`);

    const bad = await put(`/api/terms/${t.id}/lots/LOT-B`, { car: { visitor: 5 } });
    expect(bad.status).toBe(400);
    expect(bad.body.error.message).toMatch(/exceed total/);

    const neg = await put(`/api/terms/${t.id}/lots/LOT-B`, { car: { accessible: -1 } });
    expect(neg.status).toBe(400);

    const ok = await put(`/api/terms/${t.id}/lots/LOT-B`, {
      car: { total: 3 },
      note: 'New row painted.',
    });
    expect(ok.status).toBe(200);
    expect(ok.body.car).toMatchObject({ total: 3, general: 3 });

    const audit = await AuditEvent.findOne({ termId: t.id, action: 'lot:update' }).lean();
    expect(audit).toMatchObject({ lotId: 'LOT-B', note: 'New row painted.' });
    expect(audit.before.car.total).toBe(1);

    const alloc = await get(`/api/terms/${t.id}/allocation`);
    expect(alloc.body.stale).toBe(true);
    await post(`/api/terms/${t.id}/allocation/run`);
    expect((await get(`/api/terms/${t.id}/allocation`)).body.stale).toBe(false);
  });

  it('refuses edits to a finalized term and unknown lots', async () => {
    const t = await finalizedTerm();
    expect((await put(`/api/terms/${t.id}/lots/LOT-A`, { name: 'X' })).status).toBe(409);
    const other = await term({ name: 'Other' });
    await upload(other.id);
    expect((await put(`/api/terms/${other.id}/lots/LOT-Z`, { name: 'X' })).status).toBe(404);
  });
});

describe('E10-S5 start from the previous term', () => {
  it('copies lots so only applications are uploaded', async () => {
    const prev = await finalizedTerm();
    const next = await term({ name: 'Spring 2027', fromTermId: prev.id, startsOn: '2027-03-01' });
    expect(next).toMatchObject({ lotCount: 2, previousTermId: prev.id, status: 'draft' });

    const res = await upload(next.id, { lots: false });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ lotsFrom: 'term', canAllocate: true });
    expect(res.body.summary.lots).toBe(2);
  });

  it('reports returning applicants, the old waitlist and accessibility records', async () => {
    const prev = await finalizedTerm();
    const next = await term({ name: 'Spring 2027', fromTermId: prev.id, startsOn: '2027-03-01' });
    // APP-0001 left campus (still holds an active permit); APP-0002 reapplies from the waitlist.
    const apps = APPS_CSV.replace(
      'APP-0001,Zed Quill,staff,A,car,early,LOT-A,,,no,yes',
      'APP-0001,Zed Quill,staff,A,car,early,LOT-A,,,no,no',
    );
    await upload(next.id, { lots: false, apps });
    await AccessibilityRecord.create({
      recordId: 'ACC-1',
      appId: 'APP-0004',
      permitType: 'accessibility parking',
      validFrom: '2025-01-01',
      validUntil: '2027-01-31',
      issuedBy: 'Campus Accessibility Office',
    });

    const res = await get(`/api/terms/${next.id}/carry-over`);
    expect(res.body.previousTerm.id).toBe(prev.id);
    expect(res.body.returning).toEqual(['APP-0001', 'APP-0002', 'APP-0003', 'APP-0004']);
    expect(res.body.previousWaitlist).toEqual([
      expect.objectContaining({ appId: 'APP-0002', reapplied: true }),
    ]);
    expect(res.body.stalePermits.map((p) => p.appId)).toEqual(['APP-0001']);
    // The record expired before 2027-03-01.
    expect(res.body.accessibilityWithoutRecord).toEqual(['APP-0004']);
  });
});

describe('E10-S6 imports', () => {
  it('imports gate counts, rejecting bad rows with their row numbers', async () => {
    await finalizedTerm();
    const csv =
      'date,lot_id,vehicle,hour,observed_count\n' +
      '2026-10-05,LOT-A,car,8,2\n' +
      '2026-10-05,LOT-A,car,9,3\n' +
      '2026-10-05,LOT-Z,car,9,3\n' +
      '2030-01-01,LOT-A,car,9,3\n' +
      '2026-10-05,LOT-A,bus,9,3\n' +
      '2026-10-05,LOT-A,car,24,3\n';
    const res = await request(app)
      .post('/api/imports/gate-counts')
      .set('Cookie', cookie)
      .attach('file', Buffer.from(csv), 'gate.csv');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ via: 'admin', rowsRead: 6, stored: 2, rejected: 4 });
    expect(res.body.problems.map((p) => p.row)).toEqual([4, 5, 6, 7]);
    const r = await OccupancyReading.findOne({ hour: 8 }).lean();
    expect(r.countIncludes).toBe('permit holders, visitors and contractors');

    // Re-sending the same hour replaces it rather than duplicating it.
    await request(app)
      .post('/api/imports/gate-counts')
      .set('Cookie', cookie)
      .attach(
        'file',
        Buffer.from('date,lot_id,vehicle,hour,observed_count\n2026-10-05,LOT-A,car,8,1\n'),
        'g.csv',
      );
    expect(await OccupancyReading.countDocuments({ hour: 8 })).toBe(1);
    expect((await OccupancyReading.findOne({ hour: 8 }).lean()).observedCount).toBe(1);
  });

  it('keeps only allowed accessibility fields and reports dropped columns', async () => {
    const csv =
      'record_id,applicant_id,permit_type,valid_from,valid_until,issued_by,diagnosis\n' +
      'ACC-1,APP-0004,accessibility parking,2026-01-01,2028-01-01,Campus Accessibility Office,should-not-be-stored\n' +
      'ACC-2,APP-0005,accessibility parking,2026-01-01,2025-01-01,Campus Accessibility Office,x\n';
    const res = await request(app)
      .post('/api/imports/accessibility-records')
      .set('Cookie', cookie)
      .attach('file', Buffer.from(csv), 'acc.csv');
    expect(res.body).toMatchObject({ stored: 1, rejected: 1, droppedColumns: ['diagnosis'] });
    const stored = await AccessibilityRecord.findOne({ recordId: 'ACC-1' }).lean();
    expect(JSON.stringify(stored)).not.toMatch(/should-not-be-stored|diagnosis/);
  });

  it('lists import runs and requires a session', async () => {
    expect((await request(app).get('/api/imports')).status).toBe(401);
    const res = await get('/api/imports');
    expect(res.body).toEqual({ 'gate-counts': [], 'accessibility-records': [] });
  });

  describe('gate-count feed', () => {
    const original = env.feedKey;
    afterEach(() => {
      env.feedKey = original;
    });
    const reading = {
      date: '2026-10-06',
      lot_id: 'LOT-A',
      vehicle: 'car',
      hour: 7,
      observed_count: 1,
    };

    it('is off when no feed key is configured', async () => {
      env.feedKey = '';
      const res = await request(app)
        .post('/api/feeds/gate-counts')
        .set('X-Feed-Key', 'anything')
        .send({ readings: [reading] });
      expect(res.status).toBe(401);
    });

    it('accepts readings with the right key only', async () => {
      await finalizedTerm();
      env.feedKey = 'test-feed-key';
      const wrong = await request(app)
        .post('/api/feeds/gate-counts')
        .set('X-Feed-Key', 'nope')
        .send({ readings: [reading] });
      expect(wrong.status).toBe(401);
      const ok = await request(app)
        .post('/api/feeds/gate-counts')
        .set('X-Feed-Key', 'test-feed-key')
        .send({ readings: [reading] });
      expect(ok.status).toBe(200);
      expect(ok.body).toMatchObject({ via: 'feed', stored: 1 });
    });

    it('compares keys safely', () => {
      expect(feedKeyMatches('a', 'a')).toBe(true);
      expect(feedKeyMatches('a', 'b')).toBe(false);
      expect(feedKeyMatches('', '')).toBe(false);
      expect(feedKeyMatches(undefined, 'a')).toBe(false);
    });
  });
});
