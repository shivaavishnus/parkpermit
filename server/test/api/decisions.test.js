import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import { app } from '../../src/app.js';
import { Applicant } from '../../src/models/Applicant.js';
import { AuditEvent } from '../../src/models/AuditEvent.js';
import { startTestDb, stopTestDb, clearTestDb, loginAsTestAdmin } from './setup.js';

const LOTS_CSV =
  'lot_id,name,block,car_total,car_accessible,car_visitor,car_reserved,bike_total,bike_accessible,bike_visitor,bike_reserved,dist_a\n' +
  'LOT-A,Library Lot,A,1,0,0,0,1,0,0,0,80\n' +
  'LOT-B,Science Lot,B,1,0,0,0,1,0,0,0,200\n';

// One general car bay per lot: APP-0001 (staff) takes LOT-A's only slot. APP-0002 (student,
// same-lot-all-choices for LOT-A) falls back to LOT-B as `suggested`. APP-0004 (student, wants
// LOT-A) finds both lots full and is `unplaced`. APP-0005 is `excluded` as no longer on campus.
const APPS_CSV =
  'id,name,type,home_block,vehicle,shift,pref_1,pref_2,pref_3,accessibility_permit,active_on_campus\n' +
  'APP-0001,A,staff,A,car,early,LOT-A,,,no,yes\n' +
  'APP-0002,B,student,A,car,early,LOT-A,LOT-A,LOT-A,no,yes\n' +
  'APP-0004,D,student,A,car,early,LOT-A,,,no,yes\n' +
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
  await request(app).post(`/api/terms/${termId}/allocation/run`).set('Cookie', cookie);
  return termId;
}

describe('GET /api/terms/:termId/decisions (E5-S1)', () => {
  it('requires a session', async () => {
    const termId = await createAllocatedTerm();
    const res = await request(app).get(`/api/terms/${termId}/decisions`);
    expect(res.status).toBe(401);
  });

  it('404s for an unknown term', async () => {
    const res = await request(app)
      .get(`/api/terms/${new mongoose.Types.ObjectId()}/decisions`)
      .set('Cookie', cookie);
    expect(res.status).toBe(404);
  });

  it('lists only open decisions, ordered inactive, unplaced, suggested', async () => {
    const termId = await createAllocatedTerm();
    const res = await request(app).get(`/api/terms/${termId}/decisions`).set('Cookie', cookie);
    expect(res.status).toBe(200);
    expect(res.body.count).toBe(3);
    expect(res.body.items.map((p) => p.appId)).toEqual(['APP-0005', 'APP-0004', 'APP-0002']);
    expect(res.body.items[0].status).toBe('excluded');
    expect(res.body.items[1].status).toBe('unplaced');
    expect(res.body.items[2].status).toBe('suggested');
    expect(res.body.lots).toEqual(
      expect.arrayContaining([
        { lotId: 'LOT-A', name: 'Library Lot' },
        { lotId: 'LOT-B', name: 'Science Lot' },
      ]),
    );
  });

  it('agrees with the dashboard open-decision count (E5-S1-T3)', async () => {
    const termId = await createAllocatedTerm();
    const decisions = await request(app)
      .get(`/api/terms/${termId}/decisions`)
      .set('Cookie', cookie);
    const allocation = await request(app)
      .get(`/api/terms/${termId}/allocation`)
      .set('Cookie', cookie);
    expect(decisions.body.count).toBe(allocation.body.summary.openDecisions);
  });

  it('filters by lot and flag together (E5-S1-T2)', async () => {
    const termId = await createAllocatedTerm();

    const byLot = await request(app)
      .get(`/api/terms/${termId}/decisions?lot=LOT-B`)
      .set('Cookie', cookie);
    expect(byLot.body.items.map((p) => p.appId)).toEqual(['APP-0002']);

    const byFlag = await request(app)
      .get(`/api/terms/${termId}/decisions?flag=NO_LONGER_ON_CAMPUS`)
      .set('Cookie', cookie);
    expect(byFlag.body.items.map((p) => p.appId)).toEqual(['APP-0005']);

    const byBoth = await request(app)
      .get(`/api/terms/${termId}/decisions?lot=LOT-A&flag=NO_LONGER_ON_CAMPUS`)
      .set('Cookie', cookie);
    expect(byBoth.body.items).toEqual([]);
  });
});

describe('POST /api/terms/:termId/decisions/:appId/resolve (E5-S2)', () => {
  it('requires a non-empty note', async () => {
    const termId = await createAllocatedTerm();
    const res = await request(app)
      .post(`/api/terms/${termId}/decisions/APP-0002/resolve`)
      .set('Cookie', cookie)
      .send({ action: 'accept_suggestion', note: '' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION');
  });

  it('rejects an unknown action', async () => {
    const termId = await createAllocatedTerm();
    const res = await request(app)
      .post(`/api/terms/${termId}/decisions/APP-0002/resolve`)
      .set('Cookie', cookie)
      .send({ action: 'nope', note: 'ok' });
    expect(res.status).toBe(400);
  });

  it('accepts a suggestion, resolves it and writes an audit event', async () => {
    const termId = await createAllocatedTerm();
    const res = await request(app)
      .post(`/api/terms/${termId}/decisions/APP-0002/resolve`)
      .set('Cookie', cookie)
      .send({ action: 'accept_suggestion', note: 'confirmed with admin' });
    expect(res.status).toBe(200);
    expect(res.body.items.map((p) => p.appId)).not.toContain('APP-0002');
    expect(res.body.count).toBe(2);

    const events = await AuditEvent.find({ termId, appId: 'APP-0002' }).lean();
    expect(events).toHaveLength(1);
    expect(events[0].action).toBe('decision:accept_suggestion');
    expect(events[0].note).toBe('confirmed with admin');
    expect(events[0].after.status).toBe('placed');
  });

  it('waitlists an unplaced applicant', async () => {
    const termId = await createAllocatedTerm();
    const res = await request(app)
      .post(`/api/terms/${termId}/decisions/APP-0004/resolve`)
      .set('Cookie', cookie)
      .send({ action: 'waitlist', note: 'hold for next term' });
    expect(res.status).toBe(200);
    expect(res.body.items.map((p) => p.appId)).not.toContain('APP-0004');
  });

  it('confirms an exclusion', async () => {
    const termId = await createAllocatedTerm();
    const res = await request(app)
      .post(`/api/terms/${termId}/decisions/APP-0005/resolve`)
      .set('Cookie', cookie)
      .send({ action: 'confirm_exclusion', note: 'confirmed with HR' });
    expect(res.status).toBe(200);
    expect(res.body.items.map((p) => p.appId)).not.toContain('APP-0005');
  });

  it('reinstates an excluded applicant, who stays on the list awaiting placement', async () => {
    const termId = await createAllocatedTerm();
    const res = await request(app)
      .post(`/api/terms/${termId}/decisions/APP-0005/resolve`)
      .set('Cookie', cookie)
      .send({ action: 'reinstate', note: 'back on campus' });
    expect(res.status).toBe(200);
    const item = res.body.items.find((p) => p.appId === 'APP-0005');
    expect(item.status).toBe('unplaced');
    expect(item.flags).toContain('NEEDS_DECISION');

    const applicant = await Applicant.findOne({ termId, appId: 'APP-0005' }).lean();
    expect(applicant.active).toBe(true);
  });

  it('blocks moving an excluded applicant without reinstating first', async () => {
    const termId = await createAllocatedTerm();
    const res = await request(app)
      .post(`/api/terms/${termId}/decisions/APP-0005/resolve`)
      .set('Cookie', cookie)
      .send({ action: 'move', targetLotId: 'LOT-B', note: 'try move' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('RULE_BLOCKED');
  });

  it('requires an override reason when a move exceeds general capacity, then succeeds with one', async () => {
    const termId = await createAllocatedTerm();

    const blocked = await request(app)
      .post(`/api/terms/${termId}/decisions/APP-0004/resolve`)
      .set('Cookie', cookie)
      .send({ action: 'move', targetLotId: 'LOT-B', note: 'closer to home' });
    expect(blocked.status).toBe(409);
    expect(blocked.body.error.message).toMatch(/override reason/i);

    const moved = await request(app)
      .post(`/api/terms/${termId}/decisions/APP-0004/resolve`)
      .set('Cookie', cookie)
      .send({
        action: 'move',
        targetLotId: 'LOT-B',
        note: 'closer to home',
        overrideReason: 'admin override, lot can take the overflow',
      });
    expect(moved.status).toBe(200);
    expect(moved.body.items.map((p) => p.appId)).not.toContain('APP-0004');

    // The blocked attempt above wrote nothing; only the successful move is audited.
    const events = await AuditEvent.find({ termId, appId: 'APP-0004' }).lean();
    expect(events).toHaveLength(1);
    expect(events[0].action).toBe('move');
    expect(events[0].after.lotId).toBe('LOT-B');
  });
});
