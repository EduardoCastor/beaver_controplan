import { useEffect, useState } from 'react';
import { RefreshCw, Info } from 'lucide-react';
import { apiClient } from '../services/apiClient';
import type { CatalogosMeta, DashboardMetrics, OrderFilters } from '../types/erp';
import {
  formatCurrencyBRL,
  formatNumberBR,
  getDateInputValue,
  getMonthStartInputValue,
} from '../utils/formatters';
import {
  DailyOrdersChart,
  MarketplaceShareChart,
  MonthlyOrdersChart,
  RevenueEvolutionChart,
  SellerSalesChart,
  StatusDistributionChart,
  StoreComparisonChart,
} from '../components/charts/ErpCharts';

interface DashboardPageProps {
  catalogs: CatalogosMeta | null;
  onOpenOrdersWithFilter: (filters: Partial<OrderFilters>) => void;
}

export function DashboardPage({ catalogs, onOpenOrdersWithFilter }: DashboardPageProps) {
  const [filters, setFilters] = useState<OrderFilters>({
    dataInicio: getDateInputValue(-30),
    dataFim: getDateInputValue(0),
    lojaId: 'todas',
    situacao: 'todas',
  });
  const [metrics, setMetrics] = useState<DashboardMetrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function loadMetrics(activeFilters: OrderFilters) {
    setLoading(true);
    setError(null);
    try {
      const data = await apiClient.getDashboardMetrics(activeFilters);
      setMetrics(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível carregar os indicadores.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadMetrics(filters);
  }, []);

  function applyQuickPeriod(preset: 'hoje' | '7d' | '30d' | 'mes' | 'todos') {
    const next = { ...filters };
    if (preset === 'hoje') {
      next.dataInicio = getDateInputValue(0);
      next.dataFim = getDateInputValue(0);
    } else if (preset === '7d') {
      next.dataInicio = getDateInputValue(-7);
      next.dataFim = getDateInputValue(0);
    } else if (preset === '30d') {
      next.dataInicio = getDateInputValue(-30);
      next.dataFim = getDateInputValue(0);
    } else if (preset === 'mes') {
      next.dataInicio = getMonthStartInputValue();
      next.dataFim = getDateInputValue(0);
    } else {
      next.dataInicio = undefined;
      next.dataFim = undefined;
    }
    setFilters(next);
    void loadMetrics(next);
  }

  const kpis = metrics?.kpis;

  const kpiCards = [
    { label: 'Total de Pedidos', value: kpis ? formatNumberBR(kpis.totalPedidos, 0) : '—', filter: {} },
    { label: 'Loja 1 · ALTERNATIVA', value: kpis ? formatNumberBR(kpis.pedidosLoja1, 0) : '—', filter: { lojaId: 1 as const } },
    { label: 'Loja 2 · OPD', value: kpis ? formatNumberBR(kpis.pedidosLoja2, 0) : '—', filter: { lojaId: 2 as const } },
    { label: 'Valor Total Válido', value: kpis ? formatCurrencyBRL(kpis.valorTotal) : '—', filter: {} },
    { label: 'Ticket Médio', value: kpis ? formatCurrencyBRL(kpis.ticketMedio) : '—', filter: {} },
    { label: 'Pedidos Pendentes', value: kpis ? formatNumberBR(kpis.pendentes, 0) : '—', filter: { situacao: 'aguardando_confirmacao' as const } },
    { label: 'Pedidos Confirmados', value: kpis ? formatNumberBR(kpis.confirmados, 0) : '—', filter: { situacao: 'confirmado' as const } },
    { label: 'Pedidos Cancelados', value: kpis ? formatNumberBR(kpis.cancelados, 0) : '—', filter: { situacao: 'cancelado' as const } },
    { label: 'Pedidos Marketplace', value: kpis ? formatNumberBR(kpis.marketplace, 0) : '—', filter: { marketplace: 'sim' as const } },
    { label: 'Pedidos Faturados', value: kpis ? formatNumberBR(kpis.faturados, 0) : '—', filter: { comNotaFiscal: 'sim' as const } },
  ];

  return (
    <div className="space-y-6">
      {/* Barra de filtros do Dashboard */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Data Inicial
            </label>
            <input
              type="date"
              value={filters.dataInicio || ''}
              onChange={(e) => setFilters((f) => ({ ...f, dataInicio: e.target.value || undefined }))}
              className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Data Final
            </label>
            <input
              type="date"
              value={filters.dataFim || ''}
              onChange={(e) => setFilters((f) => ({ ...f, dataFim: e.target.value || undefined }))}
              className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Loja
            </label>
            <select
              value={String(filters.lojaId || 'todas')}
              onChange={(e) =>
                setFilters((f) => ({
                  ...f,
                  lojaId: e.target.value === 'todas' ? 'todas' : Number(e.target.value),
                }))
              }
              className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
            >
              <option value="todas">Todas as lojas</option>
              {(catalogs?.lojas || []).map((l) => (
                <option key={l.lojaId} value={l.lojaId}>
                  Loja {l.lojaId} · {l.nomeExibicao}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Situação
            </label>
            <select
              value={filters.situacao || 'todas'}
              onChange={(e) =>
                setFilters((f) => ({
                  ...f,
                  situacao: e.target.value as OrderFilters['situacao'],
                }))
              }
              className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
            >
              <option value="todas">Todas as situações</option>
              <option value="aguardando_confirmacao">Aguardando confirmação</option>
              <option value="aguardando_pagamento">Aguardando pagamento</option>
              <option value="confirmado">Confirmado</option>
              <option value="faturado">Faturado</option>
              <option value="cancelado">Cancelado</option>
              <option value="devolvido">Devolvido</option>
              <option value="outros">Outros</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 ml-auto">
            <button
              type="button"
              onClick={() => applyQuickPeriod('hoje')}
              className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
            >
              Hoje
            </button>
            <button
              type="button"
              onClick={() => applyQuickPeriod('7d')}
              className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
            >
              7 dias
            </button>
            <button
              type="button"
              onClick={() => applyQuickPeriod('30d')}
              className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
            >
              30 dias
            </button>
            <button
              type="button"
              onClick={() => applyQuickPeriod('mes')}
              className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
            >
              Mês atual
            </button>
            <button
              type="button"
              onClick={() => applyQuickPeriod('todos')}
              className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
            >
              Todo histórico
            </button>
            <button
              type="button"
              onClick={() => void loadMetrics(filters)}
              disabled={loading}
              className="h-9 px-3.5 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Atualizar
            </button>
          </div>
        </div>
      </section>

      {error && (
        <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {/* Grade dos 10 Indicadores Comerciais */}
      <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {kpiCards.map((card) => (
          <button
            key={card.label}
            type="button"
            onClick={() =>
              onOpenOrdersWithFilter({
                dataInicio: filters.dataInicio,
                dataFim: filters.dataFim,
                lojaId: filters.lojaId,
                ...card.filter,
              })
            }
            className="text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-slate-400 dark:hover:border-slate-600 rounded-xl p-4 transition-colors cursor-pointer"
          >
            <div className="text-xs text-slate-500 dark:text-slate-400 truncate">{card.label}</div>
            <div className="mt-1.5 text-xl font-bold text-slate-900 dark:text-slate-100 tabular-nums truncate">
              {loading ? '...' : card.value}
            </div>
          </button>
        ))}
      </section>

      {/* 7 Gráficos */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">
            Pedidos por Dia
          </h2>
          <DailyOrdersChart data={metrics?.pedidosPorDia || []} />
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">
            Pedidos por Mês (Alternativa x OPD)
          </h2>
          <MonthlyOrdersChart data={metrics?.pedidosPorMes || []} />
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 lg:col-span-2">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">
            Evolução dos Valores Vendidos (R$)
          </h2>
          <RevenueEvolutionChart data={metrics?.evolucaoValores || []} />
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">
            Comparativo entre Lojas
          </h2>
          <StoreComparisonChart data={metrics?.comparativoLojas || []} />
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">
            Distribuição por Situação
          </h2>
          <StatusDistributionChart data={metrics?.distribuicaoSituacao || []} />
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">
            Vendas por Vendedor (Top 8)
          </h2>
          <SellerSalesChart data={metrics?.vendasPorVendedor || []} />
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">
            Participação de Marketplace (DetalheSite)
          </h2>
          <MarketplaceShareChart data={metrics?.participacaoMarketplace || []} />
        </div>
      </section>

      {/* Metodologia explícita anti-duplicidade */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100 mb-2.5">
          <Info className="w-4 h-4 text-blue-600" />
          <span>Metodologia de Consolidação e Prevenção de Duplicidade</span>
        </div>
        <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-400 list-disc pl-5">
          {(metrics?.metodologia || []).map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </section>
    </div>
  );
}
