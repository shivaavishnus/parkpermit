import rateLimit from 'express-rate-limit';
import { rateLimited } from '../errors.js';

/** 5 failed login attempts per 15 minutes per client (E1-S1: "5 failed attempts in 15 min are rate-limited"). */
export const loginRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res, next) =>
    next(rateLimited('Too many failed login attempts. Try again in 15 minutes.')),
});
