import { Router } from 'express';
import { requireAuth, requirePermission } from '../middleware/auth.ts';
import { HttpError } from '../middleware/errorHandler.ts';
import { isSqlServerConfigured } from '../config/env.ts';
import {
  queryFinancialKpis,
  queryReceivables,
  queryPayables,
  queryCashFlow,
  queryDelinquency,
  querySuppliersOpen,
} from '../db/queries/financialSql.ts';

export const financialRouter = Router();

// Demo fallback data if SQL Server is unconfigured
const DEMO_FINANCIAL_KPIS = {
  totalReceivableOpen: 1245890.50,
  totalReceivableOverdue: 215430.20,
  totalPayableOpen: 840920.10,
  totalPayableOverdue: 95400.00,
  realizedInflowMonth: 780450.00,
  realizedOutflowMonth: 650200.00,
  cashAndBankBalance: 1450200.00,
  delinquentClientsCount: 14,
};

financialRouter.get('/kpis', requireAuth, requirePermission('financialOverview'), async (_req, res, next) => {
  try {
    if (!isSqlServerConfigured()) {
      res.json(DEMO_FINANCIAL_KPIS);
      return;
    }
    const data = await queryFinancialKpis();
    res.json(data);
  } catch (err) {
    next(err);
  }
});

financialRouter.get('/receivables', requireAuth, requirePermission('financialReceivable'), async (req, res, next) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const pageSize = Math.min(100, Math.max(10, Number(req.query.pageSize) || 25));
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : undefined;
    const lojaId = req.query.lojaId ? Number(req.query.lojaId) : undefined;
    const status = typeof req.query.status === 'string' ? req.query.status.trim() : undefined;

    if (!isSqlServerConfigured()) {
      res.json({ data: [], total: 0, page, pageSize });
      return;
    }

    const data = await queryReceivables({ page, pageSize, search, lojaId, status });
    res.json({ data, total: data.length, page, pageSize });
  } catch (err) {
    next(err);
  }
});

financialRouter.get('/payables', requireAuth, requirePermission('financialPayable'), async (req, res, next) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const pageSize = Math.min(100, Math.max(10, Number(req.query.pageSize) || 25));
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : undefined;
    const lojaId = req.query.lojaId ? Number(req.query.lojaId) : undefined;
    const status = typeof req.query.status === 'string' ? req.query.status.trim() : undefined;

    if (!isSqlServerConfigured()) {
      res.json({ data: [], total: 0, page, pageSize });
      return;
    }

    const data = await queryPayables({ page, pageSize, search, lojaId, status });
    res.json({ data, total: data.length, page, pageSize });
  } catch (err) {
    next(err);
  }
});

financialRouter.get('/cash-flow', requireAuth, requirePermission('financialCashFlow'), async (req, res, next) => {
  try {
    const startDate = typeof req.query.startDate === 'string' ? req.query.startDate.trim() : undefined;
    const endDate = typeof req.query.endDate === 'string' ? req.query.endDate.trim() : undefined;
    const lojaId = req.query.lojaId ? Number(req.query.lojaId) : undefined;

    if (!isSqlServerConfigured()) {
      res.json([]);
      return;
    }

    const data = await queryCashFlow({ startDate, endDate, lojaId });
    res.json(data);
  } catch (err) {
    next(err);
  }
});

financialRouter.get('/delinquency', requireAuth, requirePermission('financialDelinquency'), async (_req, res, next) => {
  try {
    if (!isSqlServerConfigured()) {
      res.json([]);
      return;
    }

    const data = await queryDelinquency();
    res.json(data);
  } catch (err) {
    next(err);
  }
});

financialRouter.get('/suppliers-open', requireAuth, requirePermission('financialSuppliers'), async (_req, res, next) => {
  try {
    if (!isSqlServerConfigured()) {
      res.json([]);
      return;
    }

    const data = await querySuppliersOpen();
    res.json(data);
  } catch (err) {
    next(err);
  }
});
