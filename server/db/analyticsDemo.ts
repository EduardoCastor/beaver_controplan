import type {
  AnalyticsFilters,
  AnalyticsGranularity,
  AnalyticsSeriesPoint,
  AppSettings,
  SituacaoCategoria,
} from '../../src/types/erp.ts';
import { getDemoOrderSeeds, getDemoStatusCatalog, type DemoOrderSeed } from './demoRepository.ts';
import type { PeriodSummaryAgg } from './queries/analyticsSql.ts';
import { formatBucketLabel } from './queries/analyticsSql.ts';
import { resolveOrderSituacao, SITUACAO_LABELS } from './statusClassifier.ts';

interface DemoEnrichedOrder {
  seed: DemoOrderSeed;
  lojaNome: string;
  valorTotal: number;
  unidades: number;
  isCancelado: boolean;
  isDevolvido: boolean;
  isFaturamento: boolean;
  situacaoCategoria: SituacaoCategoria;
}

function enrichOrder(seed: DemoOrderSeed, settings: AppSettings, billingCodes: string[]): DemoEnrichedOrder {
  const billingSet = new Set(billingCodes.map((c) => c.toUpperCase()));
  const storeMeta = settings.stores.find((s) => s.lojaId === seed.lojaId);
  const lojaNome = storeMeta?.nomeExibicao || (seed.lojaId === 1 ? 'ALTERNATIVA' : 'OPD');
  const valorTotal = Number(seed.itens.reduce((acc, it) => acc + it.valorTotal, 0).toFixed(2));
  const unidades = Number(seed.itens.reduce((acc, it) => acc + it.quantidade, 0).toFixed(4));
  const code = seed.statusCodigo.trim().toUpperCase();

  const isCancelado = Boolean(seed.dtCancelamento) || code === 'CN' || code === 'CE';
  const isDevolvido = seed.devolucaoFlag || seed.statusId === 6 || code === 'DV' || code === 'AD';

  let isFaturamento = false;
  if (!isCancelado && !isDevolvido) {
    if (seed.lojaId === 1) {
      isFaturamento = billingSet.has(code);
    } else {
      isFaturamento = true;
    }
  }

  const situacao = resolveOrderSituacao({
    origem: seed.origem,
    statusId: seed.statusId,
    cdStatus: seed.statusCodigo,
    dtCancelamento: seed.dtCancelamento,
    devolucaoFlag: seed.devolucaoFlag,
    notaFiscalId: seed.notaFiscalId,
    nfCancelada: false,
    overrides: settings.statusOverrides,
  });

  return {
    seed,
    lojaNome,
    valorTotal,
    unidades,
    isCancelado,
    isDevolvido,
    isFaturamento,
    situacaoCategoria: situacao.categoria,
  };
}

function filterDemoOrders(
  filters: AnalyticsFilters,
  settings: AppSettings,
  billingCodes: string[],
): DemoEnrichedOrder[] {
  const seeds = getDemoOrderSeeds();
  return seeds
    .map((s) => enrichOrder(s, settings, billingCodes))
    .filter(({ seed, situacaoCategoria }) => {
      if (filters.dataInicio && seed.data < `${filters.dataInicio}T00:00:00`) return false;
      if (filters.dataFim && seed.data > `${filters.dataFim}T23:59:59.999Z`) return false;
      if (filters.lojaId && filters.lojaId !== 'todas' && seed.lojaId !== filters.lojaId) return false;
      if (filters.situacao && filters.situacao !== 'todas' && situacaoCategoria !== filters.situacao) return false;
      if (filters.statusId && filters.statusId !== 'todos' && seed.statusId !== filters.statusId) return false;
      if (filters.vendedorId && filters.vendedorId !== 'todos' && seed.vendedorId !== filters.vendedorId) return false;

      if (filters.pedidoNumero?.trim()) {
        const q = filters.pedidoNumero.trim().toLowerCase();
        if (
          !seed.numeroPedido.toLowerCase().includes(q) &&
          !(seed.marketplaceOrderId || '').toLowerCase().includes(q)
        ) {
          return false;
        }
      }

      if (filters.clienteBusca?.trim()) {
        const q = filters.clienteBusca.trim().toLowerCase();
        const digits = q.replace(/\D/g, '');
        const matchName = seed.clienteNome.toLowerCase().includes(q);
        const matchCode = (seed.clienteCodigo || '').toLowerCase().includes(q);
        const matchDoc = digits.length >= 3 && (seed.clienteCpfCnpj || '').replace(/\D/g, '').includes(digits);
        if (!matchName && !matchCode && !matchDoc) return false;
      }

      if (filters.produtoBusca?.trim()) {
        const q = filters.produtoBusca.trim().toLowerCase();
        const hasProd = seed.itens.some(
          (it) => it.codigoInterno.toLowerCase().includes(q) || it.descricao.toLowerCase().includes(q),
        );
        if (!hasProd) return false;
      }

      return true;
    });
}

function getDemoBucketKey(isoDate: string, granularity: AnalyticsGranularity): string {
  const datePart = isoDate.slice(0, 10);
  if (granularity === 'year') return datePart.slice(0, 4);
  if (granularity === 'month') return datePart.slice(0, 7);
  if (granularity === 'week') {
    const d = new Date(`${datePart}T00:00:00.000Z`);
    const day = d.getUTCDay(); // 0=Sun..6=Sat
    const diffToMon = day === 0 ? -6 : 1 - day;
    d.setUTCDate(d.getUTCDate() + diffToMon);
    return d.toISOString().slice(0, 10);
  }
  return datePart;
}

export function queryDemoPeriodSummary(
  filters: AnalyticsFilters,
  settings: AppSettings,
  billingCodes: string[],
): PeriodSummaryAgg {
  const rows = filterDemoOrders(filters, settings, billingCodes);
  let faturamento = 0;
  let pedidosFaturados = 0;
  let unidadesVendidas = 0;
  const activeClients = new Set<number>();
  let pedidosValidosGeral = 0;
  let valorValidoGeral = 0;
  let pedidosEmAbertoQtd = 0;
  let pedidosEmAbertoValor = 0;
  let pedidosCanceladosQtd = 0;

  for (const r of rows) {
    if (r.isFaturamento) {
      faturamento += r.valorTotal;
      pedidosFaturados += 1;
      unidadesVendidas += r.unidades;
      if (r.seed.clienteId !== null) activeClients.add(r.seed.clienteId);
    }
    if (!r.isCancelado && !r.isDevolvido) {
      pedidosValidosGeral += 1;
      valorValidoGeral += r.valorTotal;
      if (!r.isFaturamento) {
        pedidosEmAbertoQtd += 1;
        pedidosEmAbertoValor += r.valorTotal;
      }
    }
    if (r.isCancelado) {
      pedidosCanceladosQtd += 1;
    }
  }

  return {
    faturamento: Number(faturamento.toFixed(2)),
    pedidosFaturados,
    unidadesVendidas: Number(unidadesVendidas.toFixed(2)),
    clientesAtivos: activeClients.size,
    pedidosValidosGeral,
    valorValidoGeral: Number(valorValidoGeral.toFixed(2)),
    pedidosEmAbertoQtd,
    pedidosEmAbertoValor: Number(pedidosEmAbertoValor.toFixed(2)),
    pedidosCanceladosQtd,
  };
}

export function queryDemoNewCustomersCount(
  filters: AnalyticsFilters,
  settings: AppSettings,
  billingCodes: string[],
): number {
  const rows = filterDemoOrders(filters, settings, billingCodes);
  const currentClients = new Set<number>();
  for (const r of rows) {
    if (r.isFaturamento && r.seed.clienteId !== null) {
      currentClients.add(r.seed.clienteId);
    }
  }
  if (!filters.dataInicio) {
    return currentClients.size;
  }

  const allEnriched = getDemoOrderSeeds().map((s) => enrichOrder(s, settings, billingCodes));
  const priorClients = new Set<number>();
  for (const r of allEnriched) {
    if (!r.isFaturamento || r.seed.clienteId === null) continue;
    if (filters.lojaId && filters.lojaId !== 'todas' && r.seed.lojaId !== filters.lojaId) continue;
    if (r.seed.data < `${filters.dataInicio}T00:00:00`) {
      priorClients.add(r.seed.clienteId);
    }
  }

  let count = 0;
  for (const cid of currentClients) {
    if (!priorClients.has(cid)) count += 1;
  }
  return count;
}

export function queryDemoInactiveCustomersCount(
  lojaId: number | 'todas' | undefined,
  inactiveDays: number,
  settings: AppSettings,
  billingCodes: string[],
): number {
  const allEnriched = getDemoOrderSeeds().map((s) => enrichOrder(s, settings, billingCodes));
  const lastPurchase = new Map<number, string>();
  for (const r of allEnriched) {
    if (!r.isFaturamento || r.seed.clienteId === null) continue;
    if (lojaId && lojaId !== 'todas' && r.seed.lojaId !== lojaId) continue;
    const prev = lastPurchase.get(r.seed.clienteId);
    if (!prev || r.seed.data > prev) {
      lastPurchase.set(r.seed.clienteId, r.seed.data);
    }
  }

  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - inactiveDays);
  const cutoffIso = cutoff.toISOString();

  let count = 0;
  for (const lastDate of lastPurchase.values()) {
    if (lastDate < cutoffIso) count += 1;
  }
  return count;
}

export function queryDemoSeries(
  filters: AnalyticsFilters,
  granularity: AnalyticsGranularity,
  settings: AppSettings,
  billingCodes: string[],
): AnalyticsSeriesPoint[] {
  const rows = filterDemoOrders(filters, settings, billingCodes);
  const map = new Map<
    string,
    {
      faturamento: number;
      pedidosFaturados: number;
      pedidosEmAberto: number;
      pedidosCancelados: number;
      unidadesVendidas: number;
      valorLoja1: number;
      valorLoja2: number;
      pedidosLoja1: number;
      pedidosLoja2: number;
    }
  >();

  for (const r of rows) {
    const key = getDemoBucketKey(r.seed.data, granularity);
    const cur = map.get(key) || {
      faturamento: 0,
      pedidosFaturados: 0,
      pedidosEmAberto: 0,
      pedidosCancelados: 0,
      unidadesVendidas: 0,
      valorLoja1: 0,
      valorLoja2: 0,
      pedidosLoja1: 0,
      pedidosLoja2: 0,
    };

    if (r.isFaturamento) {
      cur.faturamento += r.valorTotal;
      cur.pedidosFaturados += 1;
      cur.unidadesVendidas += r.unidades;
      if (r.seed.lojaId === 1) {
        cur.valorLoja1 += r.valorTotal;
        cur.pedidosLoja1 += 1;
      } else {
        cur.valorLoja2 += r.valorTotal;
        cur.pedidosLoja2 += 1;
      }
    } else if (!r.isCancelado && !r.isDevolvido) {
      cur.pedidosEmAberto += 1;
    }

    if (r.isCancelado) {
      cur.pedidosCancelados += 1;
    }

    map.set(key, cur);
  }

  return Array.from(map.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([chave, v]) => ({
      chave,
      label: formatBucketLabel(chave, granularity),
      faturamento: Number(v.faturamento.toFixed(2)),
      faturamentoAnterior: null,
      pedidosFaturados: v.pedidosFaturados,
      pedidosEmAberto: v.pedidosEmAberto,
      pedidosCancelados: v.pedidosCancelados,
      unidadesVendidas: Number(v.unidadesVendidas.toFixed(2)),
      ticketMedio: v.pedidosFaturados > 0 ? Number((v.faturamento / v.pedidosFaturados).toFixed(2)) : 0,
      valorLoja1: Number(v.valorLoja1.toFixed(2)),
      valorLoja2: Number(v.valorLoja2.toFixed(2)),
      pedidosLoja1: v.pedidosLoja1,
      pedidosLoja2: v.pedidosLoja2,
    }));
}

export function queryDemoDimensions(
  filters: AnalyticsFilters,
  settings: AppSettings,
  billingCodes: string[],
) {
  const rows = filterDemoOrders(filters, settings, billingCodes);
  const statusCatalog = getDemoStatusCatalog(settings);
  void statusCatalog;

  const comparativoLojas = [1, 2].map((lid) => {
    const store = settings.stores.find((s) => s.lojaId === lid);
    const matching = rows.filter((r) => r.seed.lojaId === lid && r.isFaturamento);
    const pedidosFaturados = matching.length;
    const faturamento = Number(matching.reduce((acc, r) => acc + r.valorTotal, 0).toFixed(2));
    const unidadesVendidas = Number(matching.reduce((acc, r) => acc + r.unidades, 0).toFixed(2));
    return {
      lojaId: lid,
      lojaNome: store?.nomeExibicao || (lid === 1 ? 'ALTERNATIVA' : 'OPD'),
      pedidosFaturados,
      faturamento,
      unidadesVendidas,
      ticketMedio: pedidosFaturados > 0 ? Number((faturamento / pedidosFaturados).toFixed(2)) : 0,
    };
  });

  const sellerMap = new Map<
    string,
    { vendedorId: number | null; vendedorNome: string; pedidosFaturados: number; faturamento: number }
  >();
  for (const r of rows) {
    if (!r.isFaturamento) continue;
    const key = String(r.seed.vendedorId || r.seed.vendedorNome);
    const cur = sellerMap.get(key) || {
      vendedorId: r.seed.vendedorId,
      vendedorNome: r.seed.vendedorNome,
      pedidosFaturados: 0,
      faturamento: 0,
    };
    cur.pedidosFaturados += 1;
    cur.faturamento = Number((cur.faturamento + r.valorTotal).toFixed(2));
    sellerMap.set(key, cur);
  }
  const topVendedores = Array.from(sellerMap.values())
    .sort((a, b) => b.faturamento - a.faturamento)
    .slice(0, 10)
    .map((s) => ({
      ...s,
      ticketMedio: s.pedidosFaturados > 0 ? Number((s.faturamento / s.pedidosFaturados).toFixed(2)) : 0,
    }));

  const mktRows = rows.filter((r) => r.isFaturamento && r.seed.ehMarketplace);
  const dirRows = rows.filter((r) => r.isFaturamento && !r.seed.ehMarketplace);
  const participacaoCanal = [
    {
      canal: 'Marketplace / E-commerce',
      quantidade: mktRows.length,
      valorTotal: Number(mktRows.reduce((acc, r) => acc + r.valorTotal, 0).toFixed(2)),
    },
    {
      canal: 'Venda Direta / Balcão',
      quantidade: dirRows.length,
      valorTotal: Number(dirRows.reduce((acc, r) => acc + r.valorTotal, 0).toFixed(2)),
    },
  ];

  const catMap = new Map<SituacaoCategoria, { quantidade: number; valorTotal: number }>();
  for (const r of rows) {
    const cur = catMap.get(r.situacaoCategoria) || { quantidade: 0, valorTotal: 0 };
    cur.quantidade += 1;
    cur.valorTotal = Number((cur.valorTotal + r.valorTotal).toFixed(2));
    catMap.set(r.situacaoCategoria, cur);
  }
  const distribuicaoSituacao = Array.from(catMap.entries()).map(([categoria, v]) => ({
    categoria,
    label: SITUACAO_LABELS[categoria],
    quantidade: v.quantidade,
    valorTotal: v.valorTotal,
  }));

  return {
    comparativoLojas,
    topVendedores,
    participacaoCanal,
    distribuicaoSituacao,
  };
}

export function queryDemoTopCustomers(
  filters: AnalyticsFilters,
  settings: AppSettings,
  billingCodes: string[],
): import('../../src/types/erp.ts').TopCustomerItem[] {
  const rows = filterDemoOrders(filters, settings, billingCodes).filter(
    (r) => r.isFaturamento && r.seed.clienteId !== null,
  );
  const byClient = new Map<
    number,
    {
      clienteId: number;
      clienteCodigo: string | null;
      clienteNome: string;
      clienteCpfCnpj: string | null;
      totalComprado: number;
      numeroCompras: number;
      ultimaCompraNoPeriodo: string;
    }
  >();

  for (const r of rows) {
    const cid = r.seed.clienteId!;
    const cur = byClient.get(cid) || {
      clienteId: cid,
      clienteCodigo: r.seed.clienteCodigo,
      clienteNome: r.seed.clienteNome,
      clienteCpfCnpj: r.seed.clienteCpfCnpj,
      totalComprado: 0,
      numeroCompras: 0,
      ultimaCompraNoPeriodo: r.seed.data,
    };
    cur.totalComprado = Number((cur.totalComprado + r.valorTotal).toFixed(2));
    cur.numeroCompras += 1;
    if (r.seed.data > cur.ultimaCompraNoPeriodo) {
      cur.ultimaCompraNoPeriodo = r.seed.data;
    }
    byClient.set(cid, cur);
  }

  return Array.from(byClient.values())
    .sort((a, b) => b.totalComprado - a.totalComprado || b.numeroCompras - a.numeroCompras)
    .slice(0, 10)
    .map((c, idx) => ({
      posicao: idx + 1,
      ...c,
      ticketMedio:
        c.numeroCompras > 0 ? Number((c.totalComprado / c.numeroCompras).toFixed(2)) : 0,
    }));
}

export function queryDemoCustomersLastPurchases(
  query: import('../../src/types/erp.ts').CustomerLastPurchasesQuery,
  settings: AppSettings,
  billingCodes: string[],
): {
  items: import('../../src/types/erp.ts').CustomerLastPurchaseItem[];
  total: number;
} {
  const all = getDemoOrderSeeds()
    .map((s) => enrichOrder(s, settings, billingCodes))
    .filter((r) => {
      if (!r.isFaturamento || r.seed.clienteId === null) return false;
      if (query.lojaId && query.lojaId !== 'todas' && r.seed.lojaId !== query.lojaId) return false;
      return true;
    });

  const latestByClient = new Map<number, DemoEnrichedOrder>();
  for (const r of all) {
    const cid = r.seed.clienteId!;
    const prev = latestByClient.get(cid);
    if (
      !prev ||
      r.seed.data > prev.seed.data ||
      (r.seed.data === prev.seed.data && r.seed.pedidoOrigemId > prev.seed.pedidoOrigemId)
    ) {
      latestByClient.set(cid, r);
    }
  }

  const todayUtc = Date.UTC(new Date().getFullYear(), new Date().getMonth(), new Date().getDate());

  let items: import('../../src/types/erp.ts').CustomerLastPurchaseItem[] = Array.from(
    latestByClient.values(),
  ).map((r) => {
    const d = new Date(r.seed.data);
    const orderUtc = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
    const diasSemComprar = Math.max(0, Math.round((todayUtc - orderUtc) / 86_400_000));
    return {
      clienteId: r.seed.clienteId!,
      clienteCodigo: r.seed.clienteCodigo,
      clienteNome: r.seed.clienteNome,
      clienteCpfCnpj: r.seed.clienteCpfCnpj,
      dataUltimaCompra: r.seed.data,
      valorUltimaCompra: r.valorTotal,
      diasSemComprar,
      lojaUltimaCompraId: r.seed.lojaId,
      lojaUltimaCompraNome: r.lojaNome,
      numeroUltimoPedido: r.seed.numeroPedido,
    };
  });

  if (query.search?.trim()) {
    const q = query.search.trim().toLowerCase();
    const digits = q.replace(/\D/g, '');
    items = items.filter(
      (it) =>
        it.clienteNome.toLowerCase().includes(q) ||
        (it.clienteCodigo || '').toLowerCase().includes(q) ||
        (digits.length >= 3 && (it.clienteCpfCnpj || '').replace(/\D/g, '').includes(digits)),
    );
  }

  if (query.minInactiveDays && query.minInactiveDays > 0) {
    items = items.filter((it) => it.diasSemComprar > query.minInactiveDays!);
  }

  const dir = query.sortDir === 'asc' ? 1 : -1;
  items.sort((a, b) => {
    switch (query.sortBy) {
      case 'nome':
        return a.clienteNome.localeCompare(b.clienteNome, 'pt-BR') * dir;
      case 'data':
        return a.dataUltimaCompra.localeCompare(b.dataUltimaCompra) * dir;
      case 'valor':
        return (a.valorUltimaCompra - b.valorUltimaCompra) * dir;
      case 'diasSemComprar':
      default:
        return (a.diasSemComprar - b.diasSemComprar) * dir || a.clienteNome.localeCompare(b.clienteNome);
    }
  });

  const total = items.length;
  const page = Math.max(1, query.page || 1);
  const pageSize = Math.min(100, Math.max(5, query.pageSize || 15));
  const paged = items.slice((page - 1) * pageSize, page * pageSize);

  return { items: paged, total };
}

export function queryDemoCustomerHistory(
  clienteId: number,
  settings: AppSettings,
  billingCodes: string[],
): import('../../src/types/erp.ts').CustomerHistoryResponse | null {
  const clientOrders = getDemoOrderSeeds()
    .map((s) => enrichOrder(s, settings, billingCodes))
    .filter((r) => r.seed.clienteId === clienteId)
    .sort((a, b) => b.seed.data.localeCompare(a.seed.data) || b.seed.pedidoOrigemId - a.seed.pedidoOrigemId);

  if (!clientOrders.length) return null;
  const sample = clientOrders[0].seed;

  const pedidos: import('../../src/types/erp.ts').CustomerPurchaseHistoryOrder[] = clientOrders.map(
    (r) => {
      const canalVenda = r.seed.ehMarketplace
        ? r.seed.marketplaceOrigem || 'E-commerce / Marketplace'
        : 'Venda Direta';
      return {
        origem: r.seed.origem,
        pedidoOrigemId: r.seed.pedidoOrigemId,
        dataCompra: r.seed.data,
        numeroPedido: r.seed.numeroPedido,
        valorCompra: r.valorTotal,
        situacaoComercial: SITUACAO_LABELS[r.situacaoCategoria],
        situacaoCategoria: r.situacaoCategoria,
        statusCodigo: r.seed.statusCodigo,
        ehCompraEfetiva: r.isFaturamento,
        lojaId: r.seed.lojaId,
        lojaNome: r.lojaNome,
        origemPedidoLabel: `${r.lojaNome} · ${canalVenda}`,
        vendedorNome: r.seed.vendedorNome,
        ehMarketplace: r.seed.ehMarketplace,
        canalVenda,
      };
    },
  );

  const effective = pedidos.filter((p) => p.ehCompraEfetiva);
  const totalComprasEfetivas = effective.length;
  const valorTotalHistorico = Number(
    effective.reduce((acc, p) => acc + p.valorCompra, 0).toFixed(2),
  );
  const ticketMedioHistorico =
    totalComprasEfetivas > 0
      ? Number((valorTotalHistorico / totalComprasEfetivas).toFixed(2))
      : 0;
  const latest = effective[0] || null;
  const todayUtc = Date.UTC(new Date().getFullYear(), new Date().getMonth(), new Date().getDate());
  let diasSemComprar: number | null = null;
  if (latest) {
    const d = new Date(latest.dataCompra);
    const orderUtc = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
    diasSemComprar = Math.max(0, Math.round((todayUtc - orderUtc) / 86_400_000));
  }

  return {
    dataSourceMode: 'demo',
    activeBillingStatusesLoja1: billingCodes,
    cliente: {
      clienteId,
      codigo: sample.clienteCodigo,
      nome: sample.clienteNome,
      fantasia: sample.clienteNome,
      cpfCnpj: sample.clienteCpfCnpj,
      telefone: sample.clienteTelefone,
      email: sample.clienteEmail,
      cidade: sample.cidade,
      uf: sample.uf,
      ativo: true,
    },
    resumoHistorico: {
      totalComprasEfetivas,
      valorTotalHistorico,
      ticketMedioHistorico,
      dataUltimaCompra: latest ? latest.dataCompra : null,
      valorUltimaCompra: latest ? latest.valorCompra : null,
      diasSemComprar,
      origensAtendidas: Array.from(new Set(effective.map((p) => p.lojaNome))),
    },
    pedidos,
  };
}

