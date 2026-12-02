#!/usr/bin/env node
/** node src/seed/hashPassword.js <password> -> bcrypt hash for ADMIN_PASSWORD_HASH. */
import bcrypt from 'bcryptjs';

const password = process.argv[2];
if (!password) {
  console.error('Usage: node src/seed/hashPassword.js <password>');
  process.exit(1);
}
console.log(bcrypt.hashSync(password, 10));
