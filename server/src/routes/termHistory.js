import { Router } from 'express';
import { z } from 'zod';
import { Term } from '../models/Term.js';
import { notFound } from '../errors.js';
import { validate } from '../middleware/validate.js';
import { allocationConfig } from '../config/allocation.js';
import { listLots, updateLot } from '../services/lotService.js';
import { plannedVsObserved, termPermits, termWaitlist } from '../services/historyService.js';
import { cancelPermit, carryOverReport } from '../services/carryOverService.js';

/** E10: lots, history and carry-over for one term. Mounted under `/api/terms/:termId`. */
export const termHistoryRouter = Router({ mergeParams: true });

termHistoryRouter.use(async (req, res, next) => {
  try {
    const term = await Term.findById(req.params.termId);
    if (!term) return next(notFound('Term not found.'));
    req.term = term;
    next();
  } catch (err) {
    next(err);
  }
});

const handle = (fn) => async (req, res, next) => {
  try {
    res.json(await fn(req));
  } catch (err) {
    next(err);
  }
};

const count = z.number().int().min(0).max(10000);
const pool = z
  .object({ total: count, accessible: count, visitor: count, reserved: count })
  .partial()
  .strict();
const lotSchema = z
  .object({
    name: z.string().trim().min(1).max(80).optional(),
    block: z
      .string()
      .trim()
      .regex(/^[A-Za-z0-9]{1,4}$/)
      .optional(),
    car: pool.optional(),
    bike: pool.optional(),
    distances: z.record(z.string().regex(/^[A-Za-z0-9]{1,4}$/), z.number().min(0)).optional(),
    note: z.string().trim().max(500).optional(),
  })
  .strict();

termHistoryRouter.get(
  '/lots',
  handle((req) => listLots(req.term)),
);
termHistoryRouter.put(
  '/lots/:lotId',
  validate(lotSchema),
  handle((req) => updateLot(req.term, req.params.lotId, req.body)),
);
termHistoryRouter.get(
  '/permits',
  handle((req) => termPermits(req.term)),
);
termHistoryRouter.get(
  '/waitlist',
  handle((req) => termWaitlist(req.term)),
);
termHistoryRouter.get(
  '/planned-vs-observed',
  handle((req) => plannedVsObserved(req.term, allocationConfig)),
);
termHistoryRouter.get(
  '/carry-over',
  handle((req) => carryOverReport(req.term)),
);
termHistoryRouter.post(
  '/permits/:permitId/cancel',
  validate(z.object({ note: z.string().trim().min(1, 'A note is required.').max(500) })),
  handle((req) => cancelPermit(req.term._id, req.params.permitId, req.body)),
);
