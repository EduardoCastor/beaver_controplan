import { Router } from 'express';
import { requireAuth } from '../middleware/auth.ts';
import { getOverviewAnalytics, getSalesDashboardAnalytics } from '../services/analyticsService.ts';
import { parseAnalyticsFilters } from '../utils/filterParser.ts';

export const analyticsRouter = Router();

analyticsRouter.use(requireAuth);

analyticsRouter.get('/overview', async (req, res, next) => {
  try {
    const filters = parseAnalyticsFilters(req);
    const data = await getOverviewAnalytics(filters);
    res.json(data);
  } catch (err) {
    next(err);
  }
});

analyticsRouter.get('/sales', async (req, res, next) => {
  try {
    const filters = parseAnalyticsFilters(req);
    const data = await getSalesDashboardAnalytics(filters);
    res.json(data);
  } catch (err) {
    next(err);
  }
});
