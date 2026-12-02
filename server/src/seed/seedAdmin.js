#!/usr/bin/env node
/** Seeds the single admin account from ADMIN_EMAIL / ADMIN_PASSWORD_HASH (see .env.example). */
import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { User } from '../models/User.js';

async function main() {
  if (!env.adminEmail || !env.adminPasswordHash) {
    console.error('ADMIN_EMAIL and ADMIN_PASSWORD_HASH must be set.');
    process.exit(1);
  }
  await mongoose.connect(env.mongodbUri);
  const email = env.adminEmail.toLowerCase();
  await User.findOneAndUpdate(
    { email },
    { email, passwordHash: env.adminPasswordHash, role: 'admin' },
    { upsert: true, new: true },
  );
  console.log(`Seeded admin: ${email}`);
  await mongoose.disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
