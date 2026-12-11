import type { Request } from 'express';
import type {
  AnalyticsFilters,
  AnalyticsGranularity,
  OrderFilters,
  OrigemPedido,
  SituacaoCategoria,
} from '../../src/types/erp.ts';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const VALID_ORIGENS = new Set<OrigemPedido>(['PRE_VENDA', 'NOTA_VENDA']);
const VALID_GRANULARITIES = new Set<AnalyticsGranularity>(['day', 'week', 'month', 'year']);
const VALID_SITUACOES = new Set<SituacaoCategoria>([
  'aguardando_confirmacao',
  'aguardando_pagamento',
  'confirmado',
  'faturado',
  'cancelado',
  'devolvido',
  'outros',
]);

function str(val: unknown, maxLen = 120): string | undefined {
  if (typeof val !== 'string') return undefined;
  const trimmed = val.trim();
  return trimmed ? trimmed.slice(0, maxLen) : undefined;
}

export function parseOrderFilters(req: Request): OrderFilters {
  const q = req.query;

  const dataInicioRaw = str(q.dataInicio, 10);
  const dataFimRaw = str(q.dataFim, 10);

  const lojaRaw = str(q.lojaId, 10);
  let lojaId: number | 'todas' = 'todas';
  if (lojaRaw === '1' || lojaRaw === '2') {
    lojaId = Number(lojaRaw);
  }

  const origemRaw = str(q.origem, 20);
  const origem = origemRaw && VALID_ORIGENS.has(origemRaw as OrigemPedido) ? (origemRaw as OrigemPedido) : 'todas';

  const sitRaw = str(q.situacao, 30);
  const situacao =
    sitRaw && VALID_SITUACOES.has(sitRaw as SituacaoCategoria) ? (sitRaw as SituacaoCategoria) : 'todas';

  const statusNum = Number(q.statusId);
  const statusId = Number.isInteger(statusNum) && statusNum > 0 ? statusNum : 'todos';

  const vendNum = Number(q.vendedorId);
  const vendedorId = Number.isInteger(vendNum) && vendNum > 0 ? vendNum : 'todos';

  const triState = (val: unknown): 'todos' | 'sim' | 'nao' => {
    if (val === 'sim' || val === 'nao') return val;
    return 'todos';
  };

  const sortByRaw = str(q.sortBy, 20);
  const sortBy: 'data' | 'valorTotal' | 'numeroPedido' =
    sortByRaw === 'valorTotal' || sortByRaw === 'numeroPedido' ? sortByRaw : 'data';

  const sortDir: 'asc' | 'desc' = q.sortDir === 'asc' ? 'asc' : 'desc';

  const pageNum = Number(q.page);
  const page = Number.isInteger(pageNum) && pageNum > 0 ? pageNum : 1;

  const pageSizeNum = Number(q.pageSize);
  const pageSize =
    Number.isInteger(pageSizeNum) && pageSizeNum >= 5 && pageSizeNum <= 100 ? pageSizeNum : undefined;

  return {
    dataInicio: dataInicioRaw && DATE_RE.test(dataInicioRaw) ? dataInicioRaw : undefined,
    dataFim: dataFimRaw && DATE_RE.test(dataFimRaw) ? dataFimRaw : undefined,
    lojaId,
    clienteBusca: str(q.clienteBusca, 100),
    clienteCodigo: str(q.clienteCodigo, 30),
    pedidoNumero: str(q.pedidoNumero, 40),
    pedidoId: str(q.pedidoId, 40),
    origem,
    situacao,
    statusId,
    vendedorId,
    produtoBusca: str(q.produtoBusca, 100),
    eanBusca: str(q.eanBusca, 40),
    marketplace: triState(q.marketplace),
    transportadoraBusca: str(q.transportadoraBusca, 100),
    comNotaFiscal: triState(q.comNotaFiscal),
    comVendaEfetivada: triState(q.comVendaEfetivada),
    sortBy,
    sortDir,
    page,
    pageSize,
  };
}

export function parseAnalyticsFilters(req: Request): AnalyticsFilters {
  const q = req.query;
  const base = parseOrderFilters(req);

  const granRaw = str(q.granularity, 10);
  const granularity: AnalyticsGranularity =
    granRaw && VALID_GRANULARITIES.has(granRaw as AnalyticsGranularity)
      ? (granRaw as AnalyticsGranularity)
      : 'day';

  const inactiveNum = Number(q.inactiveDays);
  const inactiveDays =
    Number.isInteger(inactiveNum) && inactiveNum >= 1 && inactiveNum <= 3650 ? inactiveNum : 30;

  let billingStatuses: string[] | undefined;
  if (typeof q.billingStatuses === 'string') {
    const rawList = q.billingStatuses
      .split(',')
      .map((s) => s.trim().toUpperCase())
      .filter((s) => /^[A-Z0-9_-]{1,10}$/.test(s));
    billingStatuses = Array.from(new Set(rawList));
  }

  return {
    dataInicio: base.dataInicio,
    dataFim: base.dataFim,
    lojaId: base.lojaId,
    situacao: base.situacao,
    statusId: base.statusId,
    vendedorId: base.vendedorId,
    clienteBusca: base.clienteBusca,
    produtoBusca: base.produtoBusca,
    pedidoNumero: base.pedidoNumero,
    granularity,
    inactiveDays,
    billingStatuses,
  };
}

