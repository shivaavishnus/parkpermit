import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { User } from '../../src/models/User.js';

let mongod;

export const TEST_ADMIN = { email: 'admin@parkpermit.test', password: 'correct-password' };

/** Creates the seeded test admin and returns a session cookie for authenticated requests. */
export async function loginAsTestAdmin(app) {
  await User.create({
    email: TEST_ADMIN.email,
    passwordHash: bcrypt.hashSync(TEST_ADMIN.password, 10),
    role: 'admin',
  });
  const res = await request(app).post('/api/auth/login').send(TEST_ADMIN);
  return res.headers['set-cookie'][0];
}

/** Starts an in-memory MongoDB and connects mongoose to it. Call once per test file in beforeAll. */
export async function startTestDb() {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
}

/** Disconnects and stops the in-memory MongoDB. Call once per test file in afterAll. */
export async function stopTestDb() {
  await mongoose.disconnect();
  if (mongod) await mongod.stop();
}

/** Empties every collection. Call in beforeEach to isolate tests within a file. */
export async function clearTestDb() {
  await Promise.all(Object.values(mongoose.connection.collections).map((c) => c.deleteMany({})));
}
