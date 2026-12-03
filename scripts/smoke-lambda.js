#!/usr/bin/env node
/**
 * Smoke-test the *bundled* Lambda (build/lambda/index.mjs) with API Gateway HTTP API (v2)
 * events, against an in-memory MongoDB and the synthetic UAT fixture. No AWS needed.
 *
 *   npm run build:lambda && npm run smoke:lambda
 *
 * Proves the bundle starts, enforces the CloudFront origin header, keeps sessions in cookies,
 * accepts multipart CSV uploads (base64 bodies) and runs the allocation end to end.
 */
import { readFileSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ORIGIN_SECRET = 'smoke-origin-secret';
const EMAIL = 'admin@parkpermit.test';
const PASSWORD = 'smoke-password';

const mongo = await MongoMemoryServer.create();
const uri = mongo.getUri('parkpermit-smoke');
Object.assign(process.env, {
  NODE_ENV: 'production',
  MONGODB_URI: uri,
  JWT_SECRET: 'smoke-jwt-secret',
  ORIGIN_VERIFY_SECRET: ORIGIN_SECRET,
  TRUST_PROXY: '1',
  CLIENT_ORIGIN: '',
});

// Seed the admin with the script's own driver; the bundle has its own copy of mongoose.
await mongoose.connect(uri);
await mongoose.connection.collection('users').insertOne({
  email: EMAIL,
  passwordHash: await bcrypt.hash(PASSWORD, 10),
  role: 'admin',
});
await mongoose.disconnect();

const { handler } = await import(pathToFileURL(join(ROOT, 'build/lambda/index.mjs')).href);

let n = 0;
function event(
  method,
  path,
  { headers = {}, body, base64 = false, cookies = [], query = '' } = {},
) {
  return {
    version: '2.0',
    routeKey: '$default',
    rawPath: path,
    rawQueryString: query,
    cookies,
    headers: { host: 'smoke.example', 'x-forwarded-for': '203.0.113.9', ...headers },
    requestContext: {
      accountId: '000000000000',
      apiId: 'smoke',
      domainName: 'smoke.example',
      requestId: `req-${++n}`,
      routeKey: '$default',
      stage: '$default',
      timeEpoch: Date.now(),
      http: { method, path, protocol: 'HTTP/1.1', sourceIp: '198.51.100.1', userAgent: 'smoke' },
    },
    body,
    isBase64Encoded: base64,
  };
}

let cookie = [];
const viaCloudFront = { 'x-origin-verify': ORIGIN_SECRET };
async function call(method, path, opts = {}) {
  const res = await handler(
    event(method, path, {
      ...opts,
      cookies: cookie,
      headers: { ...viaCloudFront, ...opts.headers },
    }),
    { callbackWaitsForEmptyEventLoop: true },
  );
  if (res.cookies?.length) cookie = res.cookies.map((c) => c.split(';')[0]);
  const text = res.isBase64Encoded ? Buffer.from(res.body, 'base64').toString() : res.body;
  return { status: res.statusCode, json: text ? JSON.parse(text) : null, raw: res };
}
const json = (obj) => ({
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(obj),
});

function multipart(files) {
  const boundary = '----smoke' + Date.now();
  const parts = files.map(({ field, name, content }) =>
    Buffer.concat([
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="${field}"; filename="${name}"\r\nContent-Type: text/csv\r\n\r\n`,
      ),
      content,
      Buffer.from('\r\n'),
    ]),
  );
  const body = Buffer.concat([...parts, Buffer.from(`--${boundary}--\r\n`)]);
  return {
    headers: { 'content-type': `multipart/form-data; boundary=${boundary}` },
    body: body.toString('base64'),
    base64: true,
  };
}

const checks = [];
function check(name, ok, detail = '') {
  checks.push({ name, ok, detail });
}

try {
  const direct = await handler(event('GET', '/api/health'), {});
  check(
    'direct API call without CloudFront header is rejected',
    direct.statusCode === 403,
    `status ${direct.statusCode}`,
  );

  const health = await call('GET', '/api/health');
  check('health via CloudFront header', health.status === 200, `status ${health.status}`);

  const bad = await call('POST', '/api/auth/login', json({ email: EMAIL, password: 'wrong' }));
  check('wrong password gets the generic 401', bad.status === 401, bad.json?.error?.message);

  const login = await call('POST', '/api/auth/login', json({ email: EMAIL, password: PASSWORD }));
  const setCookie = (login.raw.cookies ?? []).join('; ');
  check(
    'login sets an httpOnly, Secure, SameSite=Strict session cookie',
    login.status === 200 &&
      /HttpOnly/i.test(setCookie) &&
      /Secure/i.test(setCookie) &&
      /SameSite=Strict/i.test(setCookie),
    setCookie.replace(/=[^;]+/, '=…'),
  );

  const me = await call('GET', '/api/auth/me');
  check(
    'session cookie authenticates the next request',
    me.status === 200 && me.json?.email === EMAIL,
  );

  const term = await call('POST', '/api/terms', json({ name: 'Smoke term' }));
  check('create term', term.status === 201, term.json?.id);

  const fixture = (f) => readFileSync(join(ROOT, 'data/fixtures/uat', f));
  const upload = await call(
    'POST',
    `/api/terms/${term.json.id}/upload`,
    multipart([
      { field: 'applications', name: 'applications.csv', content: fixture('applications.csv') },
      { field: 'lots', name: 'lots.csv', content: fixture('lots.csv') },
    ]),
  );
  check(
    'multipart CSV upload (base64 body) parses the UAT fixture',
    upload.status === 200 && upload.json?.summary?.applicants === 87 && upload.json?.canAllocate,
    `${upload.json?.summary?.applicants} applicants`,
  );

  const run = await call('POST', `/api/terms/${term.json.id}/allocation/run`);
  const s = run.json?.summary ?? {};
  check(
    'allocation runs with the expected UAT outcome',
    run.status === 201 && s.placed === 82 && s.openDecisions === 5 && s.accessibility?.ok === true,
    `placed ${s.placed}, open decisions ${s.openDecisions}, accessibility ok ${s.accessibility?.ok}`,
  );

  const lot = await call('GET', `/api/terms/${term.json.id}/lots/LOT-A`);
  const car = lot.json?.occupancy?.car?.load ?? {};
  check(
    'lot detail shows shift sharing in Library Lot',
    car.early === 13 && car.night === 9,
    JSON.stringify(car),
  );

  const logout = await call('POST', '/api/auth/logout');
  cookie = [];
  const after = await call('GET', '/api/auth/me');
  check('logout ends the session', logout.status === 204 && after.status === 401);
} catch (err) {
  check('smoke run completed without throwing', false, String(err?.stack ?? err));
} finally {
  await mongo.stop();
}

for (const c of checks)
  console.log(`${c.ok ? 'PASS' : 'FAIL'}  ${c.name}${c.detail ? `  (${c.detail})` : ''}`);
const failed = checks.filter((c) => !c.ok).length;
console.log(
  failed ? `\n${failed} smoke check(s) failed.` : `\nAll ${checks.length} smoke checks passed.`,
);
process.exit(failed ? 1 : 0);
