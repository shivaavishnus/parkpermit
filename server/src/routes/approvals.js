import { Router } from 'express';
import { z } from 'zod';
import { Term } from '../models/Term.js';
import { notFound } from '../errors.js';
import { validate } from '../middleware/validate.js';
import { approveLot, unapproveLot, finalizeTerm, exportCsv } from '../services/approvalService.js';
import { listAudit } from '../services/auditService.js';

/** Mounted under `/api/terms/:termId` by routes/terms.js; requireAuth already applies there. */
export const approvalsRouter = Router({ mergeParams: true });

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

approvalsRouter.use(loadTerm);

const approveSchema = z.object({
  overrideReason: z.string().trim().max(500).optional(),
  note: z.string().trim().max(500).optional(),
  expectedVersion: z.number().int().optional(),
});
const plainSchema = z.object({
  note: z.string().trim().max(500).optional(),
  expectedVersion: z.number().int().optional(),
});

const handle = (fn) => async (req, res, next) => {
  try {
    res.json(await fn(req));
  } catch (err) {
    next(err);
  }
};

approvalsRouter.post(
  '/lots/:lotId/approve',
  validate(approveSchema),
  handle((req) => approveLot(req.term, req.params.lotId, req.body)),
);
approvalsRouter.post(
  '/lots/:lotId/unapprove',
  validate(plainSchema),
  handle((req) => unapproveLot(req.term, req.params.lotId, req.body)),
);
approvalsRouter.post(
  '/finalize',
  validate(plainSchema),
  handle((req) => finalizeTerm(req.term, req.body)),
);

approvalsRouter.get('/export.csv', async (req, res, next) => {
  try {
    const csv = await exportCsv(req.term);
    const safeName = req.term.name.replace(/[^a-z0-9-]+/gi, '-').toLowerCase();
    res.type('text/csv');
    res.attachment(`parkpermit-${safeName || 'term'}-allocation.csv`);
    res.send(csv);
  } catch (err) {
    next(err);
  }
});

const auditQuerySchema = z.object({ action: z.string().max(40).optional() });
approvalsRouter.get(
  '/audit',
  validate(auditQuerySchema, 'query'),
  handle((req) => listAudit(req.term, req.query)),
);
