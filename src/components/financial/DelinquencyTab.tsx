import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, ArrowUpDown, Eraser, MapPin, Phone, Search } from 'lucide-react';
import { financialApi } from '../../services/financialApiClient';
import type { StoreConfig } from '../../types/erp';
import type { DelinquencyResponse } from '../../types/financial';
import { formatCpfCnpj, formatCurrencyBRL } from '../../utils/formatters';
import { DelinquencyAgingChart } from './FinancialCharts';
import {
  FinancialEmptyState,
  FinancialErrorState,
  FinancialPagination,
  FinancialUnconfiguredNotice,
} from './FinancialStateFeedback';

interface DelinquencyTabProps {
  lojas: StoreConfig[];
}

export const FinancialDelinquencyTab: React.FC<DelinquencyTabProps> = ({ lojas }) => {
  const [response, setResponse] = useState<DelinquencyResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);

  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [lojaId, setLojaId] = useState<number | undefined>(undefined);
  const [minDays, setMinDays] = useState<number>(0);
  const [sortBy, setSortBy] = useState('totalVencido');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await financialApi.getDelinquency({
        page,
        pageSize,
        search: search || undefined,
        lojaId,
        minDays: minDays > 0 ? minDays : undefined,
        sortBy,
        sortDir,
      });
      setResponse(res);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, search, lojaId, minDays, sortBy, sortDir]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleClearFilters = () => {
    setSearchInput('');
    setSearch('');
    setLojaId(undefined);
    setMinDays(0);
    setSortBy('totalVencido');
    setSortDir('desc');
    setPage(1);
  };

  const toggleSort = (field: string) => {
    if (sortBy === field) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(field);
      setSortDir(field === 'clienteNome' ? 'asc' : 'desc');
    }
    setPage(1);
  };

  const data = response?.data || [];
  const summary = response?.summary;

  return (
    <div className="space-y-5">
      <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setSearch(searchInput.trim());
            setPage(1);
          }}
          className="flex items-center gap-2 flex-1 min-w-[260px] max-w-lg"
        >
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Buscar cliente, CNPJ/CPF ou cidade..."
              className="w-full h-9 pl-9 pr-3 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <button
            type="submit"
            className="h-9 px-4 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg transition cursor-pointer"
          >
            Buscar
          </button>
        </form>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={lojaId || ''}
            onChange={(e) => {
              setLojaId(e.target.value ? Number(e.target.value) : undefined);
              setPage(1);
            }}
            aria-label="Filtrar por loja"
            className="h-9 px-3 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-200"
          >
            <option value="">Todas as lojas</option>
            {lojas.length > 0 ? (
              lojas.map((l) => (
                <option key={l.lojaId} value={l.lojaId}>
                  Loja {l.lojaId} · {l.nomeExibicao}
                </option>
              ))
            ) : (
              <>
                <option value={1}>Loja 1 · ALTERNATIVA</option>
                <option value={2}>Loja 2 · OPD</option>
              </>
            )}
          </select>

          <select
            value={minDays}
            onChange={(e) => {
              setMinDays(Number(e.target.value));
              setPage(1);
            }}
            aria-label="Filtrar por atraso mínimo"
            className="h-9 px-3 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-200"
          >
            <option value={0}>Qualquer atraso</option>
            <option value={8}>Atraso &ge; 8 dias</option>
            <option value={16}>Atraso &ge; 16 dias</option>
            <option value={31}>Atraso &ge; 31 dias</option>
            <option value={61}>Atraso &ge; 61 dias</option>
            <option value={91}>Atraso &gt; 90 dias</option>
          </select>

          <button
            type="button"
            onClick={handleClearFilters}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
          >
            <Eraser className="w-3.5 h-3.5" />
            Limpar
          </button>
        </div>
      </div>

      {response && !response.sqlServerConfigured && <FinancialUnconfiguredNotice message={response.message} />}
      {Boolean(error) && <FinancialErrorState error={error} onRetry={() => void loadData()} />}

      {!error && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-gradient-to-r from-rose-600 to-red-600 rounded-2xl p-5 text-white shadow-sm flex items-center justify-between">
              <div>
                <div className="text-[11px] uppercase tracking-wider font-bold text-rose-100">
                  Total Geral Inadimplente
                </div>
                <div className="text-2xl font-extrabold mt-1 tabular-nums">
                  {formatCurrencyBRL(summary?.totalGeralVencido || 0)}
                </div>
                <div className="text-xs text-rose-100 mt-1 tabular-nums">
                  {summary?.totalClientes || 0} cliente(s) · {summary?.totalTitulosVencidos || 0} título(s)
                </div>
              </div>
              <AlertTriangle className="w-7 h-7 text-white/80 shrink-0" />
            </div>

            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <div className="text-[11px] font-semibold uppercase text-slate-500 dark:text-slate-400">
                Clientes Inadimplentes
              </div>
              <div className="text-2xl font-bold text-slate-900 dark:text-slate-100 mt-1 tabular-nums">
                {summary?.totalClientes || 0}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                {summary?.totalTitulosVencidos || 0} título(s) vencido(s)
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <div className="text-[11px] font-semibold uppercase text-slate-500 dark:text-slate-400">
                Maior Atraso Registrado
              </div>
              <div className="text-2xl font-bold text-rose-600 dark:text-rose-400 mt-1 tabular-nums">
                {summary?.maiorAtrasoDias || 0} dia(s)
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Baseado na data de vencimento original
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <div className="text-[11px] font-semibold uppercase text-slate-500 dark:text-slate-400">
                Acima de 30 Dias
              </div>
              <div className="text-2xl font-bold text-slate-900 dark:text-slate-100 mt-1 tabular-nums">
                {formatCurrencyBRL(
                  (summary?.aging.aging31to60 || 0) +
                    (summary?.aging.aging61to90 || 0) +
                    (summary?.aging.agingOver90 || 0),
                )}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Concentração de atraso crítico
              </div>
            </div>
          </div>

          {summary && summary.totalClientes > 0 && (
            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Distribuição de Aging por Faixa de Atraso
              </h3>
              <DelinquencyAgingChart aging={summary.aging} />
            </div>
          )}

          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-bold text-sm text-slate-800 dark:text-slate-100">
              Ranking de Clientes Inadimplentes
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50/60 dark:bg-slate-950/60 text-slate-600 dark:text-slate-400 text-[11px] font-bold uppercase tracking-wider border-b border-slate-200 dark:border-slate-800">
                    <th className="p-3.5">
                      <button type="button" onClick={() => toggleSort('clienteNome')} className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white cursor-pointer">
                        Cliente <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="p-3.5 text-center">
                      <button type="button" onClick={() => toggleSort('titulosVencidosCount')} className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white cursor-pointer">
                        Títulos Vencidos <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="p-3.5 text-center">
                      <button type="button" onClick={() => toggleSort('maiorAtrasoDias')} className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white cursor-pointer">
                        Maior Atraso <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="p-3.5 text-right">1–30d</th>
                    <th className="p-3.5 text-right">31–90d</th>
                    <th className="p-3.5 text-right">&gt; 90d</th>
                    <th className="p-3.5 text-right">
                      <button type="button" onClick={() => toggleSort('totalVencido')} className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white cursor-pointer">
                        Total Vencido <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs text-slate-700 dark:text-slate-300">
                  {loading ? (
                    <tr>
                      <td colSpan={7} className="p-10 text-center text-slate-500 dark:text-slate-400">
                        Carregando inadimplência...
                      </td>
                    </tr>
                  ) : data.length === 0 ? (
                    <tr>
                      <td colSpan={7}>
                        <FinancialEmptyState onClearFilters={handleClearFilters} />
                      </td>
                    </tr>
                  ) : (
                    data.map((client) => (
                      <tr key={client.clienteId} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition">
                        <td className="p-3.5">
                          <div className="font-semibold text-slate-900 dark:text-slate-100">{client.clienteNome}</div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-3 gap-y-0.5 mt-0.5">
                            {client.cnpjCpf && <span className="tabular-nums">{formatCpfCnpj(client.cnpjCpf)}</span>}
                            {client.telefone && (
                              <span className="inline-flex items-center gap-1 tabular-nums">
                                <Phone className="w-3 h-3" /> {client.telefone}
                              </span>
                            )}
                            {client.cidadeUf && (
                              <span className="inline-flex items-center gap-1">
                                <MapPin className="w-3 h-3" /> {client.cidadeUf}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="p-3.5 text-center font-medium text-slate-800 dark:text-slate-200 tabular-nums">
                          {client.titulosVencidosCount}
                        </td>
                        <td className="p-3.5 text-center">
                          <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 tabular-nums">
                            {client.maiorAtrasoDias} dia(s)
                          </span>
                        </td>
                        <td className="p-3.5 text-right tabular-nums">
                          {formatCurrencyBRL(client.aging1to7 + client.aging8to15 + client.aging16to30)}
                        </td>
                        <td className="p-3.5 text-right tabular-nums">
                          {formatCurrencyBRL(client.aging31to60 + client.aging61to90)}
                        </td>
                        <td className="p-3.5 text-right tabular-nums text-rose-600 dark:text-rose-400 font-medium">
                          {formatCurrencyBRL(client.agingOver90)}
                        </td>
                        <td className="p-3.5 text-right font-bold text-rose-600 dark:text-rose-400 tabular-nums">
                          {formatCurrencyBRL(client.totalVencido)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            {response && (
              <FinancialPagination
                page={response.page}
                pageSize={response.pageSize}
                total={response.total}
                onPageChange={setPage}
                onPageSizeChange={(nextSize) => {
                  setPageSize(nextSize);
                  setPage(1);
                }}
              />
            )}
          </div>
        </>
      )}
    </div>
  );
};
