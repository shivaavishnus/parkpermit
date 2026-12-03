import { describe, it, expect } from 'vitest';
import { moveSetCookie } from '../src/lambda.js';

describe('moveSetCookie (API Gateway v2 cookies)', () => {
  it('moves a Set-Cookie header into the cookies array', () => {
    const out = moveSetCookie({
      statusCode: 200,
      headers: { 'set-cookie': 'a=1; HttpOnly', 'x-y': 'z' },
      cookies: [],
    });
    expect(out.cookies).toEqual(['a=1; HttpOnly']);
    expect(out.headers).toEqual({ 'x-y': 'z' });
  });

  it('keeps several cookies and any already in the array', () => {
    const out = moveSetCookie({ headers: { 'Set-Cookie': ['a=1', 'b=2'] }, cookies: ['c=3'] });
    expect(out.cookies).toEqual(['c=3', 'a=1', 'b=2']);
  });

  it('leaves responses without cookies untouched', () => {
    const res = { statusCode: 204, headers: { 'content-type': 'text/plain' } };
    expect(moveSetCookie(res)).toBe(res);
  });
});
