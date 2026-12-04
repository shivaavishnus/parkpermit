import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import { app } from '../../src/app.js';
import { Term } from '../../src/models/Term.js';
import { Lot } from '../../src/models/Lot.js';
import { Applicant } from '../../src/models/Applicant.js';
import { startTestDb, stopTestDb, clearTestDb, loginAsTestAdmin } from './setup.js';

const LOTS_CSV =
  'lot_id,name,block,car_total,car_accessible,car_visitor,car_reserved,bike_total,bike_accessible,bike_visitor,bike_reserved,dist_a\n' +
  'LOT-A,Library Lot,A,25,2,5,5,25,2,5,0,80\n';
const APPS_CSV =
  'id,name,type,home_block,vehicle,shift,pref_1,pref_2,pref_3,accessibility_permit,active_on_campus\n' +
  'APP-0001,Jane,staff,A,car,early,LOT-A,,,no,yes\n' +
  'APP-0002,Joe,student,A,car,early,LOT-A,,,no,yes\n';
// Missing every column but "id": triggers a blocking header error, not a successful parse.
const BROKEN_APPS_CSV = 'id\nAPP-0001\n';
const REPLACEMENT_APPS_CSV =
  'id,name,type,home_block,vehicle,shift,pref_1,pref_2,pref_3,accessibility_permit,active_on_campus\n' +
  'APP-9999,Alex,faculty,A,car,early,LOT-A,,,no,yes\n';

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

describe('POST /api/terms', () => {
  it('requires a session', async () => {
    const res = await request(app).post('/api/terms').send({ name: 'Fall 2026' });
    expect(res.status).toBe(401);
  });

  it('creates a term in draft status', async () => {
    const res = await request(app)
      .post('/api/terms')
      .set('Cookie', cookie)
      .send({ name: 'Fall 2026' });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ name: 'Fall 2026', status: 'draft' });
  });

  it('rejects a missing name', async () => {
    const res = await request(app).post('/api/terms').set('Cookie', cookie).send({});
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION');
  });
});

describe('GET /api/terms/:termId', () => {
  it('requires a session', async () => {
    const termId = await createTerm();
    const res = await request(app).get(`/api/terms/${termId}`);
    expect(res.status).toBe(401);
  });

  it('404s for an unknown term', async () => {
    const res = await request(app)
      .get(`/api/terms/${new mongoose.Types.ObjectId()}`)
      .set('Cookie', cookie);
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  it('returns the term', async () => {
    const termId = await createTerm();
    const res = await request(app).get(`/api/terms/${termId}`).set('Cookie', cookie);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'draft', uploadSummary: null });
  });
});

describe('POST /api/terms/:termId/upload (E2-S1)', () => {
  it('requires a session', async () => {
    const termId = await createTerm();
    const res = await request(app)
      .post(`/api/terms/${termId}/upload`)
      .attach('applications', Buffer.from(APPS_CSV), 'applications.csv')
      .attach('lots', Buffer.from(LOTS_CSV), 'lots.csv');
    expect(res.status).toBe(401);
  });

  it('404s for an unknown term', async () => {
    const res = await request(app)
      .post(`/api/terms/${new mongoose.Types.ObjectId()}/upload`)
      .set('Cookie', cookie)
      .attach('applications', Buffer.from(APPS_CSV), 'applications.csv')
      .attach('lots', Buffer.from(LOTS_CSV), 'lots.csv');
    expect(res.status).toBe(404);
  });

  it('requires applications.csv', async () => {
    const termId = await createTerm();
    const res = await request(app)
      .post(`/api/terms/${termId}/upload`)
      .set('Cookie', cookie)
      .attach('lots', Buffer.from(LOTS_CSV), 'lots.csv');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION');
    expect(res.body.error.message).toMatch(/applications\.csv is required/);
  });

  it('requires lots.csv while the term has no lots (E10-S4)', async () => {
    const termId = await createTerm();
    const res = await request(app)
      .post(`/api/terms/${termId}/upload`)
      .set('Cookie', cookie)
      .attach('applications', Buffer.from(APPS_CSV), 'applications.csv');
    expect(res.status).toBe(400);
    expect(res.body.error.message).toMatch(/no lots yet; upload lots\.csv/);
  });

  it('rejects a file over the 2MB limit', async () => {
    const termId = await createTerm();
    const huge = Buffer.alloc(3 * 1024 * 1024, 'x');
    const res = await request(app)
      .post(`/api/terms/${termId}/upload`)
      .set('Cookie', cookie)
      .attach('applications', Buffer.from(APPS_CSV), 'applications.csv')
      .attach('lots', huge, 'lots.csv');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION');
  });

  it('reports blocking errors and persists nothing when the CSV is invalid', async () => {
    const termId = await createTerm();
    const res = await request(app)
      .post(`/api/terms/${termId}/upload`)
      .set('Cookie', cookie)
      .attach('applications', Buffer.from(BROKEN_APPS_CSV), 'applications.csv')
      .attach('lots', Buffer.from(LOTS_CSV), 'lots.csv');
    expect(res.status).toBe(200);
    expect(res.body.canAllocate).toBe(false);
    expect(res.body.errors.length).toBeGreaterThan(0);

    const term = await Term.findById(termId);
    expect(term.status).toBe('draft');
    expect(await Applicant.countDocuments({ termId })).toBe(0);
  });

  it('parses and persists a valid upload, showing row counts and moving the term to uploaded', async () => {
    const termId = await createTerm();
    const res = await request(app)
      .post(`/api/terms/${termId}/upload`)
      .set('Cookie', cookie)
      .attach('applications', Buffer.from(APPS_CSV), 'applications.csv')
      .attach('lots', Buffer.from(LOTS_CSV), 'lots.csv');
    expect(res.status).toBe(200);
    expect(res.body.canAllocate).toBe(true);
    expect(res.body.errors).toEqual([]);
    expect(res.body.summary).toMatchObject({ lots: 1, applicants: 2, rowsRead: 2 });

    const term = await Term.findById(termId);
    expect(term.status).toBe('uploaded');
    expect(term.uploadSummary).toMatchObject({ lots: 1, applicants: 2 });
    expect(await Lot.countDocuments({ termId })).toBe(1);
    expect(await Applicant.countDocuments({ termId })).toBe(2);
  });

  it('blocks a re-upload without confirmation, leaving existing data untouched', async () => {
    const termId = await createTerm();
    await request(app)
      .post(`/api/terms/${termId}/upload`)
      .set('Cookie', cookie)
      .attach('applications', Buffer.from(APPS_CSV), 'applications.csv')
      .attach('lots', Buffer.from(LOTS_CSV), 'lots.csv');

    const res = await request(app)
      .post(`/api/terms/${termId}/upload`)
      .set('Cookie', cookie)
      .attach('applications', Buffer.from(REPLACEMENT_APPS_CSV), 'applications.csv')
      .attach('lots', Buffer.from(LOTS_CSV), 'lots.csv');
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('RULE_BLOCKED');
    expect(res.body.error.details.requiresConfirmation).toBe(true);

    expect(await Applicant.countDocuments({ termId, appId: 'APP-0001' })).toBe(1);
    expect(await Applicant.countDocuments({ termId, appId: 'APP-9999' })).toBe(0);
  });

  it('replaces term data on a confirmed re-upload', async () => {
    const termId = await createTerm();
    await request(app)
      .post(`/api/terms/${termId}/upload`)
      .set('Cookie', cookie)
      .attach('applications', Buffer.from(APPS_CSV), 'applications.csv')
      .attach('lots', Buffer.from(LOTS_CSV), 'lots.csv');

    const res = await request(app)
      .post(`/api/terms/${termId}/upload?confirm=true`)
      .set('Cookie', cookie)
      .attach('applications', Buffer.from(REPLACEMENT_APPS_CSV), 'applications.csv')
      .attach('lots', Buffer.from(LOTS_CSV), 'lots.csv');
    expect(res.status).toBe(200);
    expect(res.body.canAllocate).toBe(true);

    expect(await Applicant.countDocuments({ termId, appId: 'APP-0001' })).toBe(0);
    expect(await Applicant.countDocuments({ termId, appId: 'APP-9999' })).toBe(1);
    const term = await Term.findById(termId);
    expect(term.status).toBe('uploaded');
  });
});
