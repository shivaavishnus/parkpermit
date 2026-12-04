import { Router } from 'express';
import { requireAuth } from '../middleware/requireAuth.js';
import { allocationConfig } from '../config/allocation.js';
import { campusRules } from '../services/rulesService.js';

/** E10-S8: read-only campus rules. */
export const rulesRouter = Router();
rulesRouter.use(requireAuth);
rulesRouter.get('/', async (req, res, next) => {
  try {
    res.json(await campusRules(allocationConfig));
  } catch (err) {
    next(err);
  }
});
