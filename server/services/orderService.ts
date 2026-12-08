import { isSqlServerConfigured } from '../config/env.ts';
import { getAppSettings } from '../config/store.ts';
import {
  getDemoCatalogs,
  getDemoOrderDetail,
  queryDemoOrders,
} from '../db/demoRepository.ts';
import {
  fetchCatalogsFromSql,
  queryAllFilteredOrdersFromSql,
  queryOrderDetailFromSql,
  queryOrderItemsBatchFromSql,
  queryOrdersPagedFromSql,
} from '../db/queries/ordersSql.ts';
import { getSqlPool, sql } from '../db/sqlServerClient.ts';
import type {
  CatalogosMeta,
  DashboardMetrics,
  OrderFilters,
  OrdersPagedResponse,
  OrigemPedido,
  PedidoDetalhe,
  PedidoItem,
  PedidoResumo,
  SituacaoCategoria,
} from '../../src/types/erp.ts';
import { SITUACAO_LABELS } from '../db/statusClassifier.ts';

async function tryGetSqlPool(): Promise<{
  pool: sql.ConnectionPool | null;
  configured: boolean;
  errorMessage: string;
}> {
  const configured = isSqlServerConfigured();
  if (!configured) {
    return {
      pool: null,
      configured: false,
      errorMessage: 'SQL Server não configurado neste ambiente (DB_HOST vazio). Exibindo Modo Demonstração.',
    };
  }
  try {
    const pool = await getSqlPool();
    return { pool, configured: true, errorMessage: '' };
  } catch (err) {
    const msg = err instanceof Error ? err.message.split('\n')[0] : 'Falha de conexão';
    return {
      pool: null,
      configured: true,
      errorMessage: `SQL Server configurado mas inacessível (${msg}). Exibindo Modo Demonstração.`,
    };
  }
}

export async function getCatalogsMeta(): Promise<CatalogosMeta> {
  const settings = getAppSettings();
  const { pool, configured, errorMessage } = await tryGetSqlPool();

  if (!pool) {
    return getDemoCatalogs(settings, errorMessage, configured);
  }

  const catalogs = await fetchCatalogsFromSql(pool, settings);
  return {
    dataSourceMode: 'sqlserver',
    sqlServerConfigured: true,
    sqlServerReachable: true,
    sqlServerMessage: 'Conectado ao Microsoft SQL Server em modo somente leitura.',
    ...catalogs,
  };
}

export async function getOrdersPaged(filters: OrderFilters): Promise<OrdersPagedResponse> {
  const settings = getAppSettings();
  const page = Math.max(1, filters.page || 1);
  const pageSize = Math.min(100, Math.max(5, filters.pageSize || settings.defaultPageSize || 25));
  const { pool } = await tryGetSqlPool();

  if (!pool) {
    const { items } = queryDemoOrders(filters, settings);
    const total = items.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const sliced = items.slice((page - 1) * pageSize, page * pageSize);
    return {
      items: sliced,
      total,
      page,
      pageSize,
      totalPages,
      totalsSummary: {
        valorTotalSomado: Number(items.reduce((acc, o) => acc + o.valorTotal, 0).toFixed(2)),
        quantidadeTotalItens: items.reduce((acc, o) => acc + o.quantidadeItens, 0),
      },
      dataSourceMode: 'demo',
    };
  }

  const result = await queryOrdersPagedFromSql(pool, sql, { ...filters, page, pageSize }, settings);
  return {
    items: result.items,
    total: result.total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(result.total / pageSize)),
    totalsSummary: {
      valorTotalSomado: result.valorTotalSomado,
      quantidadeTotalItens: result.quantidadeTotalItens,
    },
    dataSourceMode: 'sqlserver',
  };
}

export async function getOrderDetail(origem: OrigemPedido, pedidoOrigemId: number): Promise<{
  detail: PedidoDetalhe | null;
  dataSourceMode: 'sqlserver' | 'demo';
}> {
  const settings = getAppSettings();
  const { pool } = await tryGetSqlPool();

  if (!pool) {
    return {
      detail: getDemoOrderDetail(origem, pedidoOrigemId, settings),
      dataSourceMode: 'demo',
    };
  }

  const detail = await queryOrderDetailFromSql(pool, sql, origem, pedidoOrigemId, settings);
  return { detail, dataSourceMode: 'sqlserver' };
}

export async function getDashboardMetrics(filters: OrderFilters): Promise<DashboardMetrics> {
  const settings = getAppSettings();
  const { pool } = await tryGetSqlPool();

  let orders: PedidoResumo[] = [];
  let dataSourceMode: 'sqlserver' | 'demo' = 'demo';

  if (!pool) {
    orders = queryDemoOrders(filters, settings).items;
    dataSourceMode = 'demo';
  } else {
    orders = await queryAllFilteredOrdersFromSql(pool, sql, filters, settings, 10000);
    dataSourceMode = 'sqlserver';
  }

  const validOrders = orders.filter((o) => !o.cancelado && o.situacaoCategoria !== 'devolvido');
  const valorTotal = Number(validOrders.reduce((acc, o) => acc + o.valorTotal, 0).toFixed(2));
  const ticketMedio = validOrders.length > 0 ? Number((valorTotal / validOrders.length).toFixed(2)) : 0;

  const pedidosLoja1 = orders.filter((o) => o.lojaId === 1).length;
  const pedidosLoja2 = orders.filter((o) => o.lojaId === 2).length;
  const pendentes = orders.filter(
    (o) => o.situacaoCategoria === 'aguardando_confirmacao' || o.situacaoCategoria === 'aguardando_pagamento',
  ).length;
  const confirmados = orders.filter((o) => o.situacaoCategoria === 'confirmado').length;
  const cancelados = orders.filter((o) => o.cancelado).length;
  const marketplace = orders.filter((o) => o.ehMarketplace).length;
  const faturados = orders.filter((o) => o.possuiNotaFiscal && !o.cancelado).length;

  // 1. Pedidos por dia
  const byDay = new Map<string, { quantidade: number; valor: number; valorL1: number; valorL2: number }>();
  for (const o of orders) {
    const dayKey = o.data.slice(0, 10);
    const cur = byDay.get(dayKey) || { quantidade: 0, valor: 0, valorL1: 0, valorL2: 0 };
    cur.quantidade += 1;
    if (!o.cancelado && o.situacaoCategoria !== 'devolvido') {
      cur.valor += o.valorTotal;
      if (o.lojaId === 1) cur.valorL1 += o.valorTotal;
      if (o.lojaId === 2) cur.valorL2 += o.valorTotal;
    }
    byDay.set(dayKey, cur);
  }
  const sortedDays = Array.from(byDay.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  const pedidosPorDia = sortedDays.map(([data, v]) => ({
    data,
    label: `${data.slice(8, 10)}/${data.slice(5, 7)}`,
    quantidade: v.quantidade,
    valor: Number(v.valor.toFixed(2)),
  }));

  // 7. Evolução dos valores vendidos
  const evolucaoValores = sortedDays.map(([data, v]) => ({
    data,
    label: `${data.slice(8, 10)}/${data.slice(5, 7)}`,
    valorLoja1: Number(v.valorL1.toFixed(2)),
    valorLoja2: Number(v.valorL2.toFixed(2)),
    valorTotal: Number(v.valor.toFixed(2)),
  }));

  // 2. Pedidos por mês
  const byMonth = new Map<string, { loja1Qtd: number; loja2Qtd: number; valorTotal: number }>();
  for (const o of orders) {
    const mesKey = o.data.slice(0, 7);
    const cur = byMonth.get(mesKey) || { loja1Qtd: 0, loja2Qtd: 0, valorTotal: 0 };
    if (o.lojaId === 1) cur.loja1Qtd += 1;
    if (o.lojaId === 2) cur.loja2Qtd += 1;
    if (!o.cancelado && o.situacaoCategoria !== 'devolvido') {
      cur.valorTotal += o.valorTotal;
    }
    byMonth.set(mesKey, cur);
  }
  const pedidosPorMes = Array.from(byMonth.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([mes, v]) => ({
      mes,
      label: `${mes.slice(5, 7)}/${mes.slice(0, 4)}`,
      loja1Qtd: v.loja1Qtd,
      loja2Qtd: v.loja2Qtd,
      valorTotal: Number(v.valorTotal.toFixed(2)),
    }));

  // 3. Comparativo entre lojas
  const comparativoLojas = [1, 2].map((lid) => {
    const store = settings.stores.find((s) => s.lojaId === lid);
    const list = orders.filter((o) => o.lojaId === lid);
    const val = list
      .filter((o) => !o.cancelado && o.situacaoCategoria !== 'devolvido')
      .reduce((acc, o) => acc + o.valorTotal, 0);
    return {
      lojaId: lid,
      lojaNome: store?.nomeExibicao || (lid === 1 ? 'ALTERNATIVA' : 'OPD'),
      quantidade: list.length,
      valorTotal: Number(val.toFixed(2)),
    };
  });

  // 4. Distribuição por situação
  const bySituacao = new Map<SituacaoCategoria, { quantidade: number; valorTotal: number }>();
  for (const o of orders) {
    const cur = bySituacao.get(o.situacaoCategoria) || { quantidade: 0, valorTotal: 0 };
    cur.quantidade += 1;
    cur.valorTotal += o.valorTotal;
    bySituacao.set(o.situacaoCategoria, cur);
  }
  const distribuicaoSituacao = Array.from(bySituacao.entries()).map(([categoria, v]) => ({
    categoria,
    label: SITUACAO_LABELS[categoria],
    quantidade: v.quantidade,
    valorTotal: Number(v.valorTotal.toFixed(2)),
  }));

  // 5. Vendas por vendedor (top 8 válidos)
  const bySeller = new Map<string, { vendedorId: number | null; vendedorNome: string; quantidade: number; valorTotal: number }>();
  for (const o of validOrders) {
    const key = String(o.vendedorId || 0);
    const cur = bySeller.get(key) || {
      vendedorId: o.vendedorId,
      vendedorNome: o.vendedorNome || 'Sem vendedor',
      quantidade: 0,
      valorTotal: 0,
    };
    cur.quantidade += 1;
    cur.valorTotal += o.valorTotal;
    bySeller.set(key, cur);
  }
  const vendasPorVendedor = Array.from(bySeller.values())
    .sort((a, b) => b.valorTotal - a.valorTotal)
    .slice(0, 8)
    .map((v) => ({ ...v, valorTotal: Number(v.valorTotal.toFixed(2)) }));

  // 6. Participação de marketplace
  const mktOrders = orders.filter((o) => o.ehMarketplace);
  const directOrders = orders.filter((o) => !o.ehMarketplace);
  const participacaoMarketplace = [
    {
      canal: 'Marketplace / E-commerce (DetalheSite)',
      quantidade: mktOrders.length,
      valorTotal: Number(
        mktOrders
          .filter((o) => !o.cancelado && o.situacaoCategoria !== 'devolvido')
          .reduce((acc, o) => acc + o.valorTotal, 0)
          .toFixed(2),
      ),
    },
    {
      canal: 'Venda Direta / Balcão / B2B',
      quantidade: directOrders.length,
      valorTotal: Number(
        directOrders
          .filter((o) => !o.cancelado && o.situacaoCategoria !== 'devolvido')
          .reduce((acc, o) => acc + o.valorTotal, 0)
          .toFixed(2),
      ),
    },
  ];

  return {
    dataSourceMode,
    kpis: {
      totalPedidos: orders.length,
      pedidosLoja1,
      pedidosLoja2,
      valorTotal,
      ticketMedio,
      pendentes,
      confirmados,
      cancelados,
      marketplace,
      faturados,
    },
    pedidosPorDia,
    pedidosPorMes,
    comparativoLojas,
    distribuicaoSituacao,
    vendasPorVendedor,
    participacaoMarketplace,
    evolucaoValores,
    metodologia: [
      'Loja 1 (ALTERNATIVA): contabilizada exclusivamente via dbo.PreVendaNota. A tabela dbo.NotaVenda vinculada é consultada apenas para exibir evolução fiscal e evitar dupla contagem.',
      'Loja 2 (OPD): contabilizada exclusivamente via dbo.NotaVenda com filtro anti-duplicidade (NOT EXISTS em PreVendaNota).',
      'Cancelamentos: identificados pela combinação de dt_cancela IS NOT NULL e códigos de cancelamento de dbo.status (incluindo NotaVenda que mantém Statusid = 10 CF).',
      'Valor Total e Ticket Médio: consideram apenas pedidos não cancelados e não devolvidos no período filtrado.',
    ],
  };
}

export async function getExportPayload(filters: OrderFilters, includeItems: boolean): Promise<{
  orders: PedidoResumo[];
  itemsMap: Map<string, PedidoItem[]>;
  dataSourceMode: 'sqlserver' | 'demo';
}> {
  const settings = getAppSettings();
  const { pool } = await tryGetSqlPool();

  if (!pool) {
    const demo = queryDemoOrders(filters, settings);
    return {
      orders: demo.items,
      itemsMap: includeItems ? demo.itemsMap : new Map(),
      dataSourceMode: 'demo',
    };
  }

  const orders = await queryAllFilteredOrdersFromSql(pool, sql, filters, settings, 5000);
  const itemsMap = includeItems
    ? await queryOrderItemsBatchFromSql(
        pool,
        sql,
        orders.map((o) => ({ origem: o.origem, pedidoOrigemId: o.pedidoOrigemId })),
      )
    : new Map<string, PedidoItem[]>();

  return { orders, itemsMap, dataSourceMode: 'sqlserver' };
}
