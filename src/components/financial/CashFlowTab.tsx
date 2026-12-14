import React, { useState, useEffect } from 'react';
import { ArrowUpRight, ArrowDownRight, Calendar } from 'lucide-react';
import { financialApi } from '../../services/financialApiClient.ts';
import type { CashFlowTransaction } from '../../types/financial.ts';

export const FinancialCashFlowTab: React.FC = () => {
  const [data, setData] = useState<CashFlowTransaction[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const res = await financialApi.getCashFlow();
        setData(res);
      } catch (err) {
        console.error('Erro ao carregar fluxo de caixa:', err);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  const formatCurrency = (val: number) =>
    new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val || 0);

  const formatDate = (dateStr: string) => {
    const d = new Date(dateStr);
    return isNaN(d.getTime()) ? dateStr : d.toLocaleDateString('pt-BR');
  };

  const totalInflow = data.filter((t) => t.tipo === 'E').reduce((acc, t) => acc + t.valor, 0);
  const totalOutflow = data.filter((t) => t.tipo === 'S').reduce((acc, t) => acc + t.valor, 0);
  const netBalance = totalInflow - totalOutflow;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
          <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">Total Entradas (Realizadas)</div>
          <div className="text-2xl font-bold text-emerald-600">{formatCurrency(totalInflow)}</div>
        </div>
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
          <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">Total Saídas (Realizadas)</div>
          <div className="text-2xl font-bold text-rose-600">{formatCurrency(totalOutflow)}</div>
        </div>
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
          <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">Resultado Líquido do Período</div>
          <div className={`text-2xl font-bold ${netBalance >= 0 ? 'text-blue-600' : 'text-rose-600'}`}>
            {formatCurrency(netBalance)}
          </div>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
          <h3 className="font-bold text-slate-800">Movimentações do Fluxo de Caixa (Excluindo Transferências Internas)</h3>
          <span className="text-xs text-slate-500 font-medium">Últimos lançamentos realizados</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50/50 text-slate-600 text-xs font-bold uppercase tracking-wider border-b border-slate-200">
                <th className="p-4">Data</th>
                <th className="p-4">Tipo</th>
                <th className="p-4">Histórico / Conta</th>
                <th className="p-4">Grupo Contábil</th>
                <th className="p-4 text-right">Valor</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm text-slate-700">
              {loading ? (
                <tr>
                  <td colSpan={5} className="p-8 text-center text-slate-500">
                    Carregando fluxo de caixa...
                  </td>
                </tr>
              ) : data.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-8 text-center text-slate-500">
                    Nenhuma movimentação encontrada.
                  </td>
                </tr>
              ) : (
                data.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/80 transition">
                    <td className="p-4 text-slate-600">{formatDate(item.data)}</td>
                    <td className="p-4">
                      {item.tipo === 'E' ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          <ArrowUpRight className="w-3 h-3" /> Entrada
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200">
                          <ArrowDownRight className="w-3 h-3" /> Saída
                        </span>
                      )}
                    </td>
                    <td className="p-4">
                      <div className="font-medium text-slate-900">{item.historico || 'Sem histórico'}</div>
                      {item.contaDescricao && <div className="text-xs text-slate-500">{item.contaDescricao}</div>}
                    </td>
                    <td className="p-4 text-slate-600 font-medium">{item.grupoNome}</td>
                    <td className={`p-4 text-right font-bold ${item.tipo === 'E' ? 'text-emerald-600' : 'text-rose-600'}`}>
                      {item.tipo === 'E' ? '+' : '-'}{formatCurrency(item.valor)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
