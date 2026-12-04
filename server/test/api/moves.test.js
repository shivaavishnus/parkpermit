import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import { app } from '../../src/app.js';
import { AuditEvent } from '../../src/models/AuditEvent.js';
import { startTestDb, stopTestDb, clearTestDb, loginAsTestAdmin } from './setup.js';

const LOTS_CSV =
  'lot_id,name,block,car_total,car_accessible,car_visitor,car_reserved,bike_total,bike_accessible,bike_visitor,bike_reserved,dist_a\n' +
  'LOT-A,Library Lot,A,1,0,0,0,1,0,0,0,80\n' +
  'LOT-B,Science Lot,B,1,0,0,0,1,0,0,0,200\n' +
  'LOT-C,Commuter Lot,C,2,0,0,0,2,0,0,0,300\n';

// APP-0001 (staff) takes LOT-A's only general car bay. APP-0002 (student, same-lot-all-choices
// for LOT-A) falls back to LOT-B as `suggested`. APP-0005 is `excluded` as no longer on campus.
const APPS_CSV =
  'id,name,type,home_block,vehicle,shift,pref_1,pref_2,pref_3,accessibility_permit,active_on_campus\n' +
  'APP-0001,A,staff,A,car,early,LOT-A,,,no,yes\n' +
  'APP-0002,B,student,A,car,early,LOT-A,LOT-A,LOT-A,no,yes\n' +
  'APP-0005,E,staff,A,car,early,LOT-A,,,no,no\n';

let cookie;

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

async function createAllocatedTerm() {
  const createRes = await request(app)
    .post('/api/terms')
    .set('Cookie', cookie)
    .send({ name: 'Fall 2026' });
  const termId = createRes.body.id;
  await request(app)
    .post(`/api/terms/${termId}/upload`)
    .set('Cookie', cookie)
    .attach('applications', Buffer.from(APPS_CSV), 'applications.csv')
    .attach('lots', Buffer.from(LOTS_CSV), 'lots.csv');
  const run = await request(app).post(`/api/terms/${termId}/allocation/run`).set('Cookie', cookie);
  return { termId, version: run.body.version };
}

describe('POST /api/terms/:termId/moves/preview (E6-S1)', () => {
  it('requires a session', async () => {
    const { termId } = await createAllocatedTerm();
    const res = await request(app)
      .post(`/api/terms/${termId}/moves/preview`)
      .send({ appId: 'APP-0001', targetLotId: 'LOT-B' });
    expect(res.status).toBe(401);
  });

  it('previews before/after occupancy for source and target without saving', async () => {
    const { termId } = await createAllocatedTerm();
    const res = await request(app)
      .post(`/api/terms/${termId}/moves/preview`)
      .set('Cookie', cookie)
      .send({ appId: 'APP-0001', targetLotId: 'LOT-B' });

    expect(res.status).toBe(200);
    expect(res.body.allowed).toBe(true);
    expect(res.body.source).toMatchObject({ lotId: 'LOT-A' });
    expect(res.body.target).toMatchObject({ lotId: 'LOT-B' });
    // LOT-B already holds APP-0002's suggested fallback placement.
    expect(res.body.target.before.load.early).toBe(1);
    expect(res.body.target.after.load.early).toBe(2);

    // Nothing was written.
    const after = await request(app).get(`/api/terms/${termId}/allocation`).set('Cookie', cookie);
    expect(after.body.placements.find((p) => p.appId === 'APP-0001').lotId).toBe('LOT-A');
  });

  it('warns and requires an override when the target would exceed general capacity', async () => {
    const { termId } = await createAllocatedTerm();
    const res = await request(app)
      .post(`/api/terms/${termId}/moves/preview`)
      .set('Cookie', cookie)
      .send({ appId: 'APP-0001', targetLotId: 'LOT-B' });

    // LOT-B already holds APP-0002's suggested fallback placement, so it's at capacity.
    expect(res.body.target.after.over).toBe(true);
    expect(res.body.requiresOverride).toBe(true);
  });

  it('blocks an accessible-bay violation with an explanation (E6-S2-T1)', async () => {
    const { termId } = await createAllocatedTerm();
    // APP-0002 is not an accessibility holder; forcing an accessible bay is blocked outright.
    const res = await request(app)
      .post(`/api/terms/${termId}/moves/preview`)
      .set('Cookie', cookie)
      .send({ appId: 'APP-0002', targetLotId: 'LOT-A', bayType: 'accessible' });

    expect(res.body.allowed).toBe(false);
    expect(res.body.blocking[0]).toMatch(/accessibility permit holders/i);
  });
});

describe('POST /api/terms/:termId/moves (E6-S2)', () => {
  it('commits a move, reopens approval and writes an audit event', async () => {
    const { termId, version } = await createAllocatedTerm();
    // APP-0002 starts `suggested` in LOT-B (fallback); move it on to the empty LOT-C instead.
    const res = await request(app).post(`/api/terms/${termId}/moves`).set('Cookie', cookie).send({
      appId: 'APP-0002',
      targetLotId: 'LOT-C',
      note: 'closer to home',
      expectedVersion: version,
    });
    expect(res.status).toBe(200);
    expect(res.body.version).toBe(version + 1);
    const moved = res.body.placements.find((p) => p.appId === 'APP-0002');
    expect(moved.lotId).toBe('LOT-C');
    expect(moved.status).toBe('placed');

    const dashboard = await request(app)
      .get(`/api/terms/${termId}/allocation`)
      .set('Cookie', cookie);
    expect(dashboard.body.lots['LOT-C'].approval.approved).toBe(false);

    const events = await AuditEvent.find({ termId, appId: 'APP-0002' }).lean();
    expect(events).toHaveLength(1);
    expect(events[0].action).toBe('move');
    expect(events[0].after.lotId).toBe('LOT-C');
  });

  it('rejects a stale expectedVersion with CONFLICT_VERSION', async () => {
    const { termId, version } = await createAllocatedTerm();
    const res = await request(app)
      .post(`/api/terms/${termId}/moves`)
      .set('Cookie', cookie)
      .send({
        appId: 'APP-0001',
        targetLotId: 'LOT-B',
        note: 'try it',
        expectedVersion: version + 1,
      });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('CONFLICT_VERSION');
  });

  it('requires an override reason when the move exceeds general capacity', async () => {
    const { termId, version } = await createAllocatedTerm();
    const res = await request(app)
      .post(`/api/terms/${termId}/moves`)
      .set('Cookie', cookie)
      .send({ appId: 'APP-0001', targetLotId: 'LOT-B', note: 'try it', expectedVersion: version });
    expect(res.status).toBe(409);
    expect(res.body.error.message).toMatch(/override reason/i);

    // Nothing persisted or audited for the rejected attempt.
    const dashboard = await request(app)
      .get(`/api/terms/${termId}/allocation`)
      .set('Cookie', cookie);
    expect(dashboard.body.version).toBe(version);
    expect(await AuditEvent.countDocuments({ termId, action: 'move' })).toBe(0);
  });

  it('blocks moving an excluded applicant without reinstating first', async () => {
    const { termId, version } = await createAllocatedTerm();
    const res = await request(app).post(`/api/terms/${termId}/moves`).set('Cookie', cookie).send({
      appId: 'APP-0005',
      targetLotId: 'LOT-B',
      note: 'try move',
      expectedVersion: version,
    });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('RULE_BLOCKED');
  });
});

describe('POST /api/terms/:termId/moves/undo (E6-S3)', () => {
  it('rejects undo when there is no move to undo', async () => {
    const { termId } = await createAllocatedTerm();
    const res = await request(app).post(`/api/terms/${termId}/moves/undo`).set('Cookie', cookie);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('RULE_BLOCKED');
  });

  it('restores the previous placement and occupancy, recording a separate audit event', async () => {
    const { termId, version } = await createAllocatedTerm();
    // APP-0002 starts `suggested` in LOT-B (fallback); move it on to the empty LOT-C.
    const commit = await request(app)
      .post(`/api/terms/${termId}/moves`)
      .set('Cookie', cookie)
      .send({
        appId: 'APP-0002',
        targetLotId: 'LOT-C',
        note: 'closer to home',
        expectedVersion: version,
      });
    expect(commit.status).toBe(200);

    const undo = await request(app).post(`/api/terms/${termId}/moves/undo`).set('Cookie', cookie);
    expect(undo.status).toBe(200);
    const restored = undo.body.placements.find((p) => p.appId === 'APP-0002');
    expect(restored.status).toBe('suggested');
    expect(restored.lotId).toBe('LOT-B');

    // Both the move and the undo remain in the audit log.
    const events = await AuditEvent.find({ termId, appId: 'APP-0002' }).sort({ at: 1 }).lean();
    expect(events.map((e) => e.action)).toEqual(['move', 'undo']);
    expect(events[0].undone).toBe(true);

    // A second undo has nothing left to undo.
    const secondUndo = await request(app)
      .post(`/api/terms/${termId}/moves/undo`)
      .set('Cookie', cookie);
    expect(secondUndo.status).toBe(409);
  });
});
