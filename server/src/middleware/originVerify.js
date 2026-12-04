import { timingSafeEqual } from 'node:crypto';

const HEADER = 'x-origin-verify';

function same(a, b) {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && timingSafeEqual(x, y);
}

/**
 * In AWS the API is reachable only through CloudFront, which adds a secret `X-Origin-Verify`
 * header. Requests that reach the API Gateway URL directly are rejected. With no secret
 * configured (local dev, tests) the check is off.
 */
export function originVerify(secret) {
  return (req, res, next) => {
    if (!secret || same(req.get(HEADER) ?? '', secret)) return next();
    res.status(403).json({
      error: { code: 'UNAUTHORIZED', message: 'Requests must come through the site.' },
    });
  };
}
