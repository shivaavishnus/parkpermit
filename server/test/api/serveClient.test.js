import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import express from 'express';
import request from 'supertest';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { serveClient } from '../../src/middleware/serveClient.js';

let dir;
let app;

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'pp-client-'));
  mkdirSync(join(dir, 'assets'));
  writeFileSync(join(dir, 'index.html'), '<!doctype html><div id="root"></div>');
  writeFileSync(join(dir, 'assets', 'index-abc123.js'), 'console.log(1)');
  app = express();
  app.get('/api/health', (req, res) => res.json({ ok: true }));
  app.use(serveClient(dir));
  app.use((req, res) =>
    res.status(404).json({ error: { code: 'NOT_FOUND', message: 'No route' } }),
  );
});

afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe('serveClient (one origin for site and API on Azure)', () => {
  it('serves index.html for the root and for client-side routes, never cached', async () => {
    for (const path of ['/', '/terms/t1/lots/LOT-A', '/login']) {
      const res = await request(app).get(path).expect(200);
      expect(res.text).toContain('id="root"');
      expect(res.headers['cache-control']).toBe('no-cache');
    }
  });

  it('serves hashed assets as immutable and 404s missing ones', async () => {
    const res = await request(app).get('/assets/index-abc123.js').expect(200);
    expect(res.headers['cache-control']).toMatch(/immutable/);
    await request(app).get('/assets/missing.js').expect(404);
  });

  it('leaves /api to the API, including unknown API paths', async () => {
    await request(app).get('/api/health').expect(200, { ok: true });
    const res = await request(app).get('/api/nope').expect(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  it('is off when no directory is configured or the build is missing', async () => {
    const off = express()
      .use(serveClient(''))
      .use((req, res) => res.sendStatus(404));
    await request(off).get('/').expect(404);
    const missing = express()
      .use(serveClient(join(dir, 'nope')))
      .use((req, res) => res.sendStatus(404));
    await request(missing).get('/').expect(404);
  });
});
