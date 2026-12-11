import { useEffect, useState } from 'react';
import {
  ArrowRight,
  Info,
  Minus,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import {
  MarketplaceShareChart,
  MonthlyRevenueByStoreChart,
  PeriodComparisonEvolutionChart,
  SellerSalesChart,
  StoreComparisonChart,
} from '../components/charts/ErpCharts';
import { GlobalAnalyticsFilters } from '../components/filters/GlobalAnalyticsFilters';
import { apiClient } from '../services/apiClient';
import type {
  AnalyticsFilters,
  CatalogosMeta,
  KpiComparison,
  OrderFilters,
  OverviewAnalyticsResponse,
} from '../types/erp';
import { formatCurrencyBRL, formatNumberBR } from '../utils/formatters';

interface OverviewPageProps {
  filters: AnalyticsFilters;
  catalogs: CatalogosMeta | null;
  defaultBillingStatuses: string[];
  isAdmin: boolean;
  onFiltersChange: (next: AnalyticsFilters) => void;
  onResetFilters: () => void;
  onSaveDefaultBillingStatuses: (codes: string[]) => Promise<void>;
  onOpenOrdersWithFilter: (filters: Partial<OrderFilters>) => void;
}

function DeltaBadge({ comparison }: { comparison: KpiComparison }) {
  if (comparison.variacaoPercentual === null || comparison.anterior === null) {
    return (
      <span className="text-[11px] text-slate-400 dark:text-slate-500">
        Sem comparação (histórico aberto)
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

export function OverviewPage({
  filters,
  catalogs,
  defaultBillingStatuses,
  isAdmin,
  onFiltersChange,
  onResetFilters,
  onSaveDefaultBillingStatuses,
  onOpenOrdersWithFilter,
}: OverviewPageProps) {
  const [data, setData] = useState<OverviewAnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function loadOverview(activeFilters: AnalyticsFilters) {
    setLoading(true);
    setError(null);
    try {
      const res = await apiClient.getOverviewAnalytics(activeFilters);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível carregar a Visão Geral.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadOverview(filters);
  }, [filters, defaultBillingStatuses]);

  const k = data?.kpis;

  const executiveCards: Array<{
    key: string;
    label: string;
    value: string;
    subtext?: string;
    comparison?: KpiComparison;
    orderPreset: Partial<OrderFilters>;
  }> = [
    {
      key: 'faturamento',
      label: 'Faturamento do Período',
      value: k ? formatCurrencyBRL(k.faturamentoPeriodo.atual) : '—',
      comparison: k?.faturamentoPeriodo,
      subtext:
        k && k.faturamentoPeriodo.anterior !== null
          ? `Anterior: ${formatCurrencyBRL(k.faturamentoPeriodo.anterior)}`
          : undefined,
      orderPreset: {},
    },
    {
      key: 'pedidos_faturados',
      label: 'Pedidos Faturados',
      value: k ? formatNumberBR(k.totalPedidosFaturados.atual, 0) : '—',
      comparison: k?.totalPedidosFaturados,
      subtext:
        k && k.totalPedidosFaturados.anterior !== null
          ? `Anterior: ${formatNumberBR(k.totalPedidosFaturados.anterior, 0)}`
          : undefined,
      orderPreset: {},
    },
    {
      key: 'unidades',
      label: 'Unidades Vendidas',
      value: k ? formatNumberBR(k.quantidadeItensVendidos.atual, 0) : '—',
      comparison: k?.quantidadeItensVendidos,
      subtext:
        k && k.quantidadeItensVendidos.anterior !== null
          ? `Anterior: ${formatNumberBR(k.quantidadeItensVendidos.anterior, 0)}`
          : undefined,
      orderPreset: {},
    },
    {
      key: 'ticket_medio',
      label: 'Ticket Médio (Faturado)',
      value: k ? formatCurrencyBRL(k.ticketMedio.atual) : '—',
      comparison: k?.ticketMedio,
      subtext:
        k && k.ticketMedio.anterior !== null
          ? `Anterior: ${formatCurrencyBRL(k.ticketMedio.anterior)}`
          : undefined,
      orderPreset: {},
    },
    {
      key: 'clientes_ativos',
      label: 'Clientes Ativos',
      value: k ? formatNumberBR(k.clientesAtivos.atual, 0) : '—',
      comparison: k?.clientesAtivos,
      subtext: 'Compradores com pedido faturado',
      orderPreset: {},
    },
    {
      key: 'novos_clientes',
      label: 'Novos Clientes (1ª Compra)',
      value: k ? formatNumberBR(k.novosClientes.atual, 0) : '—',
      comparison: k?.novosClientes,
      subtext: 'Sem compras faturadas antes do período',
      orderPreset: {},
    },
    {
      key: 'clientes_inativos',
      label: `Sem Compras há ${data?.inactiveDaysThreshold || filters.inactiveDays || 30}+ dias`,
      value: k ? formatNumberBR(k.clientesSemComprasRecentes, 0) : '—',
      subtext: 'Clientes ativos cadastrados sem compra recente',
      orderPreset: {},
    },
    {
      key: 'valor_medio_geral',
      label: 'Valor Médio Geral / Pedido',
      value: k ? formatCurrencyBRL(k.valorMedioPorPedidoGeral.atual) : '—',
      comparison: k?.valorMedioPorPedidoGeral,
      subtext: 'Inclui faturados e em aberto válidos',
      orderPreset: {},
    },
  ];

  return (
    <div className="space-y-6">
      <GlobalAnalyticsFilters
        filters={filters}
        catalogs={catalogs}
        defaultBillingStatuses={defaultBillingStatuses}
        loading={loading}
        showInactiveDays={true}
        isAdmin={isAdmin}
        onChangeAndApply={onFiltersChange}
        onSaveDefaultBillingStatuses={onSaveDefaultBillingStatuses}
        onResetFilters={onResetFilters}
      />

      {error && (
        <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {/* Faixa de contexto operacional: Status ativos + Pedidos em aberto fora do faturamento */}
      {data && (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-slate-600 dark:text-slate-300">
            <span>
              Critério Loja 1:{' '}
              <strong className="font-mono text-blue-700 dark:text-blue-400">
                {data.activeBillingStatusesLoja1.length
                  ? data.activeBillingStatusesLoja1.join(', ')
                  : 'Nenhum'}
              </strong>
            </span>
            <span>
              Em aberto / trânsito no recorte:{' '}
              <strong className="tabular-nums text-amber-700 dark:text-amber-400">
                {formatNumberBR(data.kpis.pedidosEmAbertoQtd, 0)} ped. ({formatCurrencyBRL(data.kpis.pedidosEmAbertoValor)})
              </strong>
            </span>
            <span>
              Cancelados:{' '}
              <strong className="tabular-nums text-red-600 dark:text-red-400">
                {formatNumberBR(data.kpis.pedidosCanceladosQtd, 0)}
              </strong>
            </span>
          </div>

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
            className="inline-flex items-center gap-1.5 font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer whitespace-nowrap"
          >
            <span>Explorar pedidos deste período</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </section>
      )}

      {/* 8 Cards Executivos */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {executiveCards.map((card) => (
          <button
            key={card.key}
            type="button"
            onClick={() =>
              onOpenOrdersWithFilter({
                dataInicio: filters.dataInicio,
                dataFim: filters.dataFim,
                lojaId: filters.lojaId,
                vendedorId: filters.vendedorId,
                ...card.orderPreset,
              })
            }
            className="text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-slate-400 dark:hover:border-slate-600 rounded-xl p-4 transition-colors cursor-pointer flex flex-col justify-between gap-2"
          >
            <div>
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
                {card.label}
              </div>
              <div className="mt-1.5 text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums truncate">
                {loading ? '...' : card.value}
              </div>
            </div>
            <div className="space-y-0.5">
              {card.comparison && <DeltaBadge comparison={card.comparison} />}
              {card.subtext && (
                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate tabular-nums">
                  {card.subtext}
                </div>
              )}
            </div>
          </button>
        ))}
      </section>

      {/* Gráficos Executivos */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Faturamento Diário — Período Atual vs. Período Anterior Equivalente
            </h2>
            {data?.period.comparacaoDisponivel && (
              <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                Atual: {data.period.dataInicio} a {data.period.dataFim} · Anterior: {data.period.prevDataInicio} a {data.period.prevDataFim}
              </span>
            )}
          </div>
          <PeriodComparisonEvolutionChart
            data={data?.evolucaoDiaria || []}
            comparacaoDisponivel={Boolean(data?.period.comparacaoDisponivel)}
          />
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">
            Faturamento Mensal por Loja (Alternativa × OPD)
          </h2>
          <MonthlyRevenueByStoreChart data={data?.evolucaoMensal || []} />
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">
            Comparativo entre Lojas (Faturamento Efetivo)
          </h2>
          <StoreComparisonChart
            data={(data?.comparativoLojas || []).map((l) => ({
              lojaId: l.lojaId,
              lojaNome: l.lojaNome,
              quantidade: l.pedidosFaturados,
              valorTotal: l.faturamento,
            }))}
          />
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">
            Top Vendedores no Período (Faturado)
          </h2>
          <SellerSalesChart
            data={(data?.topVendedores || []).map((v) => ({
              vendedorId: v.vendedorId,
              vendedorNome: v.vendedorNome,
              quantidade: v.pedidosFaturados,
              valorTotal: v.faturamento,
            }))}
          />
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">
            Participação por Canal (Marketplace × Venda Direta)
          </h2>
          <MarketplaceShareChart
            data={(data?.participacaoCanal || []).map((c) => ({
              canal: c.canal,
              quantidade: c.pedidos,
              valorTotal: c.faturamento,
            }))}
          />
        </div>
      </section>

      {/* Metodologia */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100 mb-2.5">
          <Info className="w-4 h-4 text-blue-600" />
          <span>Regras Aplicadas de Faturamento e Consolidação</span>
        </div>
        <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-400 list-disc pl-5">
          {(data?.metodologia || []).map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </section>
    </div>
  );
}
