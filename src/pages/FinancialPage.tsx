import React, { useState, useEffect } from 'react';
import { LayoutDashboard, DollarSign, CreditCard, TrendingUp, AlertTriangle, Building2 } from 'lucide-react';
import { financialApi } from '../services/financialApiClient.ts';
import type { FinancialKpis } from '../types/financial.ts';
import { FinancialOverviewTab } from '../components/financial/OverviewTab.tsx';
import { FinancialReceivablesTab } from '../components/financial/ReceivablesTab.tsx';
import { FinancialPayablesTab } from '../components/financial/PayablesTab.tsx';
import { FinancialCashFlowTab } from '../components/financial/CashFlowTab.tsx';
import { FinancialDelinquencyTab } from '../components/financial/DelinquencyTab.tsx';
import { FinancialSuppliersTab } from '../components/financial/SuppliersTab.tsx';

export const FinancialPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'overview' | 'receivable' | 'payable' | 'cashflow' | 'delinquency' | 'suppliers'>('overview');
  const [kpis, setKpis] = useState<FinancialKpis | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadKpis = async () => {
      try {
        const res = await financialApi.getKpis();
        setKpis(res);
      } catch (err) {
        console.error('Erro ao carregar KPIs financeiros:', err);
      } finally {
        setLoading(false);
      }
    };
    loadKpis();
  }, []);

  const tabs = [
    { id: 'overview', label: 'Visão Geral', icon: LayoutDashboard },
    { id: 'receivable', label: 'Contas a Receber', icon: DollarSign },
    { id: 'payable', label: 'Contas a Pagar', icon: CreditCard },
    { id: 'cashflow', label: 'Fluxo de Caixa', icon: TrendingUp },
    { id: 'delinquency', label: 'Clientes Inadimplentes', icon: AlertTriangle },
    { id: 'suppliers', label: 'Fornecedores em Aberto', icon: Building2 },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">Gestão Financeira</h1>
          <p className="text-sm text-slate-500 mt-1">
            Módulo financeiro integrado aos dados do ControPlan.
          </p>
        </div>

        <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl overflow-x-auto">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition whitespace-nowrap ${
                  active ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Icon className="w-4 h-4" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      <div>
        {activeTab === 'overview' && <FinancialOverviewTab kpis={kpis} loading={loading} onNavigate={(t) => setActiveTab(t as any)} />}
        {activeTab === 'receivable' && <FinancialReceivablesTab />}
        {activeTab === 'payable' && <FinancialPayablesTab />}
        {activeTab === 'cashflow' && <FinancialCashFlowTab />}
        {activeTab === 'delinquency' && <FinancialDelinquencyTab />}
        {activeTab === 'suppliers' && <FinancialSuppliersTab />}
      </div>
    </div>
  );
};
