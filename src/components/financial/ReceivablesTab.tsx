import React, { useState, useEffect } from 'react';
import { Search, Filter, ChevronLeft, ChevronRight, CheckCircle2, Clock, AlertCircle } from 'lucide-react';
import { financialApi } from '../../services/financialApiClient.ts';
import type { ReceivableItem } from '../../types/financial.ts';

export const FinancialReceivablesTab: React.FC = () => {
  const [data, setData] = useState<ReceivableItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 25;

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await financialApi.getReceivables({ page, pageSize, search: search || undefined, status: status || undefined });
      setData(res.data);
    } catch (err) {
      console.error('Erro ao carregar contas a receber:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [page, status]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    loadData();
  };

  const formatCurrency = (val: number) =>
    new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val || 0);

  const formatDate = (dateStr: string | null) => {
    if (!dateStr) return '-';
    const d = new Date(dateStr);
    return isNaN(d.getTime()) ? dateStr : d.toLocaleDateString('pt-BR');
  };

  return (
    <div className="space-y-4">
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <form onSubmit={handleSearchSubmit} className="flex items-center gap-2 flex-1 max-w-md">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por título, cliente ou CNPJ/CPF..."
              className="w-full pl-9 pr-4 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <button type="submit" className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-lg transition">
            Buscar
          </button>
        </form>

        <div className="flex items-center gap-2">
          <select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="">Todos os Status</option>
            <option value="aberto">Em Aberto (A Vencer)</option>
            <option value="vencido">Vencidos</option>
            <option value="pago">Quitados</option>
          </select>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 text-slate-600 text-xs font-bold uppercase tracking-wider border-b border-slate-200">
                <th className="p-4">Título / Loja</th>
                <th className="p-4">Cliente</th>
                <th className="p-4">Emissão</th>
                <th className="p-4">Vencimento</th>
                <th className="p-4 text-right">Valor Título</th>
                <th className="p-4 text-right">Saldo Aberto</th>
                <th className="p-4 text-center">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm text-slate-700">
              {loading ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-slate-500">
                    Carregando contas a receber...
                  </td>
                </tr>
              ) : data.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-slate-500">
                    Nhum registro encontrado.
                  </td>
                </tr>
              ) : (
                data.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/80 transition">
                    <td className="p-4">
                      <div className="font-semibold text-slate-900">{item.titulo || `#${item.id}`}</div>
                      <div className="text-xs text-slate-500">{item.lojaNome}</div>
                    </td>
                    <td className="p-4">
                      <div className="font-medium text-slate-900">{item.clienteNome}</div>
                      <div className="text-xs text-slate-500">{item.clienteCnpjCpf}</div>
                    </td>
                    <td className="p-4 text-slate-600">{formatDate(item.emissao)}</td>
                    <td className="p-4">
                      <div className="text-slate-900">{formatDate(item.vencimento)}</div>
                      {item.diasAtraso > 0 && item.status === 'vencido' && (
                        <div className="text-xs text-rose-600 font-semibold">{item.diasAtraso} dia(s) em atraso</div>
                      )}
                    </td>
                    <td className="p-4 text-right font-medium text-slate-900">{formatCurrency(item.valorTitulo)}</td>
                    <td className="p-4 text-right font-bold text-slate-900">{formatCurrency(item.saldoAberto)}</td>
                    <td className="p-4 text-center">
                      {item.status === 'pago' ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          <CheckCircle2 className="w-3 h-3" /> Pago
                        </span>
                      ) : item.status === 'vencido' ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200">
                          <AlertCircle className="w-3 h-3" /> Vencido
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                          <Clock className="w-3 h-3" /> Aberto
                        </span>
                      )}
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
