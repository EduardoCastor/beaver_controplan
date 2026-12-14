import { Router } from 'express';
import { requireAuth, requirePermission } from '../middleware/auth.ts';
import {
  getCustomerHistoryAnalytics,
  getCustomersLastPurchasesAnalytics,
  getOverviewAnalytics,
  getSalesDashboardAnalytics,
  getTopCustomersAnalytics,
} from '../services/analyticsService.ts';
import {
  parseAnalyticsFilters,
  parseCustomerLastPurchasesQuery,
} from '../utils/filterParser.ts';
import { HttpError } from '../middleware/errorHandler.ts';

export const analyticsRouter = Router();

analyticsRouter.use(requireAuth);

analyticsRouter.get('/overview', requirePermission('overview'), async (req, res, next) => {
  try {
    const filters = parseAnalyticsFilters(req);
    const data = await getOverviewAnalytics(filters);
    res.json(data);
  } catch (err) {
    next(err);
  }
});

analyticsRouter.get('/sales', requirePermission('dashboard'), async (req, res, next) => {
  try {
    const filters = parseAnalyticsFilters(req);
    const data = await getSalesDashboardAnalytics(filters);
    res.json(data);
  } catch (err) {
    next(err);
  }
});

analyticsRouter.get('/customers/top', requirePermission('overview'), async (req, res, next) => {
  try {
    const filters = parseAnalyticsFilters(req);
    const data = await getTopCustomersAnalytics(filters);
    res.json(data);
  } catch (err) {
    next(err);
  }
});

analyticsRouter.get('/customers/last-purchases', requirePermission('overview'), async (req, res, next) => {
  try {
    const query = parseCustomerLastPurchasesQuery(req);
    const data = await getCustomersLastPurchasesAnalytics(query);
    res.json(data);
  } catch (err) {
    next(err);
  }
});

analyticsRouter.get('/customers/:clienteId/history', requirePermission('overview'), async (req, res, next) => {
  try {
    const clienteId = Number(req.params.clienteId);
    if (!Number.isInteger(clienteId) || clienteId <= 0) {
      throw new HttpError(400, 'Código interno do cliente inválido.');
    }
    const { billingStatuses } = parseAnalyticsFilters(req);
    const data = await getCustomerHistoryAnalytics(clienteId, billingStatuses);
    if (!data) {
      throw new HttpError(404, 'Cliente não encontrado.');
    }
    res.json(data);
  } catch (err) {
    next(err);
  }
});
