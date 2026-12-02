import { Router } from 'express';
import { z } from 'zod';
import { Term } from '../models/Term.js';
import { notFound } from '../errors.js';
import { validate } from '../middleware/validate.js';
import {
  RESOLVE_ACTIONS,
  listDecisions,
  resolveOpenDecision,
} from '../services/decisionService.js';

/** Mounted under `/api/terms/:termId` by routes/terms.js; requireAuth already applies there. */
export const decisionsRouter = Router({ mergeParams: true });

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

decisionsRouter.use(loadTerm);

const listQuerySchema = z.object({ lot: z.string().optional(), flag: z.string().optional() });

decisionsRouter.get('/decisions', validate(listQuerySchema, 'query'), async (req, res, next) => {
  try {
    const result = await listDecisions(req.term, req.query);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

const resolveBodySchema = z.object({
  action: z.enum(RESOLVE_ACTIONS),
  note: z.string().trim().min(1, 'A note is required for every decision.'),
  targetLotId: z.string().optional(),
  bayType: z.enum(['accessible', 'general']).optional(),
  overrideReason: z.string().optional(),
});

decisionsRouter.post(
  '/decisions/:appId/resolve',
  validate(resolveBodySchema),
  async (req, res, next) => {
    try {
      const result = await resolveOpenDecision(req.term, req.params.appId, req.body);
      res.json(result);
    } catch (err) {
      next(err);
    }
  },
);
