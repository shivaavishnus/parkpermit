import rateLimit from 'express-rate-limit';
import { rateLimited } from '../errors.js';

/**
 * Rate-limit key: the client address without a port. Azure App Service's front end puts
 * "203.0.113.7:51234" in X-Forwarded-For; keying on that would give every request its own
 * counter and disable the limit.
 */
export function clientKey(ip = '') {
  const v4 = ip.match(/^(\d{1,3}(?:\.\d{1,3}){3}):\d+$/);
  if (v4) return v4[1];
  const v6 = ip.match(/^\[([0-9a-f:.]+)\]:\d+$/i);
  if (v6) return v6[1];
  return ip;
}

/** 5 failed login attempts per 15 minutes per client (E1-S1: "5 failed attempts in 15 min are rate-limited"). */
export const loginRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => clientKey(req.ip),
  handler: (req, res, next) =>
    next(rateLimited('Too many failed login attempts. Try again in 15 minutes.')),
});
