import { isSqlServerConfigured } from '../config/env.ts';
import { getAppSettings } from '../config/store.ts';
import type { AppSettings } from '../../src/types/erp.ts';
import type {
  ProductPurchaseHistoryResponse,
  ProductPurchaseListQuery,
  ProductPurchasesResponse,
  ProductSaleHistoryResponse,
  ProductSalesListQuery,
  ProductSalesResponse,
  ProductStockDetailResponse,
  ProductStockListQuery,
  ProductStockResponse,
  ProductValidityDetailResponse,
  ProductValidityListQuery,
  ProductValidityResponse,
} from '../../src/types/products.ts';
import {
  queryDemoProductPurchaseHistory,
  queryDemoProductPurchases,
  queryDemoProductSaleHistory,
  queryDemoProductSales,
  queryDemoProductStock,
  queryDemoProductStockDetail,
  queryDemoProductValidity,
  queryDemoProductValidityDetail,
} from '../db/productsDemo.ts';
import {
  queryProductPurchaseHistoryFromSql,
  queryProductPurchasesFromSql,
  queryProductSaleHistoryFromSql,
  queryProductSalesFromSql,
  queryProductStockDetailFromSql,
  queryProductStockFromSql,
  queryProductValidityDetailFromSql,
  queryProductValidityFromSql,
} from '../db/queries/productsSql.ts';
import { getSqlPool, sql } from '../db/sqlServerClient.ts';
import { computePeriodRange } from './analyticsService.ts';

const CACHE_TTL_MS = 30_000;
const productCache = new Map<string, { expiresAt: number; payload: unknown }>();

export function clearProductCache(): void {
  productCache.clear();
}

function getCached<T>(key: string): T | null {
  const hit = productCache.get(key);
  if (!hit) return null;
  if (Date.now() > hit.expiresAt) {
    productCache.delete(key);
    return null;
  }
  return hit.payload as T;
}

function setCached(key: string, payload: unknown): void {
  if (productCache.size > 120) {
    const oldest = productCache.keys().next().value;
    if (oldest) productCache.delete(oldest);
  }
  productCache.set(key, { expiresAt: Date.now() + CACHE_TTL_MS, payload });
}

async function resolveSqlPool(): Promise<sql.ConnectionPool | null> {
  if (!isSqlServerConfigured()) {
    return null;
  }
  // Quando configurado em produção, propaga erro real se a consulta/conexão falhar
  return getSqlPool();
}

function resolveBillingCodes(billingStatuses: string[] | undefined, settings: AppSettings): string[] {
  if (billingStatuses !== undefined) {
    return billingStatuses;
  }
  return settings.billingStatusCodesLoja1?.length ? settings.billingStatusCodesLoja1 : ['CF', 'EN'];
}

export async function getProductPurchasesService(
  query: ProductPurchaseListQuery,
): Promise<ProductPurchasesResponse> {
  const settings = getAppSettings();
  const period = computePeriodRange(query.dataInicio, query.dataFim);
  const cacheKey = JSON.stringify({ kind: 'prod-purchases', query, stores: settings.stores });
  const cached = getCached<ProductPurchasesResponse>(cacheKey);
  if (cached) return cached;

  const pool = await resolveSqlPool();
  if (!pool) {
    const demo = queryDemoProductPurchases(query, period, settings);
    setCached(cacheKey, demo);
    return demo;
  }

  const sqlResult = await queryProductPurchasesFromSql(pool, sql, query, settings);
  const pageSize = Math.min(100, Math.max(5, query.pageSize || 20));
  const page = Math.max(1, query.page || 1);

  const response: ProductPurchasesResponse = {
    dataSourceMode: 'sqlserver',
    period,
    kpis: sqlResult.kpis,
    topFornecedoresPeriodo: sqlResult.topFornecedoresPeriodo,
    fornecedores: sqlResult.fornecedores,
    items: sqlResult.items,
    total: sqlResult.total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(sqlResult.total / pageSize)),
    definicoes: [
      'Considera exclusivamente notas de entrada de compra efetivas, desconsiderando notas canceladas e transferências entre lojas.',
      'Os indicadores superiores refletem o período selecionado; a listagem exibe por padrão a última compra registrada no histórico completo de cada produto.',
      'Valor médio das compras = valor total das compras no período dividido pelo número de documentos de entrada distintos.',
    ],
  };

  setCached(cacheKey, response);
  return response;
}

export async function getProductPurchaseHistoryService(
  produtoId: number,
): Promise<ProductPurchaseHistoryResponse | null> {
  const settings = getAppSettings();
  const cacheKey = JSON.stringify({ kind: 'prod-purchase-hist', produtoId, stores: settings.stores });
  const cached = getCached<ProductPurchaseHistoryResponse>(cacheKey);
  if (cached) return cached;

  const pool = await resolveSqlPool();
  if (!pool) {
    const demo = queryDemoProductPurchaseHistory(produtoId, settings);
    if (demo) setCached(cacheKey, demo);
    return demo;
  }

  const res = await queryProductPurchaseHistoryFromSql(pool, sql, produtoId, settings);
  if (res) setCached(cacheKey, res);
  return res;
}

export async function getProductSalesService(
  query: ProductSalesListQuery,
): Promise<ProductSalesResponse> {
  const settings = getAppSettings();
  const billingCodes = resolveBillingCodes(query.billingStatuses, settings);
  const period = computePeriodRange(query.dataInicio, query.dataFim);

  const cacheKey = JSON.stringify({
    kind: 'prod-sales',
    query,
    billingCodes,
    stores: settings.stores,
  });
  const cached = getCached<ProductSalesResponse>(cacheKey);
  if (cached) return cached;

  const pool = await resolveSqlPool();
  if (!pool) {
    const demo = queryDemoProductSales(query, period, settings, billingCodes);
    setCached(cacheKey, demo);
    return demo;
  }

  const sqlResult = await queryProductSalesFromSql(pool, sql, query, settings, billingCodes);
  const pageSize = Math.min(100, Math.max(5, query.pageSize || 20));
  const page = Math.max(1, query.page || 1);

  const response: ProductSalesResponse = {
    dataSourceMode: 'sqlserver',
    period,
    activeBillingStatusesLoja1: billingCodes,
    kpis: sqlResult.kpis,
    topProdutosPeriodo: sqlResult.topProdutosPeriodo,
    items: sqlResult.items,
    total: sqlResult.total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(sqlResult.total / pageSize)),
    definicoes: [
      `Consolida vendas efetivas da Loja ALTERNATIVA (situações: ${billingCodes.join(', ') || 'nenhuma'}) e da Loja OPD sem duplicação de pedidos.`,
      'Os indicadores superiores e o gráfico de destaques refletem o período selecionado; a última venda e os dias sem vender analisam todo o histórico comercial.',
      'Ticket médio por produto vendido = faturamento total do período dividido pela quantidade de produtos distintos com venda no período.',
    ],
  };

  setCached(cacheKey, response);
  return response;
}

export async function getProductSaleHistoryService(
  produtoId: number,
  billingStatuses?: string[],
): Promise<ProductSaleHistoryResponse | null> {
  const settings = getAppSettings();
  const billingCodes = resolveBillingCodes(billingStatuses, settings);

  const cacheKey = JSON.stringify({
    kind: 'prod-sale-hist',
    produtoId,
    billingCodes,
    stores: settings.stores,
  });
  const cached = getCached<ProductSaleHistoryResponse>(cacheKey);
  if (cached) return cached;

  const pool = await resolveSqlPool();
  if (!pool) {
    const demo = queryDemoProductSaleHistory(produtoId, settings, billingCodes);
    if (demo) setCached(cacheKey, demo);
    return demo;
  }

  const res = await queryProductSaleHistoryFromSql(pool, sql, produtoId, settings, billingCodes);
  if (res) setCached(cacheKey, res);
  return res;
}

export async function getProductStockService(
  query: ProductStockListQuery,
): Promise<ProductStockResponse> {
  const settings = getAppSettings();
  const cacheKey = JSON.stringify({ kind: 'prod-stock', query, stores: settings.stores });
  const cached = getCached<ProductStockResponse>(cacheKey);
  if (cached) return cached;

  const pool = await resolveSqlPool();
  if (!pool) {
    const demo = queryDemoProductStock(query, settings);
    setCached(cacheKey, demo);
    return demo;
  }

  const sqlResult = await queryProductStockFromSql(pool, sql, query, settings);
  const pageSize = Math.min(100, Math.max(5, query.pageSize || 20));
  const page = Math.max(1, query.page || 1);

  const response: ProductStockResponse = {
    dataSourceMode: 'sqlserver',
    posicaoAtualEm: new Date().toISOString(),
    kpis: sqlResult.kpis,
    categorias: sqlResult.categorias,
    depositos: sqlResult.depositos,
    items: sqlResult.items,
    total: sqlResult.total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(sqlResult.total / pageSize)),
    definicoes: [
      'Exibe a posição atual do estoque consolidada nos depósitos comerciais selecionados (independente de período).',
      'Classificação automática: Sem estoque (saldo igual ou menor que zero), Estoque baixo (saldo positivo igual ou abaixo do mínimo), Estoque normal (acima do mínimo) e Sem estoque mínimo definido (saldo positivo sem parâmetro mínimo).',
      'Valor total estimado = saldo positivo multiplicado pelo custo médio cadastrado (ou custo da última compra quando o custo médio não estiver preenchido).',
    ],
  };

  setCached(cacheKey, response);
  return response;
}

export async function getProductStockDetailService(
  produtoId: number,
): Promise<ProductStockDetailResponse | null> {
  const settings = getAppSettings();
  const cacheKey = JSON.stringify({ kind: 'prod-stock-detail', produtoId, stores: settings.stores });
  const cached = getCached<ProductStockDetailResponse>(cacheKey);
  if (cached) return cached;

  const pool = await resolveSqlPool();
  if (!pool) {
    const demo = queryDemoProductStockDetail(produtoId);
    if (demo) setCached(cacheKey, demo);
    return demo;
  }

  const res = await queryProductStockDetailFromSql(pool, sql, produtoId, settings);
  if (res) setCached(cacheKey, res);
  return res;
}

export async function getProductValidityService(
  query: ProductValidityListQuery,
): Promise<ProductValidityResponse> {
  const settings = getAppSettings();
  const cacheKey = JSON.stringify({ kind: 'prod-validity', query, stores: settings.stores });
  const cached = getCached<ProductValidityResponse>(cacheKey);
  if (cached) return cached;

  const pool = await resolveSqlPool();
  if (!pool) {
    const demo = queryDemoProductValidity(query);
    setCached(cacheKey, demo);
    return demo;
  }

  const sqlResult = await queryProductValidityFromSql(pool, sql, query, settings);
  const pageSize = Math.min(100, Math.max(5, query.pageSize || 20));
  const page = Math.max(1, query.page || 1);

  const response: ProductValidityResponse = {
    dataSourceMode: 'sqlserver',
    disponivelNoBanco: sqlResult.disponivelNoBanco,
    mensagemIndisponibilidade: sqlResult.mensagemIndisponibilidade,
    kpis: sqlResult.kpis,
    fornecedores: sqlResult.fornecedores,
    depositos: sqlResult.depositos,
    items: sqlResult.items,
    total: sqlResult.total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(sqlResult.total / pageSize)),
    definicoes: [
      'Monitoramento vinculado diretamente a cada lote registrado em estoque e sua respectiva data de validade.',
      'As contagens de 7, 15, 30 e 60 dias representam janelas acumulativas de atenção a partir da data atual.',
      'Valor financeiro em risco = soma do custo estimado dos lotes vencidos e dos lotes com vencimento nos próximos 30 dias.',
    ],
  };

  setCached(cacheKey, response);
  return response;
}

export async function getProductValidityDetailService(
  produtoId: number,
): Promise<ProductValidityDetailResponse | null> {
  const settings = getAppSettings();
  const cacheKey = JSON.stringify({ kind: 'prod-validity-detail', produtoId, stores: settings.stores });
  const cached = getCached<ProductValidityDetailResponse>(cacheKey);
  if (cached) return cached;

  const pool = await resolveSqlPool();
  if (!pool) {
    const demo = queryDemoProductValidityDetail(produtoId);
    if (demo) setCached(cacheKey, demo);
    return demo;
  }

  const res = await queryProductValidityDetailFromSql(pool, sql, produtoId, settings);
  if (res) setCached(cacheKey, res);
  return res;
}
