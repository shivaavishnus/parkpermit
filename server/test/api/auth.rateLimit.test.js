import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import { app } from '../../src/app.js';
import { clientKey } from '../../src/middleware/rateLimit.js';
import { User } from '../../src/models/User.js';
import { startTestDb, stopTestDb } from './setup.js';

// Isolated in its own file so it gets a fresh module graph (and so a fresh
// rate-limit counter) independent of test/api/auth.test.js.
const EMAIL = 'admin@parkpermit.test';
const PASSWORD = 'correct-password';

beforeAll(async () => {
  await startTestDb();
  await User.create({ email: EMAIL, passwordHash: bcrypt.hashSync(PASSWORD, 10), role: 'admin' });
});
afterAll(async () => {
  await stopTestDb();
});

describe('login rate limiting (E1-S1: 5 failed attempts in 15 min)', () => {
  it('rejects each of 5 failed attempts normally, then blocks the 6th', async () => {
    for (let i = 0; i < 5; i++) {
      const res = await request(app)
        .post('/api/auth/login')
        .send({ email: EMAIL, password: 'wrong' });
      expect(res.status).toBe(401);
    }
    const sixth = await request(app)
      .post('/api/auth/login')
      .send({ email: EMAIL, password: 'wrong' });
    expect(sixth.status).toBe(429);
    expect(sixth.body.error.code).toBe('RATE_LIMITED');
  });
});

describe('clientKey (rate-limit key without the port)', () => {
  it.each([
    ['203.0.113.7:51234', '203.0.113.7'],
    ['203.0.113.7', '203.0.113.7'],
    ['[2001:db8::1]:443', '2001:db8::1'],
    ['2001:db8::1', '2001:db8::1'],
    ['::ffff:127.0.0.1', '::ffff:127.0.0.1'],
  ])('%s → %s', (input, expected) => {
    expect(clientKey(input)).toBe(expected);
  });
});
