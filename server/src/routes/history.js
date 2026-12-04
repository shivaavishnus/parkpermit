import { Router } from 'express';
import { requireAuth } from '../middleware/requireAuth.js';
import { notFound } from '../errors.js';
import { applicantHistory, historySummary, historyTerms } from '../services/historyService.js';

/** Read-only history: counts, one row per term (E10-S2) and one applicant across terms (E10-S3). */
export const historyRouter = Router();
historyRouter.use(requireAuth);

const handle = (fn) => async (req, res, next) => {
  try {
    res.json(await fn(req));
  } catch (err) {
    next(err);
  }
};

historyRouter.get(
  '/',
  handle(() => historySummary()),
);
historyRouter.get(
  '/terms',
  handle(() => historyTerms()),
);
historyRouter.get(
  '/applicants/:appId',
  handle(async (req) => {
    const result = await applicantHistory(req.params.appId);
    if (!result) throw notFound('No applications for this applicant.');
    return result;
  }),
);
