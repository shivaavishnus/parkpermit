#!/usr/bin/env node
/**
 * Smoke-test the Azure package exactly as App Service runs it: `node build/azure/server.mjs`
 * with CLIENT_DIR=public, behind no proxy, against an in-memory MongoDB and the UAT fixture.
 *
 *   VITE_API_URL=/api npm run build -w client && npm run build:azure && npm run smoke:azure
 */
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PKG = join(ROOT, 'build/azure');
const EMAIL = 'admin@parkpermit.test';
const PASSWORD = 'smoke-password';

const freePort = () =>
  new Promise((ok) => {
    const s = createServer().listen(0, () => {
      const { port } = s.address();
      s.close(() => ok(port));
    });
  });

const mongo = await MongoMemoryServer.create();
const uri = mongo.getUri('parkpermit-smoke');
await mongoose.connect(uri);
await mongoose.connection.collection('users').insertOne({
  email: EMAIL,
  passwordHash: await bcrypt.hash(PASSWORD, 10),
  role: 'admin',
});
await mongoose.disconnect();

const port = await freePort();
const base = `http://127.0.0.1:${port}`;
const server = spawn(process.execPath, ['server.mjs'], {
  cwd: PKG,
  env: {
    ...process.env,
    NODE_ENV: 'production',
    PORT: String(port),
    MONGODB_URI: uri,
    JWT_SECRET: 'smoke-jwt-secret',
    CLIENT_DIR: 'public',
    TRUST_PROXY: '1',
    CLIENT_ORIGIN: '',
    ORIGIN_VERIFY_SECRET: '',
  },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let logs = '';
server.stdout.on('data', (d) => (logs += d));
server.stderr.on('data', (d) => (logs += d));

let cookie = '';
async function call(method, path, { json, form } = {}) {
  const res = await fetch(base + path, {
    method,
    headers: {
      ...(cookie ? { cookie } : {}),
      ...(json ? { 'content-type': 'application/json' } : {}),
    },
    body: json ? JSON.stringify(json) : form,
  });
  const set = res.headers.get('set-cookie');
  if (set) cookie = set.split(';')[0];
  const text = await res.text();
  let body = null;
  try {
    body = JSON.parse(text);
  } catch {
    body = text;
  }
  return { status: res.status, body, headers: res.headers, set };
}

const checks = [];
const check = (name, ok, detail = '') => checks.push({ name, ok, detail });

try {
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(`${base}/api/health`)).ok) break;
    } catch {
      /* not listening yet */
    }
    await new Promise((r) => setTimeout(r, 250));
  }

  const health = await call('GET', '/api/health');
  check('server starts and /api/health answers', health.status === 200, `status ${health.status}`);

  const home = await call('GET', '/');
  check(
    'site root serves the React app',
    home.status === 200 && String(home.body).includes('id="root"'),
  );

  const deep = await call('GET', '/terms/abc/lots/LOT-A');
  check(
    'client routes fall back to index.html (no-cache)',
    deep.status === 200 && deep.headers.get('cache-control') === 'no-cache',
  );

  const asset = String(home.body).match(/\/assets\/[^"]+\.js/)?.[0];
  const js = asset ? await call('GET', asset) : { status: 0, headers: new Headers() };
  check(
    'hashed assets are served as immutable',
    js.status === 200 && /immutable/.test(js.headers.get('cache-control') ?? ''),
    asset,
  );

  const unknownApi = await call('GET', '/api/nope');
  check(
    'unknown API paths stay JSON 404s',
    unknownApi.status === 404 && unknownApi.body?.error?.code === 'NOT_FOUND',
  );

  const login = await call('POST', '/api/auth/login', {
    json: { email: EMAIL, password: PASSWORD },
  });
  check(
    'login sets an httpOnly, Secure, SameSite=Strict session cookie',
    login.status === 200 &&
      /HttpOnly/i.test(login.set) &&
      /Secure/i.test(login.set) &&
      /SameSite=Strict/i.test(login.set),
  );

  const term = await call('POST', '/api/terms', { json: { name: 'Smoke term' } });
  check('create term (authenticated)', term.status === 201);

  const form = new FormData();
  for (const f of ['applications', 'lots']) {
    form.set(f, new Blob([readFileSync(join(ROOT, 'data/fixtures/uat', `${f}.csv`))]), `${f}.csv`);
  }
  const upload = await call('POST', `/api/terms/${term.body.id}/upload`, { form });
  check(
    'CSV upload parses the UAT fixture',
    upload.status === 200 && upload.body?.summary?.applicants === 87,
  );

  const run = await call('POST', `/api/terms/${term.body.id}/allocation/run`);
  const s = run.body?.summary ?? {};
  check(
    'allocation runs with the expected UAT outcome',
    run.status === 201 && s.placed === 82 && s.openDecisions === 5 && s.accessibility?.ok === true,
    `placed ${s.placed}, open decisions ${s.openDecisions}`,
  );
} catch (err) {
  check('smoke run completed without throwing', false, String(err?.stack ?? err));
} finally {
  server.kill();
  await mongo.stop();
}

for (const c of checks)
  console.log(`${c.ok ? 'PASS' : 'FAIL'}  ${c.name}${c.detail ? `  (${c.detail})` : ''}`);
const failed = checks.filter((c) => !c.ok).length;
if (failed) console.log(`\nServer output:\n${logs.slice(-2000)}`);
console.log(
  failed ? `\n${failed} smoke check(s) failed.` : `\nAll ${checks.length} smoke checks passed.`,
);
process.exit(failed ? 1 : 0);
