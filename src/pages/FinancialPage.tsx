import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CreditCard,
  DollarSign,
  LayoutDashboard,
  ShieldAlert,
  TrendingUp,
} from 'lucide-react';
import { financialApi } from '../services/financialApiClient';
import type { AppPermissions, CatalogosMeta } from '../types/erp';
import type { FinancialKpis } from '../types/financial';
import { getDateInputValue, getMonthStartInputValue } from '../utils/formatters';
import { FinancialOverviewTab } from '../components/financial/OverviewTab';
import { FinancialReceivablesTab } from '../components/financial/ReceivablesTab';
import { FinancialPayablesTab } from '../components/financial/PayablesTab';
import { FinancialCashFlowTab } from '../components/financial/CashFlowTab';
import { FinancialDelinquencyTab } from '../components/financial/DelinquencyTab';
import { FinancialSuppliersTab } from '../components/financial/SuppliersTab';
import { FinancialErrorBoundary } from '../components/financial/FinancialStateFeedback';

export type FinancialTabId =
  | 'overview'
  | 'receivable'
  | 'payable'
  | 'cashflow'
  | 'delinquency'
  | 'suppliers';

interface FinancialPageProps {
  permissions: AppPermissions;
  catalogs: CatalogosMeta | null;
  timezone?: string;
}

export const FinancialPage: React.FC<FinancialPageProps> = ({
  permissions,
  catalogs,
  timezone = 'America/Sao_Paulo',
}) => {
  const allowedTabs = useMemo(() => {
    const all: Array<{
      id: FinancialTabId;
      label: string;
      icon: typeof LayoutDashboard;
      allowed: boolean;
    }> = [
      { id: 'overview', label: 'Visão Geral', icon: LayoutDashboard, allowed: permissions.financialOverview },
      { id: 'receivable', label: 'Contas a Receber', icon: DollarSign, allowed: permissions.financialReceivable },
      { id: 'payable', label: 'Contas a Pagar', icon: CreditCard, allowed: permissions.financialPayable },
      { id: 'cashflow', label: 'Fluxo de Caixa', icon: TrendingUp, allowed: permissions.financialCashFlow },
      { id: 'delinquency', label: 'Clientes Inadimplentes', icon: AlertTriangle, allowed: permissions.financialDelinquency },
      { id: 'suppliers', label: 'Fornecedores em Aberto', icon: Building2, allowed: permissions.financialSuppliers },
    ];
    return all.filter((t) => t.allowed);
  }, [permissions]);

  const [activeTab, setActiveTab] = useState<FinancialTabId>(() => allowedTabs[0]?.id || 'overview');
  const [overviewFilters, setOverviewFilters] = useState<{
    lojaId?: number;
    startDate?: string;
    endDate?: string;
  }>(() => ({
    startDate: getMonthStartInputValue(),
    endDate: getDateInputValue(0),
  }));

  const [kpis, setKpis] = useState<FinancialKpis | null>(null);
  const [kpiLoading, setKpiLoading] = useState(false);
  const [kpiError, setKpiError] = useState<unknown>(null);

  useEffect(() => {
    if (allowedTabs.length > 0 && !allowedTabs.some((t) => t.id === activeTab)) {
      setActiveTab(allowedTabs[0].id);
    }
  }, [allowedTabs, activeTab]);

  const loadKpis = useCallback(async () => {
    if (!permissions.financialOverview) return;
    setKpiLoading(true);
    setKpiError(null);
    try {
      const res = await financialApi.getKpis(overviewFilters);
      setKpis(res);
    } catch (err) {
      setKpiError(err);
    } finally {
      setKpiLoading(false);
    }
  }, [permissions.financialOverview, overviewFilters]);

  useEffect(() => {
    if (permissions.financialOverview && activeTab === 'overview') {
      void loadKpis();
    }
  }, [permissions.financialOverview, activeTab, loadKpis]);

  const lojas = catalogs?.lojas || [];

  if (allowedTabs.length === 0) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center space-y-2">
        <ShieldAlert className="w-8 h-8 text-rose-500 mx-auto" />
        <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
          Acesso financeiro não habilitado
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Seu perfil do ControPlan não possui permissão para visualizar as telas deste módulo.
        </p>
      </div>
    );
  }

  return (
    <FinancialErrorBoundary
      onReset={() => {
        if (permissions.financialOverview) void loadKpis();
      }}
    >
      <div className="space-y-6">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-slate-100 tracking-tight">
              Gestão Financeira
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
              Módulo financeiro integrado em modo somente leitura aos dados do ControPlan.
            </p>
          </div>

          <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800/80 p-1 rounded-xl overflow-x-auto">
            {allowedTabs.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-white dark:bg-slate-950 text-blue-600 dark:text-blue-400 shadow-sm'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          {activeTab === 'overview' && permissions.financialOverview && (
            <FinancialOverviewTab
              kpis={kpis}
              loading={kpiLoading}
              error={kpiError}
              filters={overviewFilters}
              lojas={lojas}
              allowedTabIds={allowedTabs.map((t) => t.id)}
              onChangeFilters={setOverviewFilters}
              onResetFilters={() =>
                setOverviewFilters({
                  lojaId: undefined,
                  startDate: getMonthStartInputValue(),
                  endDate: getDateInputValue(0),
                })
              }
              onRetry={() => void loadKpis()}
              onNavigate={(tab) => {
                if (allowedTabs.some((t) => t.id === tab)) {
                  setActiveTab(tab as FinancialTabId);
                }
              }}
            />
          )}

          {activeTab === 'receivable' && permissions.financialReceivable && (
            <FinancialReceivablesTab lojas={lojas} timezone={timezone} />
          )}

          {activeTab === 'payable' && permissions.financialPayable && (
            <FinancialPayablesTab lojas={lojas} timezone={timezone} />
          )}

          {activeTab === 'cashflow' && permissions.financialCashFlow && (
            <FinancialCashFlowTab lojas={lojas} timezone={timezone} />
          )}

          {activeTab === 'delinquency' && permissions.financialDelinquency && (
            <FinancialDelinquencyTab lojas={lojas} />
          )}

          {activeTab === 'suppliers' && permissions.financialSuppliers && (
            <FinancialSuppliersTab lojas={lojas} />
          )}
        </div>
      </div>
    </FinancialErrorBoundary>
  );
};
