import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { app } from '../../src/app.js';
import { User } from '../../src/models/User.js';
import { env } from '../../src/config/env.js';
import { startTestDb, stopTestDb, clearTestDb } from './setup.js';

const EMAIL = 'admin@parkpermit.test';
const PASSWORD = 'correct-password';

beforeAll(async () => {
  await startTestDb();
});
afterAll(async () => {
  await stopTestDb();
});
beforeEach(async () => {
  await clearTestDb();
  await User.create({ email: EMAIL, passwordHash: bcrypt.hashSync(PASSWORD, 10), role: 'admin' });
});

describe('POST /api/auth/login (E1-S1)', () => {
  it('opens a session with valid credentials and sets an httpOnly cookie', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: EMAIL, password: PASSWORD });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ email: EMAIL, role: 'admin' });
    const cookie = res.headers['set-cookie']?.[0];
    expect(cookie).toMatch(/pp_session=/);
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Strict/i);
  });

  it('rejects a wrong password with a generic error', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: EMAIL, password: 'nope' });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
    expect(res.body.error.message).toBe('Invalid email or password.');
  });

  it('rejects an unknown email with the same generic error (never reveals which field was wrong)', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'nobody@parkpermit.test', password: PASSWORD });
    expect(res.status).toBe(401);
    expect(res.body.error.message).toBe('Invalid email or password.');
  });

  it('rejects a malformed request body as a validation error', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'not-an-email', password: '' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION');
  });

  it('records lastLoginAt on a successful login', async () => {
    await request(app).post('/api/auth/login').send({ email: EMAIL, password: PASSWORD });
    const user = await User.findOne({ email: EMAIL });
    expect(user.lastLoginAt).toBeInstanceOf(Date);
  });
});

describe('session protection on every route but login (E1-S2)', () => {
  it('rejects GET /api/auth/me with no session', async () => {
    const res = await request(app).get('/api/auth/me');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('rejects an invalid session token', async () => {
    const res = await request(app).get('/api/auth/me').set('Cookie', 'pp_session=not-a-real-token');
    expect(res.status).toBe(401);
  });

  it('rejects an expired session token', async () => {
    const expired = jwt.sign({ sub: 'x', email: EMAIL }, env.jwtSecret, { expiresIn: -10 });
    const res = await request(app).get('/api/auth/me').set('Cookie', `pp_session=${expired}`);
    expect(res.status).toBe(401);
  });

  it('allows GET /api/auth/me with a valid session', async () => {
    const login = await request(app)
      .post('/api/auth/login')
      .send({ email: EMAIL, password: PASSWORD });
    const cookie = login.headers['set-cookie'][0];
    const res = await request(app).get('/api/auth/me').set('Cookie', cookie);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ email: EMAIL, role: 'admin' });
  });

  it('rejects POST /api/auth/logout with no session', async () => {
    const res = await request(app).post('/api/auth/logout');
    expect(res.status).toBe(401);
  });
});

describe('POST /api/auth/logout (E1-S2)', () => {
  it('clears the session cookie so the old session can no longer be used', async () => {
    const login = await request(app)
      .post('/api/auth/login')
      .send({ email: EMAIL, password: PASSWORD });
    const cookie = login.headers['set-cookie'][0];

    const logout = await request(app).post('/api/auth/logout').set('Cookie', cookie);
    expect(logout.status).toBe(204);
    const clearedCookie = logout.headers['set-cookie'][0];
    expect(clearedCookie).toMatch(/pp_session=;/);

    const after = await request(app).get('/api/auth/me').set('Cookie', clearedCookie);
    expect(after.status).toBe(401);
  });
});
