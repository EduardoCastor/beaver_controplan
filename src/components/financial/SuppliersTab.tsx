import React, { useState, useEffect } from 'react';
import { CreditCard, Building2 } from 'lucide-react';
import { financialApi } from '../../services/financialApiClient.ts';
import type { SupplierOpenItem } from '../../types/financial.ts';

export const FinancialSuppliersTab: React.FC = () => {
  const [data, setData] = useState<SupplierOpenItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const res = await financialApi.getSuppliersOpen();
        setData(res);
      } catch (err) {
        console.error('Erro ao carregar fornecedores:', err);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  const formatCurrency = (val: number) =>
    new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val || 0);

  const totalOpenSum = data.reduce((acc, s) => acc + s.totalAberto, 0);

  return (
    <div className="space-y-6">
      <div className="bg-gradient-to-r from-amber-500 to-orange-600 rounded-2xl p-6 text-white shadow-sm flex items-center justify-between">
        <div>
          <div className="text-xs uppercase tracking-wider font-bold text-amber-100 mb-1">Total Pagamentos em Aberto</div>
          <div className="text-3xl font-extrabold">{formatCurrency(totalOpenSum)}</div>
          <div className="text-sm text-amber-100 mt-1">{data.length} fornecedor(es) com compromissos pendentes</div>
        </div>
        <div className="p-4 bg-white/10 backdrop-blur-md rounded-2xl border border-white/20">
          <Building2 className="w-8 h-8 text-white" />
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-4 border-b border-slate-200 bg-slate-50 font-bold text-slate-800">
          Fornecedores com Pagamentos em Aberto (Classificados por Vencimento)
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50/50 text-slate-600 text-xs font-bold uppercase tracking-wider border-b border-slate-200">
                <th className="p-4">Fornecedor</th>
                <th className="p-4 text-center">Títulos Abertos</th>
                <th className="p-4 text-right">Vencidos</th>
                <th className="p-4 text-right">Vence Hoje</th>
                <th className="p-4 text-right">Próx. 7 Dias</th>
                <th className="p-4 text-right">Total Aberto</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm text-slate-700">
              {loading ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-slate-500">
                    Carregando fornecedores...
                  </td>
                </tr>
              ) : data.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-slate-500">
                    Nenhum fornecedor com pagamentos em aberto encontrado.
                  </td>
                </tr>
              ) : (
                data.map((supp) => (
                  <tr key={supp.fornecedorId} className="hover:bg-slate-50/80 transition">
                    <td className="p-4">
                      <div className="font-semibold text-slate-900">{supp.fornecedorNome}</div>
                      <div className="text-xs text-slate-500">{supp.cnpj}</div>
                    </td>
                    <td className="p-4 text-center font-medium text-slate-800">{supp.titulosAbertosCount}</td>
                    <td className="p-4 text-right font-bold text-rose-600">{formatCurrency(supp.totalVencido)}</td>
                    <td className="p-4 text-right font-semibold text-amber-600">{formatCurrency(supp.venceHoje)}</td>
                    <td className="p-4 text-right font-medium text-slate-700">{formatCurrency(supp.vence7Dias)}</td>
                    <td className="p-4 text-right font-bold text-slate-900">{formatCurrency(supp.totalAberto)}</td>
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
