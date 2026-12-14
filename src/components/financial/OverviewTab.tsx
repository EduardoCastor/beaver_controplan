import React from 'react';
import {
  AlertTriangle,
  Building2,
  CreditCard,
  DollarSign,
  Landmark,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import type { StoreConfig } from '../../types/erp';
import type { FinancialKpis } from '../../types/financial';
import { formatCurrencyBRL } from '../../utils/formatters';
import { OverviewComparisonChart, OverviewStoreBreakdownChart } from './FinancialCharts';
import { FinancialPeriodBar } from './FinancialPeriodBar';
import { FinancialErrorState, FinancialUnconfiguredNotice } from './FinancialStateFeedback';

interface OverviewTabProps {
  kpis: FinancialKpis | null;
  loading: boolean;
  error: unknown;
  filters: {
    lojaId?: number;
    startDate?: string;
    endDate?: string;
  };
  lojas: StoreConfig[];
  allowedTabIds: string[];
  onChangeFilters: (next: { lojaId?: number; startDate?: string; endDate?: string }) => void;
  onResetFilters: () => void;
  onRetry: () => void;
  onNavigate: (tab: string) => void;
}

export const FinancialOverviewTab: React.FC<OverviewTabProps> = ({
  kpis,
  loading,
  error,
  filters,
  lojas,
  allowedTabIds,
  onChangeFilters,
  onResetFilters,
  onRetry,
  onNavigate,
}) => {
  const canNavigate = (tab: string) => allowedTabIds.includes(tab);

  const kpiCards = [
    {
      title: 'Contas a Receber (Em Aberto)',
      value: formatCurrencyBRL(kpis?.totalReceivableOpen || 0),
      subtext: `A vencer: ${formatCurrencyBRL(kpis?.totalReceivableUpcoming || 0)} · Vencido: ${formatCurrencyBRL(kpis?.totalReceivableOverdue || 0)}`,
      icon: DollarSign,
      color: 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 border-emerald-200 dark:border-emerald-900',
      tab: 'receivable',
    },
    {
      title: 'Contas a Receber Vencido',
      value: formatCurrencyBRL(kpis?.totalReceivableOverdue || 0),
      subtext: `${kpis?.delinquentClientsCount || 0} cliente(s) com títulos vencidos`,
      icon: AlertTriangle,
      color: 'bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 border-rose-200 dark:border-rose-900',
      tab: 'delinquency',
    },
    {
      title: 'Contas a Pagar (Em Aberto)',
      value: formatCurrencyBRL(kpis?.totalPayableOpen || 0),
      subtext: `A vencer: ${formatCurrencyBRL(kpis?.totalPayableUpcoming || 0)} · Vencido: ${formatCurrencyBRL(kpis?.totalPayableOverdue || 0)}`,
      icon: CreditCard,
      color: 'bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 border-amber-200 dark:border-amber-900',
      tab: 'payable',
    },
    {
      title: 'Contas a Pagar Vencido',
      value: formatCurrencyBRL(kpis?.totalPayableOverdue || 0),
      subtext: `${kpis?.openSuppliersCount || 0} fornecedor(es) com saldo em aberto`,
      icon: Building2,
      color: 'bg-red-50 dark:bg-red-950/50 text-red-600 dark:text-red-400 border-red-200 dark:border-red-900',
      tab: 'suppliers',
    },
    {
      title: 'Entradas Realizadas (Período)',
      value: formatCurrencyBRL(kpis?.realizedInflowMonth || 0),
      subtext: 'Baixas de recebimentos por data de pagamento',
      icon: TrendingUp,
      color: 'bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 border-blue-200 dark:border-blue-900',
      tab: 'cashflow',
    },
    {
      title: 'Saídas Realizadas (Período)',
      value: formatCurrencyBRL(kpis?.realizedOutflowMonth || 0),
      subtext: 'Baixas de pagamentos por data de pagamento',
      icon: TrendingDown,
      color: 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700',
      tab: 'cashflow',
    },
    {
      title: 'Saldo Consolidado (Caixa & Bancos)',
      value: formatCurrencyBRL(kpis?.cashAndBankBalance || 0),
      subtext: 'Contas bancárias e caixas ativos integrados',
      icon: Landmark,
      color: 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 border-indigo-200 dark:border-indigo-900',
      tab: 'cashflow',
    },
    {
      title: 'Fornecedores com Pendências',
      value: `${kpis?.openSuppliersCount || 0} fornecedor(es)`,
      subtext: `Total em aberto: ${formatCurrencyBRL(kpis?.totalPayableOpen || 0)}`,
      icon: Building2,
      color: 'bg-orange-50 dark:bg-orange-950/50 text-orange-600 dark:text-orange-400 border-orange-200 dark:border-orange-900',
      tab: 'suppliers',
    },
  ];

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-2">
        <div className="text-xs text-slate-500 dark:text-slate-400">
          O período abaixo filtra as entradas e saídas realizadas (por data de pagamento); saldos em aberto, vencidos e caixa/bancos refletem a posição atual da(s) loja(s) selecionada(s).
        </div>
        <FinancialPeriodBar
          startDate={filters.startDate}
          endDate={filters.endDate}
          lojaId={filters.lojaId}
          lojas={lojas}
          onChangeDates={(d) => onChangeFilters({ ...filters, ...d })}
          onChangeLojaId={(lojaId) => onChangeFilters({ ...filters, lojaId })}
          onClearAll={onResetFilters}
        />
      </div>

      {kpis && !kpis.sqlServerConfigured && <FinancialUnconfiguredNotice message={kpis.message} />}

      {Boolean(error) && <FinancialErrorState error={error} onRetry={onRetry} />}

      {loading && !kpis ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-12 text-center text-sm text-slate-500 dark:text-slate-400 font-medium">
          Carregando visão geral financeira...
        </div>
      ) : !error ? (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            {kpiCards.map((card) => {
              const Icon = card.icon;
              const clickable = canNavigate(card.tab);
              return (
                <button
                  key={card.title}
                  type="button"
                  disabled={!clickable}
                  onClick={() => clickable && onNavigate(card.tab)}
                  className={`text-left bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col justify-between transition ${
                    clickable ? 'hover:shadow-md hover:border-blue-300 dark:hover:border-blue-700 cursor-pointer' : 'cursor-default'
                  }`}
                >
                  <div className="flex items-center justify-between gap-3 mb-3">
                    <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">{card.title}</span>
                    <div className={`p-2.5 rounded-xl border ${card.color}`}>
                      <Icon className="w-4 h-4" />
                    </div>
                  </div>
                  <div>
                    <div className="text-xl font-bold text-slate-900 dark:text-slate-100 tracking-tight tabular-nums">
                      {card.value}
                    </div>
                    <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                      {card.subtext}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {kpis && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    Comparativo Financeiro Consolidado
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Carteira aberta e vencida confrontada com realizações do período.
                  </p>
                </div>
                <OverviewComparisonChart kpis={kpis} />
              </div>

              <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    Posição em Aberto por Loja
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Distribuição entre Contas a Receber e Contas a Pagar em aberto por unidade.
                  </p>
                </div>
                <OverviewStoreBreakdownChart stores={kpis.storeBreakdown} />
              </div>
            </div>
          )}
        </>
      ) : null}
    </div>
  );
};
