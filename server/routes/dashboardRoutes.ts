import { Router } from 'express';
import { requireAuth, requirePermission } from '../middleware/auth.ts';
import { getDashboardMetrics } from '../services/orderService.ts';
import { parseOrderFilters } from '../utils/filterParser.ts';

export const dashboardRouter = Router();

dashboardRouter.use(requireAuth);

dashboardRouter.get('/metrics', requirePermission('dashboard'), async (req, res, next) => {
  try {
    const filters = parseOrderFilters(req);
    const metrics = await getDashboardMetrics(filters);
    res.json(metrics);
  } catch (err) {
    next(err);
  }
});
