import { Router, type NextFunction, type Response } from 'express';
import { requireAuth, requirePermission } from '../middleware/auth.ts';
import { isSqlServerConfigured } from '../config/env.ts';
import {
  queryCashFlow,
  queryDelinquency,
  queryFinancialKpis,
  queryPayables,
  queryReceivables,
  querySuppliersOpen,
} from '../db/queries/financialSql.ts';
import type {
  CashFlowResponse,
  DelinquencyResponse,
  FinancialDateField,
  FinancialKpis,
  FinancialMetadata,
  PayablesResponse,
  ReceivablesResponse,
  SuppliersOpenResponse,
} from '../../src/types/financial.ts';

const UNCONFIGURED_MSG =
  'SQL Server do ControPlan não configurado neste ambiente. Conecte o banco para visualizar os dados financeiros reais.';

function buildMeta(configured: boolean): FinancialMetadata {
  return configured
    ? { dataSourceMode: 'sqlserver', sqlServerConfigured: true }
    : { dataSourceMode: 'demo', sqlServerConfigured: false, message: UNCONFIGURED_MSG };
}

function parseYmd(val: unknown): string | undefined {
  if (typeof val !== 'string') return undefined;
  const trimmed = val.trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(trimmed) ? trimmed : undefined;
}

function parseDateField(val: unknown): FinancialDateField {
  if (val === 'emissao' || val === 'pagamento' || val === 'vencimento') return val;
  return 'vencimento';
}

function parseLojaId(val: unknown): number | undefined {
  const num = Number(val);
  return Number.isInteger(num) && num > 0 ? num : undefined;
}

function parseSortDir(val: unknown, fallback: 'asc' | 'desc' = 'asc'): 'asc' | 'desc' {
  if (val === 'asc' || val === 'desc') return val;
  return fallback;
}

function handleFinancialSqlError(err: unknown, res: Response, next: NextFunction): void {
  const msg = err instanceof Error ? err.message : '';
  if (/permission was denied|SELECT permission/i.test(msg)) {
    console.error('[Financial SQL Permission Error]', msg.replace(/(password|pwd|secret|token)\s*=\s*[^;\s]+/gi, '$1=***'));
    res.status(403).json({
      error: 'O usuário de conexão ao SQL Server não possui permissão de leitura nas tabelas financeiras do ControPlan.',
    });
    return;
  }
  if (/Invalid object name|Invalid column name/i.test(msg)) {
    console.error('[Financial SQL Schema Error]', msg.replace(/(password|pwd|secret|token)\s*=\s*[^;\s]+/gi, '$1=***'));
    res.status(500).json({
      error: 'Não foi possível consultar a estrutura financeira no banco ControPlan. Verifique as tabelas e permissões configuradas.',
    });
    return;
  }
  next(err);
}

export interface FinancialRouterDeps {
  isConfigured: () => boolean;
  queryFinancialKpis: typeof queryFinancialKpis;
  queryReceivables: typeof queryReceivables;
  queryPayables: typeof queryPayables;
  queryCashFlow: typeof queryCashFlow;
  queryDelinquency: typeof queryDelinquency;
  querySuppliersOpen: typeof querySuppliersOpen;
}

export function createFinancialRouter(deps: FinancialRouterDeps = {
  isConfigured: isSqlServerConfigured,
  queryFinancialKpis,
  queryReceivables,
  queryPayables,
  queryCashFlow,
  queryDelinquency,
  querySuppliersOpen,
}) {
  const router = Router();

  router.get('/kpis', requireAuth, requirePermission('financialOverview'), async (req, res, next) => {
    try {
      const lojaId = parseLojaId(req.query.lojaId);
      const startDate = parseYmd(req.query.startDate);
      const endDate = parseYmd(req.query.endDate);

      if (!deps.isConfigured()) {
        const empty: FinancialKpis = {
          ...buildMeta(false),
          totalReceivableOpen: 0,
          totalReceivableOverdue: 0,
          totalReceivableUpcoming: 0,
          totalPayableOpen: 0,
          totalPayableOverdue: 0,
          totalPayableUpcoming: 0,
          realizedInflowMonth: 0,
          realizedOutflowMonth: 0,
          cashAndBankBalance: 0,
          delinquentClientsCount: 0,
          openSuppliersCount: 0,
          storeBreakdown: [],
          periodStart: startDate,
          periodEnd: endDate,
        };
        res.json(empty);
        return;
      }

      const data = await deps.queryFinancialKpis({ lojaId, startDate, endDate });
      res.json({
        ...buildMeta(true),
        ...data,
      } satisfies FinancialKpis);
    } catch (err) {
      handleFinancialSqlError(err, res, next);
    }
  });

  router.get('/receivables', requireAuth, requirePermission('financialReceivable'), async (req, res, next) => {
    try {
      const page = Math.max(1, Number(req.query.page) || 1);
      const pageSize = Math.min(100, Math.max(10, Number(req.query.pageSize) || 25));
      const search = typeof req.query.search === 'string' ? req.query.search.trim() || undefined : undefined;
      const lojaId = parseLojaId(req.query.lojaId);
      const status = typeof req.query.status === 'string' ? req.query.status.trim() || undefined : undefined;
      const startDate = parseYmd(req.query.startDate);
      const endDate = parseYmd(req.query.endDate);
      const dateField = parseDateField(req.query.dateField);
      const sortBy = typeof req.query.sortBy === 'string' ? req.query.sortBy.trim() : undefined;
      const sortDir = parseSortDir(req.query.sortDir, 'asc');

      if (!deps.isConfigured()) {
        const empty: ReceivablesResponse = {
          ...buildMeta(false),
          data: [],
          total: 0,
          page,
          pageSize,
          summary: {
            totalValorTitulo: 0,
            totalValorPago: 0,
            totalSaldoAberto: 0,
            totalVencido: 0,
            totalTitulos: 0,
            statusDistribution: [],
            timeline: [],
          },
        };
        res.json(empty);
        return;
      }

      const result = await deps.queryReceivables({
        page,
        pageSize,
        search,
        lojaId,
        status,
        startDate,
        endDate,
        dateField,
        sortBy,
        sortDir,
      });

      res.json({
        ...buildMeta(true),
        data: result.data,
        total: result.total,
        page,
        pageSize,
        summary: result.summary,
      } satisfies ReceivablesResponse);
    } catch (err) {
      handleFinancialSqlError(err, res, next);
    }
  });

  router.get('/payables', requireAuth, requirePermission('financialPayable'), async (req, res, next) => {
    try {
      const page = Math.max(1, Number(req.query.page) || 1);
      const pageSize = Math.min(100, Math.max(10, Number(req.query.pageSize) || 25));
      const search = typeof req.query.search === 'string' ? req.query.search.trim() || undefined : undefined;
      const lojaId = parseLojaId(req.query.lojaId);
      const status = typeof req.query.status === 'string' ? req.query.status.trim() || undefined : undefined;
      const startDate = parseYmd(req.query.startDate);
      const endDate = parseYmd(req.query.endDate);
      const dateField = parseDateField(req.query.dateField);
      const sortBy = typeof req.query.sortBy === 'string' ? req.query.sortBy.trim() : undefined;
      const sortDir = parseSortDir(req.query.sortDir, 'asc');

      if (!deps.isConfigured()) {
        const empty: PayablesResponse = {
          ...buildMeta(false),
          data: [],
          total: 0,
          page,
          pageSize,
          summary: {
            totalValorTitulo: 0,
            totalValorPago: 0,
            totalSaldoAberto: 0,
            totalVencido: 0,
            totalTitulos: 0,
            statusDistribution: [],
            timeline: [],
          },
        };
        res.json(empty);
        return;
      }

      const result = await deps.queryPayables({
        page,
        pageSize,
        search,
        lojaId,
        status,
        startDate,
        endDate,
        dateField,
        sortBy,
        sortDir,
      });

      res.json({
        ...buildMeta(true),
        data: result.data,
        total: result.total,
        page,
        pageSize,
        summary: result.summary,
      } satisfies PayablesResponse);
    } catch (err) {
      handleFinancialSqlError(err, res, next);
    }
  });

  router.get('/cash-flow', requireAuth, requirePermission('financialCashFlow'), async (req, res, next) => {
    try {
      const page = Math.max(1, Number(req.query.page) || 1);
      const pageSize = Math.min(200, Math.max(10, Number(req.query.pageSize) || 50));
      const startDate = parseYmd(req.query.startDate);
      const endDate = parseYmd(req.query.endDate);
      const lojaId = parseLojaId(req.query.lojaId);
      const tipo = req.query.tipo === 'E' || req.query.tipo === 'S' ? req.query.tipo : '';
      const origem = req.query.origem === 'banco' || req.query.origem === 'caixa' ? req.query.origem : '';
      const search = typeof req.query.search === 'string' ? req.query.search.trim() || undefined : undefined;

      if (!deps.isConfigured()) {
        const empty: CashFlowResponse = {
          ...buildMeta(false),
          data: [],
          projected: [],
          total: 0,
          page,
          pageSize,
          summary: {
            entradasRealizadas: 0,
            saidasRealizadas: 0,
            resultadoLiquidoRealizado: 0,
            entradasPrevistas: 0,
            saidasPrevistas: 0,
            resultadoPrevisto: 0,
            saldoAtualCaixaBancos: 0,
            saldoProjetado: 0,
            dailySeries: [],
            groupBreakdown: [],
          },
        };
        res.json(empty);
        return;
      }

      const result = await deps.queryCashFlow({
        startDate,
        endDate,
        lojaId,
        tipo,
        origem,
        search,
        page,
        pageSize,
      });

      res.json({
        ...buildMeta(true),
        data: result.data,
        projected: result.projected,
        total: result.total,
        page,
        pageSize,
        summary: result.summary,
      } satisfies CashFlowResponse);
    } catch (err) {
      handleFinancialSqlError(err, res, next);
    }
  });

  router.get('/delinquency', requireAuth, requirePermission('financialDelinquency'), async (req, res, next) => {
    try {
      const page = Math.max(1, Number(req.query.page) || 1);
      const pageSize = Math.min(100, Math.max(10, Number(req.query.pageSize) || 25));
      const search = typeof req.query.search === 'string' ? req.query.search.trim() || undefined : undefined;
      const lojaId = parseLojaId(req.query.lojaId);
      const minDays = Number(req.query.minDays) > 0 ? Math.floor(Number(req.query.minDays)) : undefined;
      const sortBy = typeof req.query.sortBy === 'string' ? req.query.sortBy.trim() : undefined;
      const sortDir = parseSortDir(req.query.sortDir, 'desc');

      if (!deps.isConfigured()) {
        const empty: DelinquencyResponse = {
          ...buildMeta(false),
          data: [],
          total: 0,
          page,
          pageSize,
          summary: {
            totalClientes: 0,
            totalTitulosVencidos: 0,
            totalGeralAberto: 0,
            totalGeralVencido: 0,
            maiorAtrasoDias: 0,
            aging: {
              aging1to7: 0,
              aging8to15: 0,
              aging16to30: 0,
              aging31to60: 0,
              aging61to90: 0,
              agingOver90: 0,
            },
          },
        };
        res.json(empty);
        return;
      }

      const result = await deps.queryDelinquency({
        page,
        pageSize,
        search,
        lojaId,
        minDays,
        sortBy,
        sortDir,
      });

      res.json({
        ...buildMeta(true),
        data: result.data,
        total: result.total,
        page,
        pageSize,
        summary: result.summary,
      } satisfies DelinquencyResponse);
    } catch (err) {
      handleFinancialSqlError(err, res, next);
    }
  });

  router.get('/suppliers-open', requireAuth, requirePermission('financialSuppliers'), async (req, res, next) => {
    try {
      const page = Math.max(1, Number(req.query.page) || 1);
      const pageSize = Math.min(100, Math.max(10, Number(req.query.pageSize) || 25));
      const search = typeof req.query.search === 'string' ? req.query.search.trim() || undefined : undefined;
      const lojaId = parseLojaId(req.query.lojaId);
      const dueBucketRaw = typeof req.query.dueBucket === 'string' ? req.query.dueBucket.trim() : '';
      const dueBucket =
        dueBucketRaw === 'vencidos' ||
        dueBucketRaw === 'hoje' ||
        dueBucketRaw === '7d' ||
        dueBucketRaw === '15d' ||
        dueBucketRaw === '30d'
          ? dueBucketRaw
          : '';
      const sortBy = typeof req.query.sortBy === 'string' ? req.query.sortBy.trim() : undefined;
      const sortDir = parseSortDir(req.query.sortDir, 'desc');

      if (!deps.isConfigured()) {
        const empty: SuppliersOpenResponse = {
          ...buildMeta(false),
          data: [],
          total: 0,
          page,
          pageSize,
          summary: {
            totalFornecedores: 0,
            totalTitulosAbertos: 0,
            totalGeralAberto: 0,
            totalGeralVencido: 0,
            totalVenceHoje: 0,
            totalVence7Dias: 0,
            totalVence15Dias: 0,
            totalVence30Dias: 0,
            totalVenceMais30: 0,
          },
        };
        res.json(empty);
        return;
      }

      const result = await deps.querySuppliersOpen({
        page,
        pageSize,
        search,
        lojaId,
        dueBucket,
        sortBy,
        sortDir,
      });

      res.json({
        ...buildMeta(true),
        data: result.data,
        total: result.total,
        page,
        pageSize,
        summary: result.summary,
      } satisfies SuppliersOpenResponse);
    } catch (err) {
      handleFinancialSqlError(err, res, next);
    }
  });

  return router;
}

export const financialRouter = createFinancialRouter();
