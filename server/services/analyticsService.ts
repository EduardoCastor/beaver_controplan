import { isSqlServerConfigured } from '../config/env.ts';
import { getAppSettings } from '../config/store.ts';
import {
  queryDemoCustomerHistory,
  queryDemoCustomersLastPurchases,
  queryDemoDimensions,
  queryDemoInactiveCustomersCount,
  queryDemoNewCustomersCount,
  queryDemoPeriodSummary,
  queryDemoSeries,
  queryDemoTopCustomers,
} from '../db/analyticsDemo.ts';
import {
  formatBucketLabel,
  queryCustomerHistoryFromSql,
  queryCustomersLastPurchasesFromSql,
  queryDimensionsFromSql,
  queryInactiveCustomersCountFromSql,
  queryNewCustomersCountFromSql,
  queryPeriodSummaryFromSql,
  querySeriesFromSql,
  queryTopCustomersFromSql,
  type PeriodSummaryAgg,
} from '../db/queries/analyticsSql.ts';
import { fetchStatusCatalogFromSql } from '../db/queries/ordersSql.ts';
import { getSqlPool, sql } from '../db/sqlServerClient.ts';
import type {
  AnalyticsFilters,
  AnalyticsGranularity,
  AnalyticsSeriesPoint,
  AppSettings,
  CustomerHistoryResponse,
  CustomerLastPurchasesQuery,
  CustomerLastPurchasesResponse,
  KpiComparison,
  OverviewAnalyticsResponse,
  PeriodRangeInfo,
  SalesDashboardResponse,
  TopCustomerItem,
  TopCustomersResponse,
} from '../../src/types/erp.ts';

const CACHE_TTL_MS = 30_000;
const analyticsCache = new Map<string, { expiresAt: number; payload: unknown }>();

export function clearAnalyticsCache(): void {
  analyticsCache.clear();
}

function getCached<T>(key: string): T | null {
  const hit = analyticsCache.get(key);
  if (!hit) return null;
  if (Date.now() > hit.expiresAt) {
    analyticsCache.delete(key);
    return null;
  }
  return hit.payload as T;
}

function setCached(key: string, payload: unknown): void {
  if (analyticsCache.size > 150) {
    const oldestKey = analyticsCache.keys().next().value;
    if (oldestKey) analyticsCache.delete(oldestKey);
  }
  analyticsCache.set(key, { expiresAt: Date.now() + CACHE_TTL_MS, payload });
}

async function tryGetSqlPool(): Promise<sql.ConnectionPool | null> {
  if (!isSqlServerConfigured()) return null;
  try {
    return await getSqlPool();
  } catch {
    return null;
  }
}

function parseUtcDate(ymd: string): number {
  const [y, m, d] = ymd.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

function formatUtcDate(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

export function computePeriodRange(dataInicio?: string, dataFim?: string): PeriodRangeInfo {
  if (!dataInicio || !dataFim) {
    return {
      dataInicio: dataInicio || null,
      dataFim: dataFim || null,
      prevDataInicio: null,
      prevDataFim: null,
      diasPeriodo: null,
      comparacaoDisponivel: false,
    };
  }
  const startMs = parseUtcDate(dataInicio);
  const endMs = parseUtcDate(dataFim);
  if (Number.isNaN(startMs) || Number.isNaN(endMs) || startMs > endMs) {
    return {
      dataInicio,
      dataFim,
      prevDataInicio: null,
      prevDataFim: null,
      diasPeriodo: null,
      comparacaoDisponivel: false,
    };
  }
  const dayMs = 86_400_000;
  const diasPeriodo = Math.round((endMs - startMs) / dayMs) + 1;
  const prevEndMs = startMs - dayMs;
  const prevStartMs = prevEndMs - (diasPeriodo - 1) * dayMs;

  return {
    dataInicio,
    dataFim,
    prevDataInicio: formatUtcDate(prevStartMs),
    prevDataFim: formatUtcDate(prevEndMs),
    diasPeriodo,
    comparacaoDisponivel: true,
  };
}

function buildComparison(atual: number, anterior: number | null): KpiComparison {
  if (anterior === null) {
    return { atual, anterior: null, variacaoPercentual: null };
  }
  if (anterior === 0) {
    return {
      atual,
      anterior: 0,
      variacaoPercentual: atual > 0 ? 100 : 0,
    };
  }
  const pct = Number((((atual - anterior) / anterior) * 100).toFixed(1));
  return { atual, anterior, variacaoPercentual: pct };
}

function mergeSeriesWithPrevious(
  current: AnalyticsSeriesPoint[],
  previous: AnalyticsSeriesPoint[],
  granularity: AnalyticsGranularity,
  period: PeriodRangeInfo,
): AnalyticsSeriesPoint[] {
  if (!period.comparacaoDisponivel || !period.dataInicio || !period.dataFim || !period.prevDataInicio) {
    return current;
  }

  const dayMs = 86_400_000;
  const startMs = parseUtcDate(period.dataInicio);
  const prevStartMs = parseUtcDate(period.prevDataInicio);

  if (granularity === 'day') {
    const currByKey = new Map(current.map((p) => [p.chave, p]));
    const prevByOffset = new Map<number, number>();
    for (const p of previous) {
      const offset = Math.round((parseUtcDate(p.chave) - prevStartMs) / dayMs);
      prevByOffset.set(offset, p.faturamento);
    }

    if (period.diasPeriodo && period.diasPeriodo <= 62) {
      const filled: AnalyticsSeriesPoint[] = [];
      for (let i = 0; i < period.diasPeriodo; i++) {
        const key = formatUtcDate(startMs + i * dayMs);
        const existing = currByKey.get(key);
        const prevFat = prevByOffset.get(i) ?? 0;
        if (existing) {
          filled.push({ ...existing, faturamentoAnterior: prevFat });
        } else {
          filled.push({
            chave: key,
            label: formatBucketLabel(key, 'day'),
            faturamento: 0,
            faturamentoAnterior: prevFat,
            pedidosFaturados: 0,
            pedidosEmAberto: 0,
            pedidosCancelados: 0,
            unidadesVendidas: 0,
            ticketMedio: 0,
            valorLoja1: 0,
            valorLoja2: 0,
            pedidosLoja1: 0,
            pedidosLoja2: 0,
          });
        }
      }
      return filled;
    }

    return current.map((pt) => {
      const offset = Math.round((parseUtcDate(pt.chave) - startMs) / dayMs);
      return { ...pt, faturamentoAnterior: prevByOffset.get(offset) ?? 0 };
    });
  }

  if (granularity === 'week') {
    const prevByWeekIdx = new Map<number, number>();
    for (const p of previous) {
      const wk = Math.max(0, Math.floor((parseUtcDate(p.chave) - prevStartMs) / (7 * dayMs)));
      prevByWeekIdx.set(wk, (prevByWeekIdx.get(wk) || 0) + p.faturamento);
    }
    return current.map((pt) => {
      const wk = Math.max(0, Math.floor((parseUtcDate(pt.chave) - startMs) / (7 * dayMs)));
      return { ...pt, faturamentoAnterior: prevByWeekIdx.get(wk) ?? 0 };
    });
  }

  // Para month/year alinhar por posição relativa no array ordenado
  return current.map((pt, idx) => ({
    ...pt,
    faturamentoAnterior: previous[idx] ? previous[idx].faturamento : 0,
  }));
}

function buildMethodology(billingCodes: string[], period: PeriodRangeInfo): string[] {
  const codesText = billingCodes.length ? billingCodes.join(', ') : 'nenhuma situação selecionada';
  const lines = [
    `Loja 1 (ALTERNATIVA): faturamento efetivo considerando apenas compras válidas com situação de faturamento em [${codesText}].`,
    'Loja 2 (OPD): faturamento efetivo considerando vendas válidas da loja sem duplicidade com pedidos já contabilizados na Loja 1.',
    'Exclusões automáticas: pedidos cancelados e devoluções não entram no faturamento, no ticket médio nem nos rankings de clientes.',
    'Itens vendidos calculados pela soma real das quantidades de cada produto, sem duplicar pedidos.',
  ];
  if (period.comparacaoDisponivel && period.prevDataInicio && period.prevDataFim) {
    lines.push(
      `Comparação temporal equivalente: ${period.dataInicio} a ${period.dataFim} (${period.diasPeriodo} dia(s)) comparado a ${period.prevDataInicio} a ${period.prevDataFim}.`,
    );
  }
  return lines;
}

function resolveBillingCodes(filters: AnalyticsFilters, settings: AppSettings): string[] {
  if (filters.billingStatuses !== undefined) {
    return filters.billingStatuses;
  }
  return settings.billingStatusCodesLoja1?.length ? settings.billingStatusCodesLoja1 : ['CF', 'EN'];
}

export async function getOverviewAnalytics(filters: AnalyticsFilters): Promise<OverviewAnalyticsResponse> {
  const settings = getAppSettings();
  const billingCodes = resolveBillingCodes(filters, settings);
  const inactiveDays = filters.inactiveDays || 30;
  const period = computePeriodRange(filters.dataInicio, filters.dataFim);

  const cacheKey = JSON.stringify({
    kind: 'overview',
    filters,
    billingCodes,
    stores: settings.stores,
    overrides: settings.statusOverrides,
  });
  const cached = getCached<OverviewAnalyticsResponse>(cacheKey);
  if (cached) return cached;

  const pool = await tryGetSqlPool();
  const prevFilters: AnalyticsFilters | null =
    period.comparacaoDisponivel && period.prevDataInicio && period.prevDataFim
      ? { ...filters, dataInicio: period.prevDataInicio, dataFim: period.prevDataFim }
      : null;

  let dataSourceMode: 'sqlserver' | 'demo' = 'demo';
  let currSummary: PeriodSummaryAgg;
  let prevSummary: PeriodSummaryAgg | null = null;
  let currNewCustomers = 0;
  let prevNewCustomers: number | null = null;
  let inactiveCustomersCount = 0;
  let dailySeriesCurr: AnalyticsSeriesPoint[] = [];
  let dailySeriesPrev: AnalyticsSeriesPoint[] = [];
  let monthlySeries: AnalyticsSeriesPoint[] = [];
  let dims: Awaited<ReturnType<typeof queryDimensionsFromSql>>;

  if (!pool) {
    currSummary = queryDemoPeriodSummary(filters, settings, billingCodes);
    currNewCustomers = queryDemoNewCustomersCount(filters, settings, billingCodes);
    inactiveCustomersCount = queryDemoInactiveCustomersCount(
      filters.lojaId,
      inactiveDays,
      settings,
      billingCodes,
    );
    dailySeriesCurr = queryDemoSeries(filters, 'day', settings, billingCodes);
    monthlySeries = queryDemoSeries(filters, 'month', settings, billingCodes);
    dims = queryDemoDimensions(filters, settings, billingCodes);

    if (prevFilters) {
      prevSummary = queryDemoPeriodSummary(prevFilters, settings, billingCodes);
      prevNewCustomers = queryDemoNewCustomersCount(prevFilters, settings, billingCodes);
      dailySeriesPrev = queryDemoSeries(prevFilters, 'day', settings, billingCodes);
    }
  } else {
    dataSourceMode = 'sqlserver';
    const statusCatalog = await fetchStatusCatalogFromSql(pool, settings.statusOverrides);

    const currPromises = Promise.all([
      queryPeriodSummaryFromSql(pool, sql, filters, settings, billingCodes, statusCatalog),
      queryNewCustomersCountFromSql(pool, sql, filters, settings, billingCodes, statusCatalog),
      queryInactiveCustomersCountFromSql(pool, sql, filters.lojaId, inactiveDays, billingCodes),
      querySeriesFromSql(pool, sql, filters, 'day', billingCodes, statusCatalog),
      querySeriesFromSql(pool, sql, filters, 'month', billingCodes, statusCatalog),
      queryDimensionsFromSql(pool, sql, filters, settings, billingCodes, statusCatalog),
    ]);

    const prevPromises = prevFilters
      ? Promise.all([
          queryPeriodSummaryFromSql(pool, sql, prevFilters, settings, billingCodes, statusCatalog),
          queryNewCustomersCountFromSql(pool, sql, prevFilters, settings, billingCodes, statusCatalog),
          querySeriesFromSql(pool, sql, prevFilters, 'day', billingCodes, statusCatalog),
        ])
      : Promise.resolve(null);

    const [currRes, prevRes] = await Promise.all([currPromises, prevPromises]);
    [currSummary, currNewCustomers, inactiveCustomersCount, dailySeriesCurr, monthlySeries, dims] = currRes;
    if (prevRes) {
      [prevSummary, prevNewCustomers, dailySeriesPrev] = prevRes;
    }
  }

  const ticketAtual =
    currSummary.pedidosFaturados > 0
      ? Number((currSummary.faturamento / currSummary.pedidosFaturados).toFixed(2))
      : 0;
  const ticketAnterior =
    prevSummary !== null
      ? prevSummary.pedidosFaturados > 0
        ? Number((prevSummary.faturamento / prevSummary.pedidosFaturados).toFixed(2))
        : 0
      : null;

  const valorMedioGeralAtual =
    currSummary.pedidosValidosGeral > 0
      ? Number((currSummary.valorValidoGeral / currSummary.pedidosValidosGeral).toFixed(2))
      : 0;
  const valorMedioGeralAnterior =
    prevSummary !== null
      ? prevSummary.pedidosValidosGeral > 0
        ? Number((prevSummary.valorValidoGeral / prevSummary.pedidosValidosGeral).toFixed(2))
        : 0
      : null;

  const response: OverviewAnalyticsResponse = {
    dataSourceMode,
    period,
    activeBillingStatusesLoja1: billingCodes,
    inactiveDaysThreshold: inactiveDays,
    kpis: {
      faturamentoPeriodo: buildComparison(currSummary.faturamento, prevSummary ? prevSummary.faturamento : null),
      totalPedidosFaturados: buildComparison(
        currSummary.pedidosFaturados,
        prevSummary ? prevSummary.pedidosFaturados : null,
      ),
      quantidadeItensVendidos: buildComparison(
        currSummary.unidadesVendidas,
        prevSummary ? prevSummary.unidadesVendidas : null,
      ),
      ticketMedio: buildComparison(ticketAtual, ticketAnterior),
      clientesAtivos: buildComparison(
        currSummary.clientesAtivos,
        prevSummary ? prevSummary.clientesAtivos : null,
      ),
      novosClientes: buildComparison(currNewCustomers, prevNewCustomers),
      clientesSemComprasRecentes: inactiveCustomersCount,
      valorMedioPorPedidoGeral: buildComparison(valorMedioGeralAtual, valorMedioGeralAnterior),
      pedidosEmAbertoQtd: currSummary.pedidosEmAbertoQtd,
      pedidosEmAbertoValor: currSummary.pedidosEmAbertoValor,
      pedidosCanceladosQtd: currSummary.pedidosCanceladosQtd,
    },
    evolucaoDiaria: mergeSeriesWithPrevious(dailySeriesCurr, dailySeriesPrev, 'day', period),
    evolucaoMensal: monthlySeries,
    comparativoLojas: dims.comparativoLojas.map((l) => ({
      lojaId: l.lojaId,
      lojaNome: l.lojaNome,
      pedidosFaturados: l.pedidosFaturados,
      faturamento: l.faturamento,
      unidadesVendidas: l.unidadesVendidas,
    })),
    topVendedores: dims.topVendedores,
    participacaoCanal: dims.participacaoCanal.map((c) => ({
      canal: c.canal,
      pedidos: c.quantidade,
      faturamento: c.valorTotal,
    })),
    metodologia: buildMethodology(billingCodes, period),
  };

  setCached(cacheKey, response);
  return response;
}

export async function getSalesDashboardAnalytics(filters: AnalyticsFilters): Promise<SalesDashboardResponse> {
  const settings = getAppSettings();
  const billingCodes = resolveBillingCodes(filters, settings);
  const granularity: AnalyticsGranularity = filters.granularity || 'day';
  const period = computePeriodRange(filters.dataInicio, filters.dataFim);

  const cacheKey = JSON.stringify({
    kind: 'sales',
    filters,
    granularity,
    billingCodes,
    stores: settings.stores,
    overrides: settings.statusOverrides,
  });
  const cached = getCached<SalesDashboardResponse>(cacheKey);
  if (cached) return cached;

  const pool = await tryGetSqlPool();
  const prevFilters: AnalyticsFilters | null =
    period.comparacaoDisponivel && period.prevDataInicio && period.prevDataFim
      ? { ...filters, dataInicio: period.prevDataInicio, dataFim: period.prevDataFim }
      : null;

  let dataSourceMode: 'sqlserver' | 'demo' = 'demo';
  let currSummary: PeriodSummaryAgg;
  let prevSummary: PeriodSummaryAgg | null = null;
  let serieCurr: AnalyticsSeriesPoint[] = [];
  let seriePrev: AnalyticsSeriesPoint[] = [];
  let monthlySeries: AnalyticsSeriesPoint[] = [];
  let dims: Awaited<ReturnType<typeof queryDimensionsFromSql>>;

  if (!pool) {
    currSummary = queryDemoPeriodSummary(filters, settings, billingCodes);
    serieCurr = queryDemoSeries(filters, granularity, settings, billingCodes);
    monthlySeries =
      granularity === 'month' ? serieCurr : queryDemoSeries(filters, 'month', settings, billingCodes);
    dims = queryDemoDimensions(filters, settings, billingCodes);
    if (prevFilters) {
      prevSummary = queryDemoPeriodSummary(prevFilters, settings, billingCodes);
      seriePrev = queryDemoSeries(prevFilters, granularity, settings, billingCodes);
    }
  } else {
    dataSourceMode = 'sqlserver';
    const statusCatalog = await fetchStatusCatalogFromSql(pool, settings.statusOverrides);

    const currPromises = Promise.all([
      queryPeriodSummaryFromSql(pool, sql, filters, settings, billingCodes, statusCatalog),
      querySeriesFromSql(pool, sql, filters, granularity, billingCodes, statusCatalog),
      granularity === 'month'
        ? Promise.resolve(null)
        : querySeriesFromSql(pool, sql, filters, 'month', billingCodes, statusCatalog),
      queryDimensionsFromSql(pool, sql, filters, settings, billingCodes, statusCatalog),
    ]);

    const prevPromises = prevFilters
      ? Promise.all([
          queryPeriodSummaryFromSql(pool, sql, prevFilters, settings, billingCodes, statusCatalog),
          querySeriesFromSql(pool, sql, prevFilters, granularity, billingCodes, statusCatalog),
        ])
      : Promise.resolve(null);

    const [currRes, prevRes] = await Promise.all([currPromises, prevPromises]);
    const [sumRes, sRes, mRes, dRes] = currRes;
    currSummary = sumRes;
    serieCurr = sRes;
    monthlySeries = mRes || sRes;
    dims = dRes;

    if (prevRes) {
      [prevSummary, seriePrev] = prevRes;
    }
  }

  const fatComparison = buildComparison(currSummary.faturamento, prevSummary ? prevSummary.faturamento : null);
  const ticketMedio =
    currSummary.pedidosFaturados > 0
      ? Number((currSummary.faturamento / currSummary.pedidosFaturados).toFixed(2))
      : 0;

  const response: SalesDashboardResponse = {
    dataSourceMode,
    granularity,
    period,
    activeBillingStatusesLoja1: billingCodes,
    resumo: {
      faturamentoAtual: fatComparison.atual,
      faturamentoAnterior: fatComparison.anterior,
      variacaoFaturamentoPct: fatComparison.variacaoPercentual,
      pedidosFaturados: currSummary.pedidosFaturados,
      pedidosEmAberto: currSummary.pedidosEmAbertoQtd,
      pedidosCancelados: currSummary.pedidosCanceladosQtd,
      unidadesVendidas: currSummary.unidadesVendidas,
      ticketMedio,
    },
    serieTemporal: mergeSeriesWithPrevious(serieCurr, seriePrev, granularity, period),
    evolucaoMensalLojas: monthlySeries,
    comparativoLojas: dims.comparativoLojas.map((l) => ({
      lojaId: l.lojaId,
      lojaNome: l.lojaNome,
      pedidosFaturados: l.pedidosFaturados,
      faturamento: l.faturamento,
      ticketMedio: l.ticketMedio,
    })),
    distribuicaoSituacao: dims.distribuicaoSituacao,
    vendasPorVendedor: dims.topVendedores,
    participacaoMarketplace: dims.participacaoCanal,
    metodologia: buildMethodology(billingCodes, period),
  };

  setCached(cacheKey, response);
  return response;
}

export async function getTopCustomersAnalytics(filters: AnalyticsFilters): Promise<TopCustomersResponse> {
  const settings = getAppSettings();
  const billingCodes = resolveBillingCodes(filters, settings);
  const period = computePeriodRange(filters.dataInicio, filters.dataFim);

  const cacheKey = JSON.stringify({
    kind: 'top-customers',
    filters,
    billingCodes,
    stores: settings.stores,
    overrides: settings.statusOverrides,
  });
  const cached = getCached<TopCustomersResponse>(cacheKey);
  if (cached) return cached;

  const pool = await tryGetSqlPool();
  let dataSourceMode: 'sqlserver' | 'demo' = 'demo';
  let items: TopCustomerItem[] = [];

  if (!pool) {
    items = queryDemoTopCustomers(filters, settings, billingCodes);
  } else {
    dataSourceMode = 'sqlserver';
    const statusCatalog = await fetchStatusCatalogFromSql(pool, settings.statusOverrides);
    items = await queryTopCustomersFromSql(pool, sql, filters, settings, billingCodes, statusCatalog);
  }

  const response: TopCustomersResponse = {
    dataSourceMode,
    period,
    activeBillingStatusesLoja1: billingCodes,
    items,
  };

  setCached(cacheKey, response);
  return response;
}

export async function getCustomersLastPurchasesAnalytics(
  query: CustomerLastPurchasesQuery,
): Promise<CustomerLastPurchasesResponse> {
  const settings = getAppSettings();
  const billingCodes =
    query.billingStatuses !== undefined
      ? query.billingStatuses
      : settings.billingStatusCodesLoja1?.length
        ? settings.billingStatusCodesLoja1
        : ['CF', 'EN'];

  const page = Math.max(1, query.page || 1);
  const pageSize = Math.min(100, Math.max(5, query.pageSize || 15));

  const cacheKey = JSON.stringify({
    kind: 'customers-last-purchases',
    query: { ...query, page, pageSize },
    billingCodes,
    stores: settings.stores,
  });
  const cached = getCached<CustomerLastPurchasesResponse>(cacheKey);
  if (cached) return cached;

  const pool = await tryGetSqlPool();
  let dataSourceMode: 'sqlserver' | 'demo' = 'demo';
  let items: CustomerLastPurchasesResponse['items'] = [];
  let total = 0;

  if (!pool) {
    const demo = queryDemoCustomersLastPurchases({ ...query, page, pageSize }, settings, billingCodes);
    items = demo.items;
    total = demo.total;
  } else {
    dataSourceMode = 'sqlserver';
    const res = await queryCustomersLastPurchasesFromSql(
      pool,
      sql,
      { ...query, page, pageSize },
      settings,
      billingCodes,
    );
    items = res.items;
    total = res.total;
  }

  const response: CustomerLastPurchasesResponse = {
    dataSourceMode,
    activeBillingStatusesLoja1: billingCodes,
    items,
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
  };

  setCached(cacheKey, response);
  return response;
}

export async function getCustomerHistoryAnalytics(
  clienteId: number,
  billingStatusesOverride?: string[],
): Promise<CustomerHistoryResponse | null> {
  const settings = getAppSettings();
  const billingCodes =
    billingStatusesOverride !== undefined
      ? billingStatusesOverride
      : settings.billingStatusCodesLoja1?.length
        ? settings.billingStatusCodesLoja1
        : ['CF', 'EN'];

  const cacheKey = JSON.stringify({
    kind: 'customer-history',
    clienteId,
    billingCodes,
    stores: settings.stores,
    overrides: settings.statusOverrides,
  });
  const cached = getCached<CustomerHistoryResponse>(cacheKey);
  if (cached) return cached;

  const pool = await tryGetSqlPool();
  let result: CustomerHistoryResponse | null = null;

  if (!pool) {
    result = queryDemoCustomerHistory(clienteId, settings, billingCodes);
  } else {
    const statusCatalog = await fetchStatusCatalogFromSql(pool, settings.statusOverrides);
    result = await queryCustomerHistoryFromSql(
      pool,
      sql,
      clienteId,
      settings,
      billingCodes,
      statusCatalog,
    );
  }

  if (result) {
    setCached(cacheKey, result);
  }
  return result;
}

