import React, { useCallback, useEffect, useState } from 'react';
import { ArrowUpDown, Building2, Eraser, Search } from 'lucide-react';
import { financialApi } from '../../services/financialApiClient';
import type { StoreConfig } from '../../types/erp';
import type { SuppliersOpenResponse } from '../../types/financial';
import { formatCpfCnpj, formatCurrencyBRL } from '../../utils/formatters';
import { SuppliersScheduleChart } from './FinancialCharts';
import {
  FinancialEmptyState,
  FinancialErrorState,
  FinancialPagination,
  FinancialUnconfiguredNotice,
} from './FinancialStateFeedback';

interface SuppliersTabProps {
  lojas: StoreConfig[];
}

export const FinancialSuppliersTab: React.FC<SuppliersTabProps> = ({ lojas }) => {
  const [response, setResponse] = useState<SuppliersOpenResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);

  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [lojaId, setLojaId] = useState<number | undefined>(undefined);
  const [dueBucket, setDueBucket] = useState<'' | 'vencidos' | 'hoje' | '7d' | '15d' | '30d'>('');
  const [sortBy, setSortBy] = useState('totalAberto');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await financialApi.getSuppliersOpen({
        page,
        pageSize,
        search: search || undefined,
        lojaId,
        dueBucket,
        sortBy,
        sortDir,
      });
      setResponse(res);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, search, lojaId, dueBucket, sortBy, sortDir]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleClearFilters = () => {
    setSearchInput('');
    setSearch('');
    setLojaId(undefined);
    setDueBucket('');
    setSortBy('totalAberto');
    setSortDir('desc');
    setPage(1);
  };

  const toggleSort = (field: string) => {
    if (sortBy === field) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(field);
      setSortDir(field === 'fornecedorNome' ? 'asc' : 'desc');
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
              placeholder="Buscar fornecedor ou CNPJ..."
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
            value={dueBucket}
            onChange={(e) => {
              setDueBucket(e.target.value as '' | 'vencidos' | 'hoje' | '7d' | '15d' | '30d');
              setPage(1);
            }}
            aria-label="Filtrar por faixa de vencimento"
            className="h-9 px-3 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-200"
          >
            <option value="">Todas as faixas de vencimento</option>
            <option value="vencidos">Com títulos vencidos</option>
            <option value="hoje">Vencendo hoje</option>
            <option value="7d">Vence em 1 a 7 dias</option>
            <option value="15d">Vence em 8 a 15 dias</option>
            <option value="30d">Vence em 16 a 30 dias</option>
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
            <div className="bg-gradient-to-r from-amber-500 to-orange-600 rounded-2xl p-5 text-white shadow-sm flex items-center justify-between">
              <div>
                <div className="text-[11px] uppercase tracking-wider font-bold text-amber-100">
                  Total Pagamentos em Aberto
                </div>
                <div className="text-2xl font-extrabold mt-1 tabular-nums">
                  {formatCurrencyBRL(summary?.totalGeralAberto || 0)}
                </div>
                <div className="text-xs text-amber-100 mt-1 tabular-nums">
                  {summary?.totalFornecedores || 0} fornecedor(es) · {summary?.totalTitulosAbertos || 0} título(s)
                </div>
              </div>
              <Building2 className="w-7 h-7 text-white/80 shrink-0" />
            </div>

            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <div className="text-[11px] font-semibold uppercase text-slate-500 dark:text-slate-400">Total Vencido</div>
              <div className="text-2xl font-bold text-rose-600 dark:text-rose-400 mt-1 tabular-nums">
                {formatCurrencyBRL(summary?.totalGeralVencido || 0)}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">Prioridade imediata de pagamento</div>
            </div>

            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <div className="text-[11px] font-semibold uppercase text-slate-500 dark:text-slate-400">
                Vence Hoje + Próx. 7 Dias
              </div>
              <div className="text-2xl font-bold text-amber-600 dark:text-amber-400 mt-1 tabular-nums">
                {formatCurrencyBRL((summary?.totalVenceHoje || 0) + (summary?.totalVence7Dias || 0))}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                Hoje: {formatCurrencyBRL(summary?.totalVenceHoje || 0)}
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <div className="text-[11px] font-semibold uppercase text-slate-500 dark:text-slate-400">
                Demais Vencimentos (&gt; 7 Dias)
              </div>
              <div className="text-2xl font-bold text-slate-900 dark:text-slate-100 mt-1 tabular-nums">
                {formatCurrencyBRL(
                  (summary?.totalVence15Dias || 0) +
                    (summary?.totalVence30Dias || 0) +
                    (summary?.totalVenceMais30 || 0),
                )}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">Compromissos futuros programados</div>
            </div>
          </div>

          {summary && summary.totalFornecedores > 0 && (
            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Cronograma de Obrigações por Faixa de Vencimento
              </h3>
              <SuppliersScheduleChart summary={summary} />
            </div>
          )}

          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-bold text-sm text-slate-800 dark:text-slate-100">
              Fornecedores com Pagamentos em Aberto
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50/60 dark:bg-slate-950/60 text-slate-600 dark:text-slate-400 text-[11px] font-bold uppercase tracking-wider border-b border-slate-200 dark:border-slate-800">
                    <th className="p-3.5">
                      <button type="button" onClick={() => toggleSort('fornecedorNome')} className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white cursor-pointer">
                        Fornecedor <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="p-3.5 text-center">
                      <button type="button" onClick={() => toggleSort('titulosAbertosCount')} className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white cursor-pointer">
                        Títulos <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="p-3.5 text-right">
                      <button type="button" onClick={() => toggleSort('totalVencido')} className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white cursor-pointer">
                        Vencidos <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="p-3.5 text-right">
                      <button type="button" onClick={() => toggleSort('venceHoje')} className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white cursor-pointer">
                        Hoje <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="p-3.5 text-right">
                      <button type="button" onClick={() => toggleSort('vence7Dias')} className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white cursor-pointer">
                        1–7d <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="p-3.5 text-right">8–15d</th>
                    <th className="p-3.5 text-right">16–30d</th>
                    <th className="p-3.5 text-right">&gt; 30d</th>
                    <th className="p-3.5 text-right">
                      <button type="button" onClick={() => toggleSort('totalAberto')} className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white cursor-pointer">
                        Total Aberto <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs text-slate-700 dark:text-slate-300">
                  {loading ? (
                    <tr>
                      <td colSpan={9} className="p-10 text-center text-slate-500 dark:text-slate-400">
                        Carregando fornecedores...
                      </td>
                    </tr>
                  ) : data.length === 0 ? (
                    <tr>
                      <td colSpan={9}>
                        <FinancialEmptyState onClearFilters={handleClearFilters} />
                      </td>
                    </tr>
                  ) : (
                    data.map((supp) => (
                      <tr key={supp.fornecedorId} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition">
                        <td className="p-3.5">
                          <div className="font-semibold text-slate-900 dark:text-slate-100">{supp.fornecedorNome}</div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                            {formatCpfCnpj(supp.cnpj)}
                          </div>
                        </td>
                        <td className="p-3.5 text-center font-medium text-slate-800 dark:text-slate-200 tabular-nums">
                          {supp.titulosAbertosCount}
                        </td>
                        <td className="p-3.5 text-right font-bold text-rose-600 dark:text-rose-400 tabular-nums">
                          {formatCurrencyBRL(supp.totalVencido)}
                        </td>
                        <td className="p-3.5 text-right font-semibold text-amber-600 dark:text-amber-400 tabular-nums">
                          {formatCurrencyBRL(supp.venceHoje)}
                        </td>
                        <td className="p-3.5 text-right tabular-nums">{formatCurrencyBRL(supp.vence7Dias)}</td>
                        <td className="p-3.5 text-right tabular-nums">{formatCurrencyBRL(supp.vence15Dias)}</td>
                        <td className="p-3.5 text-right tabular-nums">{formatCurrencyBRL(supp.vence30Dias)}</td>
                        <td className="p-3.5 text-right tabular-nums">{formatCurrencyBRL(supp.venceMais30)}</td>
                        <td className="p-3.5 text-right font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                          {formatCurrencyBRL(supp.totalAberto)}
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
