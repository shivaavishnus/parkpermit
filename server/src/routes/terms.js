import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { requireAuth } from '../middleware/requireAuth.js';
import { validate } from '../middleware/validate.js';
import { Term } from '../models/Term.js';
import { ingestTermUpload } from '../services/ingestService.js';
import { allocationRouter } from './allocation.js';
import { decisionsRouter } from './decisions.js';
import { movesRouter } from './moves.js';
import { approvalsRouter } from './approvals.js';
import { notFound, validationError } from '../errors.js';

export const termsRouter = Router();
termsRouter.use(requireAuth);

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 2 * 1024 * 1024 } });
const createTermSchema = z.object({ name: z.string().min(1) });

const toTermDto = (term) => ({
  id: term._id,
  name: term.name,
  code: term.code ?? null,
  status: term.status,
  startsOn: term.startsOn ?? null,
  endsOn: term.endsOn ?? null,
  finalizedAt: term.finalizedAt ?? null,
  createdAt: term.createdAt ?? null,
  uploadSummary: term.uploadSummary,
});

/** Every saved term, newest first, so the admin can return to any of them. */
termsRouter.get('/', async (req, res, next) => {
  try {
    const terms = await Term.find().sort({ createdAt: -1 }).lean();
    res.json({ items: terms.map(toTermDto) });
  } catch (err) {
    next(err);
  }
});

termsRouter.post('/', validate(createTermSchema), async (req, res, next) => {
  try {
    const term = await Term.create({ name: req.body.name });
    res.status(201).json(toTermDto(term));
  } catch (err) {
    next(err);
  }
});

termsRouter.get('/:termId', async (req, res, next) => {
  try {
    const term = await Term.findById(req.params.termId);
    if (!term) return next(notFound('Term not found.'));
    res.json(toTermDto(term));
  } catch (err) {
    next(err);
  }
});

termsRouter.post(
  '/:termId/upload',
  upload.fields([
    { name: 'applications', maxCount: 1 },
    { name: 'lots', maxCount: 1 },
  ]),
  async (req, res, next) => {
    try {
      const term = await Term.findById(req.params.termId);
      if (!term) return next(notFound('Term not found.'));

      const appsFile = req.files?.applications?.[0];
      const lotsFile = req.files?.lots?.[0];
      if (!appsFile || !lotsFile) {
        return next(validationError('Both applications.csv and lots.csv are required.'));
      }

      const report = await ingestTermUpload({
        term,
        applicationsCsv: appsFile.buffer.toString('utf8'),
        lotsCsv: lotsFile.buffer.toString('utf8'),
        confirm: req.query.confirm === 'true',
      });
      res.json(report);
    } catch (err) {
      next(err);
    }
  },
);

termsRouter.use('/:termId', allocationRouter);
termsRouter.use('/:termId', decisionsRouter);
termsRouter.use('/:termId', movesRouter);
termsRouter.use('/:termId', approvalsRouter);
