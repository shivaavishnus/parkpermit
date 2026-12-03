import { describe, it, expect } from 'vitest';
import express from 'express';
import request from 'supertest';
import { originVerify } from '../../src/middleware/originVerify.js';

function appWith(secret) {
  const app = express();
  app.use(originVerify(secret));
  app.get('/api/health', (req, res) => res.json({ ok: true }));
  return app;
}

describe('originVerify (requests must come through CloudFront)', () => {
  it('is off when no secret is configured (local dev and tests)', async () => {
    await request(appWith('')).get('/api/health').expect(200);
  });

  it('accepts the request when the CloudFront header matches', async () => {
    await request(appWith('s3cret-value'))
      .get('/api/health')
      .set('X-Origin-Verify', 's3cret-value')
      .expect(200, { ok: true });
  });

  it.each([
    ['missing', undefined],
    ['wrong', 'nope'],
    ['a prefix', 's3cret'],
  ])('rejects a %s header with the standard error shape', async (_label, value) => {
    const req = request(appWith('s3cret-value')).get('/api/health');
    if (value !== undefined) req.set('X-Origin-Verify', value);
    const res = await req.expect(403);
    expect(res.body).toEqual({
      error: { code: 'UNAUTHORIZED', message: 'Requests must come through the site.' },
    });
  });
});
