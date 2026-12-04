import { Router } from 'express';
import { requireAuth } from '../middleware/requireAuth.js';
import { historySummary } from '../services/historyService.js';

/** Read-only history loaded from the two-term synthetic dataset. */
export const historyRouter = Router();
historyRouter.use(requireAuth);

historyRouter.get('/', async (req, res, next) => {
  try {
    res.json(await historySummary());
  } catch (err) {
    next(err);
  }
});
