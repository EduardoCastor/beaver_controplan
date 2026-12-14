import React, { useState, useEffect } from 'react';
import { AlertTriangle, Phone, Mail, User } from 'lucide-react';
import { financialApi } from '../../services/financialApiClient.ts';
import type { DelinquentClient } from '../../types/financial.ts';

export const FinancialDelinquencyTab: React.FC = () => {
  const [data, setData] = useState<DelinquentClient[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const res = await financialApi.getDelinquency();
        setData(res);
      } catch (err) {
        console.error('Erro ao carregar inadimplência:', err);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  const formatCurrency = (val: number) =>
    new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val || 0);

  const totalOverdueSum = data.reduce((acc, c) => acc + c.totalVencido, 0);

  return (
    <div className="space-y-6">
      <div className="bg-gradient-to-r from-rose-500 to-red-600 rounded-2xl p-6 text-white shadow-sm flex items-center justify-between">
        <div>
          <div className="text-xs uppercase tracking-wider font-bold text-rose-100 mb-1">Total Geral Inadimplente</div>
          <div className="text-3xl font-extrabold">{formatCurrency(totalOverdueSum)}</div>
          <div className="text-sm text-rose-100 mt-1">{data.length} cliente(s) com títulos em aberto vencidos</div>
        </div>
        <div className="p-4 bg-white/10 backdrop-blur-md rounded-2xl border border-white/20">
          <AlertTriangle className="w-8 h-8 text-white" />
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-4 border-b border-slate-200 bg-slate-50 font-bold text-slate-800">
          Ranking de Clientes Inadimplentes (Por Valor Vencido)
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50/50 text-slate-600 text-xs font-bold uppercase tracking-wider border-b border-slate-200">
                <th className="p-4">Cliente</th>
                <th className="p-4 text-center">Títulos Vencidos</th>
                <th className="p-4 text-center">Maior Atraso</th>
                <th className="p-4 text-right">Total Aberto</th>
                <th className="p-4 text-right">Total Vencido</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm text-slate-700">
              {loading ? (
                <tr>
                  <td colSpan={5} className="p-8 text-center text-slate-500">
                    Carregando inadimplência...
                  </td>
                </tr>
              ) : data.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-8 text-center text-slate-500">
                    Nenhum cliente inadimplente encontrado.
                  </td>
                </tr>
              ) : (
                data.map((client) => (
                  <tr key={client.clienteId} className="hover:bg-slate-50/80 transition">
                    <td className="p-4">
                      <div className="font-semibold text-slate-900">{client.clienteNome}</div>
                      <div className="text-xs text-slate-500 flex items-center gap-3 mt-0.5">
                        {client.cnpjCpf && <span>CNPJ/CPF: {client.cnpjCpf}</span>}
                        {client.telefone && <span>Tel: {client.telefone}</span>}
                      </div>
                    </td>
                    <td className="p-4 text-center font-medium text-slate-800">{client.titulosVencidosCount}</td>
                    <td className="p-4 text-center">
                      <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200">
                        {client.maiorAtrasoDias} dias
                      </span>
                    </td>
                    <td className="p-4 text-right font-medium text-slate-600">{formatCurrency(client.totalAberto)}</td>
                    <td className="p-4 text-right font-bold text-rose-600">{formatCurrency(client.totalVencido)}</td>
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
