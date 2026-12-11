import { useEffect, useState } from 'react';
import { Info, Minus, TrendingDown, TrendingUp } from 'lucide-react';
import {
  AvgTicketEvolutionChart,
  MarketplaceShareChart,
  MonthlyRevenueByStoreChart,
  OrderCountEvolutionChart,
  PeriodComparisonEvolutionChart,
  SellerSalesChart,
  StatusDistributionChart,
  StoreComparisonChart,
} from '../components/charts/ErpCharts';
import { GlobalAnalyticsFilters } from '../components/filters/GlobalAnalyticsFilters';
import { apiClient } from '../services/apiClient';
import type {
  AnalyticsFilters,
  CatalogosMeta,
  OrderFilters,
  SalesDashboardResponse,
} from '../types/erp';
import { formatCurrencyBRL, formatNumberBR } from '../utils/formatters';

interface DashboardPageProps {
  filters: AnalyticsFilters;
  catalogs: CatalogosMeta | null;
  defaultBillingStatuses: string[];
  isAdmin: boolean;
  onFiltersChange: (next: AnalyticsFilters) => void;
  onResetFilters: () => void;
  onSaveDefaultBillingStatuses: (codes: string[]) => Promise<void>;
  onOpenOrdersWithFilter: (filters: Partial<OrderFilters>) => void;
}

const GRANULARITY_LABELS: Record<string, string> = {
  day: 'Diária',
  week: 'Semanal',
  month: 'Mensal',
  year: 'Anual',
};

export function DashboardPage({
  filters,
  catalogs,
  defaultBillingStatuses,
  isAdmin,
  onFiltersChange,
  onResetFilters,
  onSaveDefaultBillingStatuses,
  onOpenOrdersWithFilter,
}: DashboardPageProps) {
  const [data, setData] = useState<SalesDashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function loadSales(activeFilters: AnalyticsFilters) {
    setLoading(true);
    setError(null);
    try {
      const res = await apiClient.getSalesDashboardAnalytics(activeFilters);
      setData(res);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Não foi possível carregar o Dashboard de Vendas.',
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadSales(filters);
  }, [filters, defaultBillingStatuses]);

  const resumo = data?.resumo;
  const pct = resumo?.variacaoFaturamentoPct ?? null;
  const DeltaIcon = pct !== null && pct > 0 ? TrendingUp : pct !== null && pct < 0 ? TrendingDown : Minus;
  const deltaColor =
    pct !== null && pct > 0
      ? 'text-emerald-700 dark:text-emerald-400'
      : pct !== null && pct < 0
        ? 'text-red-600 dark:text-red-400'
        : 'text-slate-500 dark:text-slate-400';

  const summaryCards = [
    {
      label: 'Faturamento Efetivo',
      value: resumo ? formatCurrencyBRL(resumo.faturamentoAtual) : '—',
      extra:
        pct !== null && resumo?.faturamentoAnterior !== null ? (
          <span className={`inline-flex items-center gap-1 text-[11px] font-medium tabular-nums ${deltaColor}`}>
            <DeltaIcon className="w-3 h-3" />
            {pct > 0 ? `+${formatNumberBR(pct, 1)}%` : `${formatNumberBR(pct, 1)}%`} vs. anterior
          </span>
        ) : (
          <span className="text-[11px] text-slate-400">Critério L1: {(data?.activeBillingStatusesLoja1 || defaultBillingStatuses).join(', ')}</span>
        ),
      preset: {},
    },
    {
      label: 'Pedidos Faturados',
      value: resumo ? formatNumberBR(resumo.pedidosFaturados, 0) : '—',
      extra: (
        <span className="text-[11px] text-slate-500 dark:text-slate-400">
          Clique para listar pedidos
        </span>
      ),
      preset: {},
    },
    {
      label: 'Pedidos Em Aberto',
      value: resumo ? formatNumberBR(resumo.pedidosEmAberto, 0) : '—',
      extra: (
        <span className="text-[11px] text-amber-700 dark:text-amber-400">
          Válidos fora do critério L1
        </span>
      ),
      preset: { situacao: 'confirmado' as const },
    },
    {
      label: 'Pedidos Cancelados',
      value: resumo ? formatNumberBR(resumo.pedidosCancelados, 0) : '—',
      extra: (
        <span className="text-[11px] text-red-600 dark:text-red-400">
          Excluídos do faturamento
        </span>
      ),
      preset: { situacao: 'cancelado' as const },
    },
    {
      label: 'Unidades Vendidas',
      value: resumo ? formatNumberBR(resumo.unidadesVendidas, 0) : '—',
      extra: (
        <span className="text-[11px] text-slate-500 dark:text-slate-400">
          Soma real das quantidades vendidas
        </span>
      ),
      preset: {},
    },
    {
      label: 'Ticket Médio',
      value: resumo ? formatCurrencyBRL(resumo.ticketMedio) : '—',
      extra: (
        <span className="text-[11px] text-slate-500 dark:text-slate-400">
          Faturamento / ped. faturados
        </span>
      ),
      preset: {},
    },
  ];

  const granLabel = GRANULARITY_LABELS[data?.granularity || filters.granularity || 'day'] || 'Diária';

  return (
    <div className="space-y-6">
      <GlobalAnalyticsFilters
        filters={filters}
        catalogs={catalogs}
        defaultBillingStatuses={defaultBillingStatuses}
        loading={loading}
        showGranularity={true}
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

      {/* Barra resumo de KPIs */}
      <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {summaryCards.map((card) => (
          <button
            key={card.label}
            type="button"
            onClick={() =>
              onOpenOrdersWithFilter({
                dataInicio: filters.dataInicio,
                dataFim: filters.dataFim,
                lojaId: filters.lojaId,
                vendedorId: filters.vendedorId,
                ...card.preset,
              })
            }
            className="text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-slate-400 dark:hover:border-slate-600 rounded-xl p-4 transition-colors cursor-pointer"
          >
            <div className="text-xs text-slate-500 dark:text-slate-400 truncate">{card.label}</div>
            <div className="mt-1.5 text-xl font-bold text-slate-900 dark:text-slate-100 tabular-nums truncate">
              {loading ? '...' : card.value}
            </div>
            <div className="mt-1 truncate">{card.extra}</div>
          </button>
        ))}
      </section>

      {/* Grade de Gráficos do Dashboard de Vendas */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Evolução do Faturamento (Visão {granLabel}) — Atual vs. Período Anterior
            </h2>
            {data?.period.comparacaoDisponivel && (
              <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                Atual: {data.period.dataInicio} a {data.period.dataFim} · Anterior: {data.period.prevDataInicio} a {data.period.prevDataFim}
              </span>
            )}
          </div>
          <PeriodComparisonEvolutionChart
            data={data?.serieTemporal || []}
            comparacaoDisponivel={Boolean(data?.period.comparacaoDisponivel)}
          />
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">
            Evolução de Pedidos ({granLabel}): Faturados × Em Aberto
          </h2>
          <OrderCountEvolutionChart data={data?.serieTemporal || []} />
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">
            Evolução do Ticket Médio ({granLabel})
          </h2>
          <AvgTicketEvolutionChart data={data?.serieTemporal || []} />
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">
            Faturamento Mensal por Loja (Alternativa × OPD)
          </h2>
          <MonthlyRevenueByStoreChart data={data?.evolucaoMensalLojas || []} />
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">
            Comparativo entre Lojas (Participação)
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
            Distribuição Operacional por Situação
          </h2>
          <StatusDistributionChart data={data?.distribuicaoSituacao || []} />
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">
            Ranking de Vendedores (Faturado)
          </h2>
          <SellerSalesChart
            data={(data?.vendasPorVendedor || []).map((v) => ({
              vendedorId: v.vendedorId,
              vendedorNome: v.vendedorNome,
              quantidade: v.pedidosFaturados,
              valorTotal: v.faturamento,
            }))}
          />
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 lg:col-span-2">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">
            Participação por Canal (Marketplace vs. Venda Direta)
          </h2>
          <MarketplaceShareChart data={data?.participacaoMarketplace || []} />
        </div>
      </section>

      {/* Metodologia */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100 mb-2.5">
          <Info className="w-4 h-4 text-blue-600" />
          <span>Metodologia de Consolidação e Critérios Analíticos</span>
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
