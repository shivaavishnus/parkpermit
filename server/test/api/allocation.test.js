import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import { app } from '../../src/app.js';
import { Term } from '../../src/models/Term.js';
import { Allocation } from '../../src/models/Allocation.js';
import { startTestDb, stopTestDb, clearTestDb, loginAsTestAdmin } from './setup.js';

const LOTS_CSV =
  'lot_id,name,block,car_total,car_accessible,car_visitor,car_reserved,bike_total,bike_accessible,bike_visitor,bike_reserved,dist_a\n' +
  'LOT-A,Library Lot,A,25,2,5,5,25,2,5,0,80\n';
const APPS_CSV =
  'id,name,type,home_block,vehicle,shift,pref_1,pref_2,pref_3,accessibility_permit,active_on_campus\n' +
  'APP-0001,Jane,staff,A,car,early,LOT-A,,,no,yes\n' +
  'APP-0002,Joe,student,A,car,early,LOT-A,,,no,yes\n';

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

async function createTerm() {
  const res = await request(app)
    .post('/api/terms')
    .set('Cookie', cookie)
    .send({ name: 'Fall 2026' });
  return res.body.id;
}

async function createUploadedTerm() {
  const termId = await createTerm();
  await request(app)
    .post(`/api/terms/${termId}/upload`)
    .set('Cookie', cookie)
    .attach('applications', Buffer.from(APPS_CSV), 'applications.csv')
    .attach('lots', Buffer.from(LOTS_CSV), 'lots.csv');
  return termId;
}

describe('POST /api/terms/:termId/allocation/run (E3)', () => {
  it('requires a session', async () => {
    const termId = await createUploadedTerm();
    const res = await request(app).post(`/api/terms/${termId}/allocation/run`);
    expect(res.status).toBe(401);
  });

  it('404s for an unknown term', async () => {
    const res = await request(app)
      .post(`/api/terms/${new mongoose.Types.ObjectId()}/allocation/run`)
      .set('Cookie', cookie);
    expect(res.status).toBe(404);
  });

  it('blocks running before data is uploaded', async () => {
    const termId = await createTerm();
    const res = await request(app)
      .post(`/api/terms/${termId}/allocation/run`)
      .set('Cookie', cookie);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('RULE_BLOCKED');
  });

  it('blocks running on a finalized term', async () => {
    const termId = await createUploadedTerm();
    await Term.findByIdAndUpdate(termId, { status: 'finalized' });
    const res = await request(app)
      .post(`/api/terms/${termId}/allocation/run`)
      .set('Cookie', cookie);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('RULE_BLOCKED');
  });

  it('runs the engine, persists a proposal and moves the term to allocated', async () => {
    const termId = await createUploadedTerm();
    const res = await request(app)
      .post(`/api/terms/${termId}/allocation/run`)
      .set('Cookie', cookie);
    expect(res.status).toBe(201);
    expect(res.body.status).toBe('proposed');
    expect(res.body.placements).toHaveLength(2);
    expect(res.body.placements.every((p) => p.status === 'placed')).toBe(true);
    expect(res.body.lots['LOT-A'].car.permits).toBe(2);
    expect(res.body.lots['LOT-A']).toMatchObject({
      name: 'Library Lot',
      block: 'A',
      approval: { approved: false, approvedAt: null, overrideReason: null },
    });
    expect(res.body.summary.placed).toBe(2);

    const term = await Term.findById(termId);
    expect(term.status).toBe('allocated');
  });

  it('replaces the existing proposal on a second run', async () => {
    const termId = await createUploadedTerm();
    await request(app).post(`/api/terms/${termId}/allocation/run`).set('Cookie', cookie);
    const res = await request(app)
      .post(`/api/terms/${termId}/allocation/run`)
      .set('Cookie', cookie);
    expect(res.status).toBe(201);
    expect(await Allocation.countDocuments({ termId })).toBe(1);
  });
});

describe('GET /api/terms/:termId/allocation (E3)', () => {
  it('requires a session', async () => {
    const termId = await createUploadedTerm();
    const res = await request(app).get(`/api/terms/${termId}/allocation`);
    expect(res.status).toBe(401);
  });

  it('404s when no allocation has been run yet', async () => {
    const termId = await createUploadedTerm();
    const res = await request(app).get(`/api/terms/${termId}/allocation`).set('Cookie', cookie);
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  it('returns the proposal summary, lots and placements', async () => {
    const termId = await createUploadedTerm();
    await request(app).post(`/api/terms/${termId}/allocation/run`).set('Cookie', cookie);
    const res = await request(app).get(`/api/terms/${termId}/allocation`).set('Cookie', cookie);
    expect(res.status).toBe(200);
    expect(res.body.placements).toHaveLength(2);
    expect(Object.keys(res.body.lots)).toEqual(['LOT-A']);
  });

  it('filters placements by lot, status and flag', async () => {
    const termId = await createUploadedTerm();
    await request(app).post(`/api/terms/${termId}/allocation/run`).set('Cookie', cookie);

    const byLot = await request(app)
      .get(`/api/terms/${termId}/allocation?lot=LOT-A`)
      .set('Cookie', cookie);
    expect(byLot.body.placements).toHaveLength(2);

    const byMissingLot = await request(app)
      .get(`/api/terms/${termId}/allocation?lot=LOT-B`)
      .set('Cookie', cookie);
    expect(byMissingLot.body.placements).toHaveLength(0);

    const byStatus = await request(app)
      .get(`/api/terms/${termId}/allocation?status=unplaced`)
      .set('Cookie', cookie);
    expect(byStatus.body.placements).toHaveLength(0);

    const byFlag = await request(app)
      .get(`/api/terms/${termId}/allocation?flag=NEEDS_DECISION`)
      .set('Cookie', cookie);
    expect(byFlag.body.placements).toHaveLength(0);
  });
});

describe('GET /api/terms/:termId/lots/:lotId (E3)', () => {
  it('404s for an unknown lot', async () => {
    const termId = await createUploadedTerm();
    await request(app).post(`/api/terms/${termId}/allocation/run`).set('Cookie', cookie);
    const res = await request(app).get(`/api/terms/${termId}/lots/LOT-X`).set('Cookie', cookie);
    expect(res.status).toBe(404);
  });

  it('returns lot detail with occupancy and placements before any run', async () => {
    const termId = await createUploadedTerm();
    const res = await request(app).get(`/api/terms/${termId}/lots/LOT-A`).set('Cookie', cookie);
    expect(res.status).toBe(200);
    expect(res.body.lot).toMatchObject({ lotId: 'LOT-A', name: 'Library Lot' });
    expect(res.body.occupancy).toBeNull();
    expect(res.body.placements).toEqual([]);
  });

  it('returns per-window occupancy and placements after a run', async () => {
    const termId = await createUploadedTerm();
    await request(app).post(`/api/terms/${termId}/allocation/run`).set('Cookie', cookie);
    const res = await request(app).get(`/api/terms/${termId}/lots/LOT-A`).set('Cookie', cookie);
    expect(res.status).toBe(200);
    expect(res.body.occupancy.car.permits).toBe(2);
    expect(res.body.approval).toEqual({
      approved: false,
      approvedAt: null,
      overrideReason: null,
    });
    expect(res.body.accessibility).toMatchObject({ holders: 0, ok: true });
    expect(res.body.placements).toHaveLength(2);
    expect(res.body.placements).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          appId: 'APP-0001',
          type: 'staff',
          shift: 'early',
          vehicle: 'car',
        }),
        expect.objectContaining({
          appId: 'APP-0002',
          type: 'student',
          shift: 'early',
          vehicle: 'car',
        }),
      ]),
    );
  });
});

describe('re-upload clears an existing proposal', () => {
  it('deletes the Allocation when a confirmed re-upload replaces term data', async () => {
    const termId = await createUploadedTerm();
    await request(app).post(`/api/terms/${termId}/allocation/run`).set('Cookie', cookie);
    expect(await Allocation.countDocuments({ termId })).toBe(1);

    await request(app)
      .post(`/api/terms/${termId}/upload?confirm=true`)
      .set('Cookie', cookie)
      .attach('applications', Buffer.from(APPS_CSV), 'applications.csv')
      .attach('lots', Buffer.from(LOTS_CSV), 'lots.csv');

    expect(await Allocation.countDocuments({ termId })).toBe(0);
  });
});
