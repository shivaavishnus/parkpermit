import { Router } from 'express';
import { z } from 'zod';
import { Term } from '../models/Term.js';
import { notFound } from '../errors.js';
import { validate } from '../middleware/validate.js';
import { previewMove, commitMove, undoLastMove } from '../services/moveService.js';

/** Mounted under `/api/terms/:termId` by routes/terms.js; requireAuth already applies there. */
export const movesRouter = Router({ mergeParams: true });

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

movesRouter.use(loadTerm);

const targetSchema = z.object({
  appId: z.string().min(1),
  targetLotId: z.string().min(1),
  bayType: z.enum(['accessible', 'general']).optional(),
});

movesRouter.post('/moves/preview', validate(targetSchema), async (req, res, next) => {
  try {
    const result = await previewMove(req.term, req.body);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

const commitSchema = targetSchema.extend({
  note: z.string().trim().min(1, 'A note is required for every move.'),
  overrideReason: z.string().optional(),
  expectedVersion: z.number().int(),
});

movesRouter.post('/moves', validate(commitSchema), async (req, res, next) => {
  try {
    const { appId, ...body } = req.body;
    const result = await commitMove(req.term, appId, body);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

movesRouter.post('/moves/undo', async (req, res, next) => {
  try {
    const result = await undoLastMove(req.term);
    res.json(result);
  } catch (err) {
    next(err);
  }
});
