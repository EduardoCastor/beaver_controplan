import type { Request } from 'express';
import type {
  ExpirationStatusCategory,
  ProductPurchaseListQuery,
  ProductPurchaseSortBy,
  ProductSaleSortBy,
  ProductSalesListQuery,
  ProductStockListQuery,
  ProductStockSortBy,
  ProductValidityListQuery,
  ProductValiditySortBy,
  StockStatusCategory,
} from '../../src/types/products.ts';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const VALID_PURCHASE_SORTS = new Set<ProductPurchaseSortBy>([
  'data',
  'valor',
  'quantidade',
  'nome',
]);

const VALID_SALE_SORTS = new Set<ProductSaleSortBy>([
  'ultimaVenda',
  'diasSemVender',
  'quantidade',
  'faturamento',
  'nome',
]);

const VALID_STOCK_SORTS = new Set<ProductStockSortBy>([
  'quantidade',
  'valorTotal',
  'nome',
  'codigo',
]);

const VALID_STOCK_STATUS = new Set<StockStatusCategory>([
  'normal',
  'baixo',
  'sem_estoque',
  'sem_minimo',
]);

const VALID_VALIDITY_SORTS = new Set<ProductValiditySortBy>([
  'validade',
  'quantidade',
  'valor',
  'nome',
]);

const VALID_VALIDITY_STATUS = new Set<ExpirationStatusCategory>([
  'vencido',
  'ate_7',
  'de_8_a_15',
  'de_16_a_30',
  'de_31_a_60',
  'acima_60',
]);

function str(val: unknown, maxLen = 120): string | undefined {
  if (typeof val !== 'string') return undefined;
  const trimmed = val.trim();
  return trimmed ? trimmed.slice(0, maxLen) : undefined;
}

function parseDateParam(val: unknown): string | undefined {
  const s = str(val, 10);
  return s && DATE_RE.test(s) ? s : undefined;
}

function parsePage(val: unknown): number {
  const num = Number(val);
  return Number.isInteger(num) && num > 0 ? num : 1;
}

function parsePageSize(val: unknown, defaultSize = 20): number {
  const num = Number(val);
  return Number.isInteger(num) && num >= 5 && num <= 100 ? num : defaultSize;
}

function parseBillingStatusesParam(raw: unknown): string[] | undefined {
  if (typeof raw !== 'string') return undefined;
  const rawList = raw
    .split(',')
    .map((s) => s.trim().toUpperCase())
    .filter((s) => /^[A-Z0-9_-]{1,10}$/.test(s));
  return Array.from(new Set(rawList));
}

function parseDepositoParam(raw: unknown): number | 'todos' | 'comerciais' {
  const s = str(raw, 20);
  if (!s || s === 'comerciais') return 'comerciais';
  if (s === 'todos') return 'todos';
  const num = Number(s);
  return Number.isInteger(num) && num > 0 ? num : 'comerciais';
}

export function parseProductPurchaseQuery(req: Request): ProductPurchaseListQuery {
  const q = req.query;
  const fornNum = Number(q.fornecedorId);
  const fornecedorId = Number.isInteger(fornNum) && fornNum > 0 ? fornNum : 'todos';

  const sortRaw = str(q.sortBy, 20);
  const sortBy: ProductPurchaseSortBy =
    sortRaw && VALID_PURCHASE_SORTS.has(sortRaw as ProductPurchaseSortBy)
      ? (sortRaw as ProductPurchaseSortBy)
      : 'data';

  const sortDir: 'asc' | 'desc' = q.sortDir === 'asc' ? 'asc' : 'desc';
  const scope: 'historico' | 'periodo' = q.scope === 'periodo' ? 'periodo' : 'historico';

  return {
    dataInicio: parseDateParam(q.dataInicio),
    dataFim: parseDateParam(q.dataFim),
    search: str(q.search, 100),
    fornecedorId,
    scope,
    includeWithoutPurchase: q.includeWithoutPurchase === 'true' || q.includeWithoutPurchase === '1',
    sortBy,
    sortDir,
    page: parsePage(q.page),
    pageSize: parsePageSize(q.pageSize, 20),
  };
}

export function parseProductSalesQuery(req: Request): ProductSalesListQuery {
  const q = req.query;
  const lojaRaw = str(q.lojaId, 10);
  let lojaId: number | 'todas' = 'todas';
  if (lojaRaw === '1' || lojaRaw === '2') {
    lojaId = Number(lojaRaw);
  }

  const minInactNum = Number(q.minInactiveDays);
  const minInactiveDays =
    Number.isInteger(minInactNum) && minInactNum > 0 && minInactNum <= 3650 ? minInactNum : 0;

  const sortRaw = str(q.sortBy, 24);
  const sortBy: ProductSaleSortBy =
    sortRaw && VALID_SALE_SORTS.has(sortRaw as ProductSaleSortBy)
      ? (sortRaw as ProductSaleSortBy)
      : 'ultimaVenda';

  const sortDir: 'asc' | 'desc' = q.sortDir === 'asc' ? 'asc' : 'desc';

  return {
    dataInicio: parseDateParam(q.dataInicio),
    dataFim: parseDateParam(q.dataFim),
    lojaId,
    search: str(q.search, 100),
    clienteBusca: str(q.clienteBusca, 100),
    minInactiveDays,
    includeWithoutSales: q.includeWithoutSales === 'true' || q.includeWithoutSales === '1',
    billingStatuses: parseBillingStatusesParam(q.billingStatuses),
    sortBy,
    sortDir,
    page: parsePage(q.page),
    pageSize: parsePageSize(q.pageSize, 20),
  };
}

export function parseProductStockQuery(req: Request): ProductStockListQuery {
  const q = req.query;
  const sitRaw = str(q.situacao, 24);
  const situacao: StockStatusCategory | 'todas' =
    sitRaw && VALID_STOCK_STATUS.has(sitRaw as StockStatusCategory)
      ? (sitRaw as StockStatusCategory)
      : 'todas';

  const sortRaw = str(q.sortBy, 20);
  const sortBy: ProductStockSortBy =
    sortRaw && VALID_STOCK_SORTS.has(sortRaw as ProductStockSortBy)
      ? (sortRaw as ProductStockSortBy)
      : 'quantidade';

  const sortDir: 'asc' | 'desc' = q.sortDir === 'asc' ? 'asc' : 'desc';

  return {
    search: str(q.search, 100),
    categoria: str(q.categoria, 80),
    situacao,
    depositoId: parseDepositoParam(q.depositoId),
    onlyActive: q.onlyActive !== 'false' && q.onlyActive !== '0',
    sortBy,
    sortDir,
    page: parsePage(q.page),
    pageSize: parsePageSize(q.pageSize, 20),
  };
}

export function parseProductValidityQuery(req: Request): ProductValidityListQuery {
  const q = req.query;
  const fornNum = Number(q.fornecedorId);
  const fornecedorId = Number.isInteger(fornNum) && fornNum > 0 ? fornNum : 'todos';

  const sitRaw = str(q.situacao, 24);
  const situacao: ExpirationStatusCategory | 'todas' =
    sitRaw && VALID_VALIDITY_STATUS.has(sitRaw as ExpirationStatusCategory)
      ? (sitRaw as ExpirationStatusCategory)
      : 'todas';

  const sortRaw = str(q.sortBy, 20);
  const sortBy: ProductValiditySortBy =
    sortRaw && VALID_VALIDITY_SORTS.has(sortRaw as ProductValiditySortBy)
      ? (sortRaw as ProductValiditySortBy)
      : 'validade';

  const sortDir: 'asc' | 'desc' = q.sortDir === 'desc' ? 'desc' : 'asc';

  return {
    search: str(q.search, 100),
    fornecedorId,
    lote: str(q.lote, 60),
    situacao,
    depositoId: parseDepositoParam(q.depositoId),
    dataInicio: parseDateParam(q.dataInicio),
    dataFim: parseDateParam(q.dataFim),
    includeZeroBalance: q.includeZeroBalance === 'true' || q.includeZeroBalance === '1',
    sortBy,
    sortDir,
    page: parsePage(q.page),
    pageSize: parsePageSize(q.pageSize, 20),
  };
}
