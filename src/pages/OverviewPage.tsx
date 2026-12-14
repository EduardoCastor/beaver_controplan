import { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Info,
  Minus,
  Search,
  TrendingDown,
  TrendingUp,
  Trophy,
  X,
} from 'lucide-react';
import { CustomerHistoryDrawer } from '../components/customers/CustomerHistoryDrawer';
import { GlobalAnalyticsFilters } from '../components/filters/GlobalAnalyticsFilters';
import { apiClient } from '../services/apiClient';
import type {
  AnalyticsFilters,
  CatalogosMeta,
  CustomerLastPurchaseSortBy,
  CustomerLastPurchasesResponse,
  KpiComparison,
  OrderFilters,
  OverviewAnalyticsResponse,
  TopCustomersResponse,
} from '../types/erp';
import {
  formatCpfCnpj,
  formatCurrencyBRL,
  formatDateSP,
  formatNumberBR,
} from '../utils/formatters';

interface OverviewPageProps {
  filters: AnalyticsFilters;
  catalogs: CatalogosMeta | null;
  defaultBillingStatuses: string[];
  isAdmin: boolean;
  canOpenOrders?: boolean;
  timezone: string;
  onFiltersChange: (next: AnalyticsFilters) => void;
  onResetFilters: () => void;
  onSaveDefaultBillingStatuses: (codes: string[]) => Promise<void>;
  onOpenOrdersWithFilter: (filters: Partial<OrderFilters>) => void;
}

const INACTIVITY_OPTIONS: Array<{ value: number; label: string }> = [
  { value: 0, label: 'Todos' },
  { value: 15, label: 'Mais de 15 dias' },
  { value: 30, label: 'Mais de 30 dias' },
  { value: 60, label: 'Mais de 60 dias' },
  { value: 90, label: 'Mais de 90 dias' },
  { value: 180, label: 'Mais de 180 dias' },
];

function DeltaBadge({ comparison }: { comparison: KpiComparison }) {
  if (comparison.variacaoPercentual === null || comparison.anterior === null) {
    return (
      <span className="text-[11px] text-slate-400 dark:text-slate-500">
        Período aberto
      </span>
    );
  }
  const pct = comparison.variacaoPercentual;
  const isUp = pct > 0;
  const isDown = pct < 0;
  const Icon = isUp ? TrendingUp : isDown ? TrendingDown : Minus;
  const color = isUp
    ? 'text-emerald-700 dark:text-emerald-400'
    : isDown
      ? 'text-red-600 dark:text-red-400'
      : 'text-slate-500 dark:text-slate-400';

  return (
    <span className={`inline-flex items-center gap-1 text-[11px] font-medium tabular-nums ${color}`}>
      <Icon className="w-3 h-3 shrink-0" />
      <span>
        {pct > 0 ? `+${formatNumberBR(pct, 1)}%` : `${formatNumberBR(pct, 1)}%`} vs. anterior
      </span>
    </span>
  );
}

function getInactivityDisplay(days: number): {
  daysLabel: string;
  attentionLabel: string | null;
  colorClass: string;
} {
  const daysLabel =
    days === 0 ? 'Hoje' : days === 1 ? '1 dia' : `${formatNumberBR(days, 0)} dias`;

  if (days > 90) {
    return {
      daysLabel,
      attentionLabel: 'Inativo',
      colorClass: 'text-red-700 dark:text-red-400 font-semibold',
    };
  }
  if (days > 30) {
    return {
      daysLabel,
      attentionLabel: 'Em atenção',
      colorClass: 'text-amber-700 dark:text-amber-400 font-semibold',
    };
  }
  return {
    daysLabel,
    attentionLabel: null,
    colorClass: 'text-slate-700 dark:text-slate-300 font-medium',
  };
}

export function OverviewPage({
  filters,
  catalogs,
  defaultBillingStatuses,
  isAdmin,
  canOpenOrders = true,
  timezone,
  onFiltersChange,
  onResetFilters,
  onSaveDefaultBillingStatuses,
  onOpenOrdersWithFilter,
}: OverviewPageProps) {
  const [overview, setOverview] = useState<OverviewAnalyticsResponse | null>(null);
  const [topCustomers, setTopCustomers] = useState<TopCustomersResponse | null>(null);
  const [periodLoading, setPeriodLoading] = useState(true);
  const [periodError, setPeriodError] = useState<string | null>(null);

  // Estado independente de período para "Últimas Compras dos Clientes"
  const [lastPurchases, setLastPurchases] = useState<CustomerLastPurchasesResponse | null>(null);
  const [lastLoading, setLastLoading] = useState(true);
  const [lastError, setLastError] = useState<string | null>(null);
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [minInactiveDays, setMinInactiveDays] = useState(0);
  const [sortBy, setSortBy] = useState<CustomerLastPurchaseSortBy>('diasSemComprar');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);

  const [selectedClienteId, setSelectedClienteId] = useState<number | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    let cancelled = false;
    async function loadPeriodData() {
      setPeriodLoading(true);
      setPeriodError(null);
      try {
        const [ovRes, topRes] = await Promise.all([
          apiClient.getOverviewAnalytics(filters),
          apiClient.getTopCustomers(filters),
        ]);
        if (!cancelled) {
          setOverview(ovRes);
          setTopCustomers(topRes);
        }
      } catch (err) {
        if (!cancelled) {
          setPeriodError(
            err instanceof Error ? err.message : 'Não foi possível carregar os indicadores.',
          );
        }
      } finally {
        if (!cancelled) {
          setPeriodLoading(false);
        }
      }
    }
    void loadPeriodData();
    return () => {
      cancelled = true;
    };
  }, [filters, defaultBillingStatuses]);

  useEffect(() => {
    let cancelled = false;
    async function loadLastPurchases() {
      setLastLoading(true);
      setLastError(null);
      try {
        const res = await apiClient.getCustomersLastPurchases({
          search: debouncedSearch || undefined,
          minInactiveDays: minInactiveDays > 0 ? minInactiveDays : undefined,
          sortBy,
          sortDir,
          page,
          pageSize: 15,
          lojaId: filters.lojaId,
          billingStatuses: filters.billingStatuses,
        });
        if (!cancelled) {
          setLastPurchases(res);
        }
      } catch (err) {
        if (!cancelled) {
          setLastError(
            err instanceof Error
              ? err.message
              : 'Não foi possível carregar as últimas compras dos clientes.',
          );
        }
      } finally {
        if (!cancelled) {
          setLastLoading(false);
        }
      }
    }
    void loadLastPurchases();
    return () => {
      cancelled = true;
    };
  }, [
    debouncedSearch,
    minInactiveDays,
    sortBy,
    sortDir,
    page,
    filters.lojaId,
    filters.billingStatuses,
    defaultBillingStatuses,
  ]);

  function handleSort(col: CustomerLastPurchaseSortBy) {
    if (sortBy === col) {
      setSortDir((prev) => (prev === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortBy(col);
      setSortDir(col === 'nome' ? 'asc' : 'desc');
    }
    setPage(1);
  }

  function renderSortIcon(col: CustomerLastPurchaseSortBy) {
    if (sortBy !== col) return <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />;
    return sortDir === 'asc' ? (
      <ArrowUp className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
    ) : (
      <ArrowDown className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
    );
  }

  const k = overview?.kpis;

  const summaryKpis = [
    {
      key: 'faturamento',
      label: 'Faturamento no período',
      value: k ? formatCurrencyBRL(k.faturamentoPeriodo.atual) : '—',
      comparison: k?.faturamentoPeriodo,
      subtext:
        k && k.faturamentoPeriodo.anterior !== null
          ? `Período anterior: ${formatCurrencyBRL(k.faturamentoPeriodo.anterior)}`
          : 'Apenas compras efetivas',
    },
    {
      key: 'compras',
      label: 'Compras efetivas',
      value: k ? formatNumberBR(k.totalPedidosFaturados.atual, 0) : '—',
      comparison: k?.totalPedidosFaturados,
      subtext:
        k && k.pedidosEmAbertoQtd > 0
          ? `${formatNumberBR(k.pedidosEmAbertoQtd, 0)} pedido(s) em aberto no período`
          : 'Pedidos válidos no período',
    },
    {
      key: 'ticket',
      label: 'Ticket médio',
      value: k ? formatCurrencyBRL(k.ticketMedio.atual) : '—',
      comparison: k?.ticketMedio,
      subtext: 'Valor médio por compra efetiva',
    },
    {
      key: 'clientes',
      label: 'Clientes ativos no período',
      value: k ? formatNumberBR(k.clientesAtivos.atual, 0) : '—',
      comparison: k?.clientesAtivos,
      subtext: k
        ? `${formatNumberBR(k.novosClientes.atual, 0)} cliente(s) em 1ª compra`
        : 'Compradores únicos no período',
    },
  ];

  const activeBilling =
    topCustomers?.activeBillingStatusesLoja1 ||
    overview?.activeBillingStatusesLoja1 ||
    defaultBillingStatuses;

  return (
    <div className="space-y-6">
      {/* Cabeçalho e Filtros */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
            Análise Comercial de Clientes
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Acompanhe os maiores compradores do período e identifique clientes há mais tempo sem comprar.
          </p>
        </div>

        {canOpenOrders && (
          <button
            type="button"
            onClick={() =>
              onOpenOrdersWithFilter({
                dataInicio: filters.dataInicio,
                dataFim: filters.dataFim,
                lojaId: filters.lojaId,
                vendedorId: filters.vendedorId,
                situacao: filters.situacao,
                statusId: filters.statusId,
              })
            }
            className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer whitespace-nowrap"
          >
            <span>Explorar pedidos deste período</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      <GlobalAnalyticsFilters
        filters={filters}
        catalogs={catalogs}
        defaultBillingStatuses={defaultBillingStatuses}
        loading={periodLoading}
        showInactiveDays={false}
        isAdmin={isAdmin}
        onChangeAndApply={onFiltersChange}
        onSaveDefaultBillingStatuses={onSaveDefaultBillingStatuses}
        onResetFilters={onResetFilters}
      />

      {periodError && (
        <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-sm text-red-700 dark:text-red-300">
          {periodError}
        </div>
      )}

      {/* 4 Indicadores Comerciais Objetivos */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {summaryKpis.map((card) => (
          <div
            key={card.key}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col justify-between gap-2"
          >
            <div>
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
                {card.label}
              </div>
              <div className="mt-1.5 text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums truncate">
                {periodLoading ? '...' : card.value}
              </div>
            </div>
            <div className="space-y-0.5">
              {card.comparison && <DeltaBadge comparison={card.comparison} />}
              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate tabular-nums">
                {card.subtext}
              </div>
            </div>
          </div>
        ))}
      </section>

      {/* Seção 1: Top 10 Clientes — Maiores Compradores (reflete filtros do dashboard) */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <Trophy className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Top 10 Clientes — Maiores Compradores
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Ordenado pelo maior valor total comprado no período selecionado. Clique em um cliente para ver seu histórico completo.
              </p>
            </div>
          </div>

          <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            Critério Loja 1:{' '}
            <strong className="text-slate-800 dark:text-slate-200">
              {activeBilling.length > 0 ? activeBilling.join(', ') : 'Nenhum'}
            </strong>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-3 px-4 font-medium w-20 whitespace-nowrap">Posição</th>
                <th className="py-3 px-4 font-medium whitespace-nowrap">Cliente</th>
                <th className="py-3 px-4 font-medium text-right whitespace-nowrap">
                  Total comprado
                </th>
                <th className="py-3 px-4 font-medium text-right whitespace-nowrap">
                  Número de compras
                </th>
                <th className="py-3 px-4 font-medium text-right whitespace-nowrap">
                  Ticket médio
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {periodLoading ? (
                Array.from({ length: 5 }).map((_, idx) => (
                  <tr key={idx}>
                    <td colSpan={5} className="py-3.5 px-4">
                      <div className="h-4 bg-slate-100 dark:bg-slate-800 rounded animate-pulse" />
                    </td>
                  </tr>
                ))
              ) : !topCustomers || topCustomers.items.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-slate-500 dark:text-slate-400">
                    Nenhuma compra efetiva encontrada para os filtros selecionados neste período.
                  </td>
                </tr>
              ) : (
                topCustomers.items.map((item) => (
                  <tr
                    key={item.clienteId}
                    onClick={() => setSelectedClienteId(item.clienteId)}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer transition-colors"
                  >
                    <td className="py-3 px-4 font-bold tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {item.posicao}º
                    </td>
                    <td className="py-3 px-4 min-w-[220px]">
                      <div className="font-semibold text-slate-900 dark:text-slate-100 truncate max-w-md">
                        {item.clienteNome}
                      </div>
                      {(item.clienteCodigo || item.clienteCpfCnpj) && (
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                          {item.clienteCodigo ? `Cód. ${item.clienteCodigo}` : ''}
                          {item.clienteCodigo && item.clienteCpfCnpj ? ' · ' : ''}
                          {item.clienteCpfCnpj ? formatCpfCnpj(item.clienteCpfCnpj) : ''}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right font-bold tabular-nums whitespace-nowrap text-slate-900 dark:text-slate-100">
                      {formatCurrencyBRL(item.totalComprado)}
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums whitespace-nowrap text-slate-700 dark:text-slate-300">
                      {formatNumberBR(item.numeroCompras, 0)}
                    </td>
                    <td className="py-3 px-4 text-right font-medium tabular-nums whitespace-nowrap text-slate-700 dark:text-slate-300">
                      {formatCurrencyBRL(item.ticketMedio)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Seção 2: Últimas Compras dos Clientes (histórico completo, independente do período acima) */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <Clock className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Últimas Compras dos Clientes
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Analisa todo o histórico de compras efetivas (não limitado ao filtro de período acima). Clique em um cliente para abrir seu histórico completo.
                </p>
              </div>
            </div>

            {lastPurchases && (
              <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                <strong className="text-slate-900 dark:text-slate-100">
                  {formatNumberBR(lastPurchases.total, 0)}
                </strong>{' '}
                cliente(s) encontrado(s)
              </div>
            )}
          </div>

          {/* Barra de pesquisa e filtros de inatividade */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[240px] max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Pesquisar cliente por nome, código ou CPF/CNPJ..."
                className="w-full h-9 pl-9 pr-8 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={() => setSearchInput('')}
                  aria-label="Limpar busca"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {INACTIVITY_OPTIONS.map((opt) => {
                const active = minInactiveDays === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => {
                      setMinInactiveDays(opt.value);
                      setPage(1);
                    }}
                    className={`h-8 px-2.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-slate-900 text-white dark:bg-blue-600'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {lastError && (
          <div className="m-4 p-3.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
            {lastError}
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-3 px-4 font-medium whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => handleSort('nome')}
                    className="inline-flex items-center gap-1.5 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                  >
                    <span>Cliente</span>
                    {renderSortIcon('nome')}
                  </button>
                </th>
                <th className="py-3 px-4 font-medium whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => handleSort('data')}
                    className="inline-flex items-center gap-1.5 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                  >
                    <span>Data da última compra</span>
                    {renderSortIcon('data')}
                  </button>
                </th>
                <th className="py-3 px-4 font-medium text-right whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => handleSort('valor')}
                    className="inline-flex items-center gap-1.5 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer ml-auto"
                  >
                    <span>Valor da última compra</span>
                    {renderSortIcon('valor')}
                  </button>
                </th>
                <th className="py-3 px-4 font-medium text-right whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => handleSort('diasSemComprar')}
                    className="inline-flex items-center gap-1.5 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer ml-auto"
                  >
                    <span>Dias sem comprar</span>
                    {renderSortIcon('diasSemComprar')}
                  </button>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {lastLoading ? (
                Array.from({ length: 6 }).map((_, idx) => (
                  <tr key={idx}>
                    <td colSpan={4} className="py-3.5 px-4">
                      <div className="h-4 bg-slate-100 dark:bg-slate-800 rounded animate-pulse" />
                    </td>
                  </tr>
                ))
              ) : !lastPurchases || lastPurchases.items.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-12 text-center text-slate-500 dark:text-slate-400">
                    Nenhum cliente encontrado com os critérios de busca e inatividade aplicados.
                  </td>
                </tr>
              ) : (
                lastPurchases.items.map((item) => {
                  const status = getInactivityDisplay(item.diasSemComprar);
                  return (
                    <tr
                      key={item.clienteId}
                      onClick={() => setSelectedClienteId(item.clienteId)}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer transition-colors"
                    >
                      <td className="py-3 px-4 min-w-[240px]">
                        <div className="font-semibold text-slate-900 dark:text-slate-100 truncate max-w-md">
                          {item.clienteNome}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                          {item.clienteCodigo ? `Cód. ${item.clienteCodigo}` : 'Sem código'}
                          {item.clienteCpfCnpj ? ` · ${formatCpfCnpj(item.clienteCpfCnpj)}` : ''}
                          {` · Última loja: ${item.lojaUltimaCompraNome}`}
                        </div>
                      </td>
                      <td className="py-3 px-4 tabular-nums whitespace-nowrap">
                        <div className="font-medium text-slate-800 dark:text-slate-200">
                          {formatDateSP(item.dataUltimaCompra, timezone)}
                        </div>
                        {item.numeroUltimoPedido && (
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            Pedido {item.numeroUltimoPedido}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-semibold tabular-nums whitespace-nowrap text-slate-900 dark:text-slate-100">
                        {formatCurrencyBRL(item.valorUltimaCompra)}
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums whitespace-nowrap">
                        <div className={status.colorClass}>{status.daysLabel}</div>
                        {status.attentionLabel && (
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {status.attentionLabel}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Paginação */}
        {lastPurchases && lastPurchases.totalPages > 1 && (
          <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 text-xs">
            <button
              type="button"
              disabled={lastPurchases.page <= 1 || lastLoading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 inline-flex items-center gap-1 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" /> Anterior
            </button>
            <span className="tabular-nums text-slate-600 dark:text-slate-400">
              Página {lastPurchases.page} de {lastPurchases.totalPages}
            </span>
            <button
              type="button"
              disabled={lastPurchases.page >= lastPurchases.totalPages || lastLoading}
              onClick={() => setPage((p) => p + 1)}
              className="h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 inline-flex items-center gap-1 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
            >
              Próxima <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </section>

      {/* Regras Comerciais */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100 mb-2.5">
          <Info className="w-4 h-4 text-blue-600" />
          <span>Critérios comerciais de cálculo</span>
        </div>
        <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-400 list-disc pl-5">
          {(overview?.metodologia || []).map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </section>

      <CustomerHistoryDrawer
        clienteId={selectedClienteId}
        billingStatuses={filters.billingStatuses}
        timezone={timezone}
        onClose={() => setSelectedClienteId(null)}
      />
    </div>
  );
}
