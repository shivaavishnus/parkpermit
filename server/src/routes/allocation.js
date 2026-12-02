import { Router } from 'express';
import { z } from 'zod';
import { Term } from '../models/Term.js';
import { notFound } from '../errors.js';
import { validate } from '../middleware/validate.js';
import { runAllocation, getAllocation, getLotDetail } from '../services/allocationService.js';

/** Mounted under `/api/terms/:termId` by routes/terms.js; requireAuth already applies there. */
export const allocationRouter = Router({ mergeParams: true });

async function loadTerm(req, res, next) {
  try {
    const term = await Term.findById(req.params.termId);
    if (!term) return next(notFound('Term not found.'));
    req.term = term;
    next();
  } catch (err) {
    next(err);
  }
}

allocationRouter.use(loadTerm);

allocationRouter.post('/allocation/run', async (req, res, next) => {
  try {
    const result = await runAllocation(req.term);
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});

const allocationQuerySchema = z.object({
  lot: z.string().optional(),
  flag: z.string().optional(),
  status: z.string().optional(),
});

allocationRouter.get(
  '/allocation',
  validate(allocationQuerySchema, 'query'),
  async (req, res, next) => {
    try {
      const result = await getAllocation(req.term, req.query);
      res.json(result);
    } catch (err) {
      next(err);
    }
  },
);

allocationRouter.get('/lots/:lotId', async (req, res, next) => {
  try {
    const result = await getLotDetail(req.term, req.params.lotId);
    res.json(result);
  } catch (err) {
    next(err);
  }
});
