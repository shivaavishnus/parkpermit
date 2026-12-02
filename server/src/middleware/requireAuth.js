import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { unauthorized } from '../errors.js';

export const SESSION_COOKIE = 'pp_session';

/** Rejects with 401 UNAUTHORIZED unless the session cookie holds a currently-valid JWT. */
export function requireAuth(req, res, next) {
  const token = req.cookies?.[SESSION_COOKIE];
  if (!token) return next(unauthorized());
  try {
    req.user = jwt.verify(token, env.jwtSecret);
    next();
  } catch {
    next(unauthorized());
  }
}
