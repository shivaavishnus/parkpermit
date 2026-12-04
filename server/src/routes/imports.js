import { Router } from 'express';
import multer from 'multer';
import { timingSafeEqual, createHash } from 'node:crypto';
import { z } from 'zod';
import { requireAuth } from '../middleware/requireAuth.js';
import { validate } from '../middleware/validate.js';
import { env } from '../config/env.js';
import { unauthorized, validationError } from '../errors.js';
import {
  importAccessibilityCsv,
  importGateCounts,
  importGateCountsCsv,
  listImportRuns,
} from '../services/importService.js';

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });

const handle = (fn) => async (req, res, next) => {
  try {
    res.json(await fn(req));
  } catch (err) {
    next(err);
  }
};

/** E10-S6: admin imports and the Data sources page. */
export const importsRouter = Router();
importsRouter.use(requireAuth);

const fileText = (req) => {
  if (!req.file) throw validationError('Choose a CSV file.');
  return req.file.buffer.toString('utf8');
};

importsRouter.get(
  '/',
  handle(() => listImportRuns()),
);
importsRouter.post(
  '/gate-counts',
  upload.single('file'),
  handle((req) => importGateCountsCsv(fileText(req), { via: 'admin' })),
);
importsRouter.post(
  '/accessibility-records',
  upload.single('file'),
  handle((req) => importAccessibilityCsv(fileText(req), { via: 'admin' })),
);

/** Constant-time comparison of the presented key with FEED_KEY (both hashed to equal length). */
export function feedKeyMatches(presented, expected) {
  if (!expected || !presented) return false;
  const a = createHash('sha256').update(String(presented)).digest();
  const b = createHash('sha256').update(String(expected)).digest();
  return timingSafeEqual(a, b);
}

/**
 * E10-S6: machine feed for the gate-counting system. No session; a shared key in
 * `X-Feed-Key`. Off (401 for every request) unless FEED_KEY is configured.
 */
export const feedsRouter = Router();
const feedSchema = z.object({
  readings: z
    .array(
      z.object({
        date: z.string(),
        lot_id: z.string(),
        vehicle: z.string(),
        hour: z.number().int(),
        observed_count: z.number().int(),
        counter: z.string().optional(),
        count_includes: z.string().optional(),
      }),
    )
    .min(1)
    .max(5000),
});
feedsRouter.post(
  '/gate-counts',
  (req, res, next) =>
    feedKeyMatches(req.get('x-feed-key'), env.feedKey)
      ? next()
      : next(unauthorized('A valid feed key is required.')),
  validate(feedSchema),
  handle((req) => importGateCounts(req.body.readings, { via: 'feed' })),
);
