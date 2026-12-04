import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import { app } from '../../src/app.js';
import { Allocation } from '../../src/models/Allocation.js';
import { Term } from '../../src/models/Term.js';
import { startTestDb, stopTestDb, clearTestDb, loginAsTestAdmin } from './setup.js';

const LOTS_CSV =
  'lot_id,name,block,car_total,car_accessible,car_visitor,car_reserved,bike_total,bike_accessible,bike_visitor,bike_reserved,dist_a\n' +
  'LOT-A,Library Lot,A,1,0,0,0,1,0,0,0,80\n' +
  'LOT-B,Science Lot,B,1,0,0,0,1,0,0,0,200\n' +
  'LOT-C,Commuter Lot,C,2,0,0,0,2,0,0,0,300\n';

// APP-0001 is placed in LOT-A; APP-0002 is suggested LOT-B (open decision in LOT-B);
// APP-0005 is excluded as no longer on campus (open decision, no lot).
const APPS_CSV =
  'id,name,type,home_block,vehicle,shift,arrival_time,departure_time,pref_1,pref_2,pref_3,accessibility_permit,active_on_campus\n' +
  'APP-0001,Zed Quill,staff,A,car,early,06:00,12:30,LOT-A,,,no,yes\n' +
  'APP-0002,Yan Brook,student,A,car,early,07:00,12:00,LOT-A,LOT-A,LOT-A,no,yes\n' +
  'APP-0005,Xia Fern,staff,A,car,early,varies,varies,LOT-A,,,no,no\n';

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

const post = (path, body) => request(app).post(path).set('Cookie', cookie).send(body);
const get = (path) => request(app).get(path).set('Cookie', cookie);

async function allocatedTerm() {
  const { body: term } = await post('/api/terms', { name: 'Spring 2027' });
  await request(app)
    .post(`/api/terms/${term.id}/upload`)
    .set('Cookie', cookie)
    .attach('applications', Buffer.from(APPS_CSV), 'applications.csv')
    .attach('lots', Buffer.from(LOTS_CSV), 'lots.csv');
  const run = await post(`/api/terms/${term.id}/allocation/run`);
  return { termId: term.id, version: run.body.version };
}

async function resolveAll(termId) {
  await post(`/api/terms/${termId}/decisions/APP-0002/resolve`, {
    action: 'accept_suggestion',
    note: 'Accepted nearest lot.',
  });
  await post(`/api/terms/${termId}/decisions/APP-0005/resolve`, {
    action: 'confirm_exclusion',
    note: 'Left campus.',
  });
}

async function approveAll(termId) {
  for (const lot of ['LOT-A', 'LOT-B', 'LOT-C']) {
    const res = await post(`/api/terms/${termId}/lots/${lot}/approve`, {});
    expect(res.status).toBe(200);
  }
}

describe('lot approval (E7-S1)', () => {
  it('approves a ready lot, stores a timestamp and bumps the version', async () => {
    const { termId, version } = await allocatedTerm();
    const res = await post(`/api/terms/${termId}/lots/LOT-A/approve`, { expectedVersion: version });
    expect(res.status).toBe(200);
    expect(res.body.approval).toMatchObject({ approved: true, overrideReason: null });
    expect(res.body.version).toBe(version + 1);

    const stored = await Allocation.findOne({ termId }).lean();
    expect(stored.approvals['LOT-A'].approved).toBe(true);
    expect(stored.approvals['LOT-A'].approvedAt).toBeInstanceOf(Date);
  });

  it('is blocked while the lot has an open decision', async () => {
    const { termId } = await allocatedTerm();
    const res = await post(`/api/terms/${termId}/lots/LOT-B/approve`, {});
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('RULE_BLOCKED');
    expect(res.body.error.message).toMatch(/decision/);
  });

  it('rejects a stale expectedVersion', async () => {
    const { termId, version } = await allocatedTerm();
    const res = await post(`/api/terms/${termId}/lots/LOT-A/approve`, {
      expectedVersion: version - 1,
    });
    expect(res.body.error.code).toBe('CONFLICT_VERSION');
  });

  it('needs an override reason when peak occupancy is over 100%, and records it', async () => {
    const { termId, version } = await allocatedTerm();
    const move = await post(`/api/terms/${termId}/moves`, {
      appId: 'APP-0002',
      targetLotId: 'LOT-A',
      note: 'Shares with the early staff holder.',
      overrideReason: 'Event week only.',
      expectedVersion: version,
    });
    expect(move.status).toBe(200);

    const blocked = await post(`/api/terms/${termId}/lots/LOT-A/approve`, {});
    expect(blocked.status).toBe(409);
    expect(blocked.body.error.message).toMatch(/override/);

    const ok = await post(`/api/terms/${termId}/lots/LOT-A/approve`, {
      overrideReason: 'Two holders rarely overlap; reviewed with security.',
    });
    expect(ok.status).toBe(200);
    expect(ok.body.approval.overrideReason).toBe(
      'Two holders rarely overlap; reviewed with security.',
    );

    const audit = await get(`/api/terms/${termId}/audit?action=approve`);
    expect(audit.body.items[0]).toMatchObject({ action: 'approve:override', lotId: 'LOT-A' });
    expect(audit.body.items[0].overrideReason).toMatch(/rarely overlap/);
  });

  it('a move or a decision reopens the affected lot approval', async () => {
    const { termId } = await allocatedTerm();
    await post(`/api/terms/${termId}/lots/LOT-C/approve`, {});
    const { body: alloc } = await get(`/api/terms/${termId}/allocation`);
    await post(`/api/terms/${termId}/moves`, {
      appId: 'APP-0001',
      targetLotId: 'LOT-C',
      note: 'Closer to the loading dock.',
      expectedVersion: alloc.version,
    });
    let stored = await Allocation.findOne({ termId }).lean();
    expect(stored.approvals['LOT-C'].approved).toBe(false);

    await post(`/api/terms/${termId}/lots/LOT-C/approve`, {});
    await post(`/api/terms/${termId}/decisions/APP-0002/resolve`, {
      action: 'waitlist',
      note: 'Prefers to wait.',
    });
    stored = await Allocation.findOne({ termId }).lean();
    expect(stored.approvals['LOT-B'].approved).toBe(false);
  });

  it('unapproves a lot', async () => {
    const { termId } = await allocatedTerm();
    await post(`/api/terms/${termId}/lots/LOT-A/approve`, {});
    const res = await post(`/api/terms/${termId}/lots/LOT-A/unapprove`, { note: 'Recheck.' });
    expect(res.status).toBe(200);
    expect(res.body.approval.approved).toBe(false);
  });

  it('404s for an unknown lot', async () => {
    const { termId } = await allocatedTerm();
    const res = await post(`/api/terms/${termId}/lots/LOT-Z/approve`, {});
    expect(res.status).toBe(404);
  });
});

describe('finalize, export and read-only (E7-S2)', () => {
  it('refuses to finalize until every lot is approved and every decision resolved', async () => {
    const { termId } = await allocatedTerm();
    const res = await post(`/api/terms/${termId}/finalize`, {});
    expect(res.status).toBe(409);
    expect(res.body.error.details.notApproved).toEqual(['LOT-A', 'LOT-B', 'LOT-C']);
    expect(res.body.error.details.openDecisions).toEqual(['APP-0002', 'APP-0005']);
  });

  it('finalizes only on the explicit call, then the term is read-only', async () => {
    const { termId } = await allocatedTerm();
    await resolveAll(termId);
    await approveAll(termId);

    // Approving everything does not finalize by itself (admin keeps final control).
    expect((await Term.findById(termId)).status).toBe('allocated');

    const res = await post(`/api/terms/${termId}/finalize`, { note: 'Signed off.' });
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('finalized');
    expect((await get(`/api/terms/${termId}`)).body.finalizedAt).toBeTruthy();

    const { body: alloc } = await get(`/api/terms/${termId}/allocation`);
    expect(alloc).toMatchObject({ status: 'finalized', termStatus: 'finalized' });

    const writes = [
      post(`/api/terms/${termId}/allocation/run`),
      post(`/api/terms/${termId}/moves`, {
        appId: 'APP-0001',
        targetLotId: 'LOT-C',
        note: 'x',
        expectedVersion: alloc.version,
      }),
      post(`/api/terms/${termId}/moves/undo`),
      post(`/api/terms/${termId}/decisions/APP-0001/resolve`, { action: 'waitlist', note: 'x' }),
      post(`/api/terms/${termId}/lots/LOT-A/unapprove`, {}),
      post(`/api/terms/${termId}/finalize`, {}),
      request(app)
        .post(`/api/terms/${termId}/upload?confirm=true`)
        .set('Cookie', cookie)
        .attach('applications', Buffer.from(APPS_CSV), 'applications.csv')
        .attach('lots', Buffer.from(LOTS_CSV), 'lots.csv'),
    ];
    for (const res of await Promise.all(writes)) {
      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('RULE_BLOCKED');
    }
  });

  it('exports the finalized allocation without names or accessibility status', async () => {
    const { termId } = await allocatedTerm();
    const early = await get(`/api/terms/${termId}/export.csv`);
    expect(early.status).toBe(409);

    await resolveAll(termId);
    await approveAll(termId);
    await post(`/api/terms/${termId}/finalize`, {});

    const res = await get(`/api/terms/${termId}/export.csv`);
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/csv/);
    expect(res.headers['content-disposition']).toMatch(/spring-2027/);
    const lines = res.text.trim().split('\n');
    expect(lines[0]).toBe('applicant_id,lot_id,bay_type,shift,choice_rank,status,reason');
    expect(lines).toHaveLength(4);
    expect(lines[1]).toMatch(/^APP-0001,LOT-A,general,early,1,placed,/);
    expect(lines[2]).toMatch(/^APP-0002,LOT-B,general,early,,placed,/);
    expect(lines[3]).toMatch(/^APP-0005,,,early,,excluded,/);
    expect(res.text).not.toMatch(/Zed Quill|Yan Brook|Xia Fern|accessibility_permit/);
  });
});

describe('audit log (E7-S3)', () => {
  it('lists every change, newest first, with before and after values', async () => {
    const { termId } = await allocatedTerm();
    await resolveAll(termId);
    await approveAll(termId);
    await post(`/api/terms/${termId}/finalize`, {});

    const res = await get(`/api/terms/${termId}/audit`);
    expect(res.status).toBe(200);
    const actions = res.body.items.map((e) => e.action);
    expect(actions[0]).toBe('finalize');
    expect(actions.at(-1)).toBe('upload');
    for (const a of [
      'upload',
      'run',
      'decision:accept_suggestion',
      'decision:confirm_exclusion',
      'approve',
      'finalize',
    ]) {
      expect(actions).toContain(a);
    }
    const decision = res.body.items.find((e) => e.action === 'decision:accept_suggestion');
    expect(decision.before.status).toBe('suggested');
    expect(decision.after.status).toBe('placed');
  });

  it('requires a session', async () => {
    const { termId } = await allocatedTerm();
    expect((await request(app).get(`/api/terms/${termId}/audit`)).status).toBe(401);
  });
});

describe('saved terms and applicant hours', () => {
  it('lists every saved term, newest first', async () => {
    await post('/api/terms', { name: 'Autumn 2026' });
    await post('/api/terms', { name: 'Spring 2027' });
    const res = await get('/api/terms');
    expect(res.status).toBe(200);
    expect(res.body.items.map((t) => t.name)).toEqual(['Spring 2027', 'Autumn 2026']);
    expect(res.body.items[0]).toMatchObject({ status: 'draft', code: null });
  });

  it('stores typical arrival and departure times from the upload', async () => {
    const { termId } = await allocatedTerm();
    const res = await get(`/api/terms/${termId}/lots/LOT-A`);
    const p = res.body.placements.find((x) => x.appId === 'APP-0001');
    expect(p).toMatchObject({ arrivalTime: '06:00', departureTime: '12:30' });
    expect(res.body).toMatchObject({ termStatus: 'allocated', pastOccupancy: null });
  });
});
