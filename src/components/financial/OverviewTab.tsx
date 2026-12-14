import React from 'react';
import {
  TrendingUp,
  TrendingDown,
  DollarSign,
  AlertTriangle,
  FileText,
  CreditCard,
  ArrowUpRight,
  ArrowDownRight,
  Clock,
  ShieldAlert,
} from 'lucide-react';
import type { FinancialKpis } from '../../types/financial.ts';

interface OverviewTabProps {
  kpis: FinancialKpis | null;
  loading: boolean;
  onNavigate: (tab: string) => void;
}

export const FinancialOverviewTab: React.FC<OverviewTabProps> = ({ kpis, loading, onNavigate }) => {
  const formatCurrency = (val: number) =>
    new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val || 0);

  if (loading && !kpis) {
    return (
      <div className="p-12 text-center text-slate-500 font-medium">
        Carregando visão geral financeira...
      </div>
    );
  }

  const kpiCards = [
    {
      title: 'Contas a Receber (Em Aberto)',
      value: formatCurrency(kpis?.totalReceivableOpen || 0),
      subtext: `Vencidos: ${formatCurrency(kpis?.totalReceivableOverdue || 0)}`,
      icon: DollarSign,
      color: 'bg-emerald-50 text-emerald-600 border-emerald-100',
      tab: 'receivable',
    },
    {
      title: 'Contas a Pagar (Em Aberto)',
      value: formatCurrency(kpis?.totalPayableOpen || 0),
      subtext: `Vencidos: ${formatCurrency(kpis?.totalPayableOverdue || 0)}`,
      icon: CreditCard,
      color: 'bg-amber-50 text-amber-600 border-amber-100',
      tab: 'payable',
    },
    {
      title: 'Entradas Realizadas (Mês)',
      value: formatCurrency(kpis?.realizedInflowMonth || 0),
      subtext: 'Liquidadas no período atual',
      icon: TrendingUp,
      color: 'bg-blue-50 text-blue-600 border-blue-100',
      tab: 'cashflow',
    },
    {
      title: 'Saídas Realizadas (Mês)',
      value: formatCurrency(kpis?.realizedOutflowMonth || 0),
      subtext: 'Baixadas no período atual',
      icon: TrendingDown,
      color: 'bg-rose-50 text-rose-600 border-rose-100',
      tab: 'cashflow',
    },
    {
      title: 'Saldo Consolidado (Caixa & Bancos)',
      value: formatCurrency(kpis?.cashAndBankBalance || 0),
      subtext: 'Contas ativas integradas',
      icon: FileText,
      color: 'bg-indigo-50 text-indigo-600 border-indigo-100',
      tab: 'cashflow',
    },
    {
      title: 'Clientes Inadimplentes',
      value: `${kpis?.delinquentClientsCount || 0} clientes`,
      subtext: 'Com títulos em atraso',
      icon: AlertTriangle,
      color: 'bg-red-50 text-red-600 border-red-100',
      tab: 'delinquency',
    },
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {kpiCards.map((card, idx) => {
          const Icon = card.icon;
          return (
            <div
              key={idx}
              onClick={() => onNavigate(card.tab)}
              className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm hover:shadow-md transition cursor-pointer flex flex-col justify-between"
            >
              <div className="flex items-center justify-between mb-4">
                <span className="text-sm font-semibold text-slate-600">{card.title}</span>
                <div className={`p-3 rounded-xl border ${card.color}`}>
                  <Icon className="w-5 h-5" />
                </div>
              </div>
              <div>
                <div className="text-2xl font-bold text-slate-900 tracking-tight">{card.value}</div>
                <div className="text-xs font-medium text-slate-500 mt-1">{card.subtext}</div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
        <h3 className="text-lg font-bold text-slate-900 mb-2">Resumo Executivo da Gestão Financeira</h3>
        <p className="text-sm text-slate-600 leading-relaxed">
          Este módulo apresenta em tempo real as informações extraídas diretamente do banco de dados do ControPlan.
          Todas as movimentações respeitam rigorosamente a separação entre valores realizados (baixas e liquidações)
          e projeções de títulos a vencer. Utilize os menus acima para navegar detalhadamente entre Contas a Pagar,
          Contas a Receber, Fluxo de Caixa, Inadimplência e Fornecedores.
        </p>
      </div>
    </div>
  );
};
