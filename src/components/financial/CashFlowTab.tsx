import React, { useCallback, useEffect, useState } from 'react';
import { ArrowDownRight, ArrowUpRight, Landmark, Search } from 'lucide-react';
import { financialApi } from '../../services/financialApiClient';
import type { StoreConfig } from '../../types/erp';
import type { CashFlowResponse } from '../../types/financial';
import { formatCurrencyBRL, formatDateSP, getDateInputValue } from '../../utils/formatters';
import { CashFlowDailyChart, CashFlowGroupsChart } from './FinancialCharts';
import { FinancialPeriodBar } from './FinancialPeriodBar';
import {
  FinancialEmptyState,
  FinancialErrorState,
  FinancialPagination,
  FinancialUnconfiguredNotice,
} from './FinancialStateFeedback';

interface CashFlowTabProps {
  lojas: StoreConfig[];
  timezone?: string;
}

export const FinancialCashFlowTab: React.FC<CashFlowTabProps> = ({
  lojas,
  timezone = 'America/Sao_Paulo',
}) => {
  const [response, setResponse] = useState<CashFlowResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);

  const [startDate, setStartDate] = useState<string | undefined>(() => getDateInputValue(-29));
  const [endDate, setEndDate] = useState<string | undefined>(() => getDateInputValue(0));
  const [lojaId, setLojaId] = useState<number | undefined>(undefined);
  const [tipo, setTipo] = useState<'' | 'E' | 'S'>('');
  const [origem, setOrigem] = useState<'' | 'banco' | 'caixa'>('');
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<'realizado' | 'previsto'>('realizado');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await financialApi.getCashFlow({
        page,
        pageSize,
        startDate,
        endDate,
        lojaId,
        tipo,
        origem,
        search: search || undefined,
      });
      setResponse(res);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, startDate, endDate, lojaId, tipo, origem, search]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleClearFilters = () => {
    setStartDate(getDateInputValue(-29));
    setEndDate(getDateInputValue(0));
    setLojaId(undefined);
    setTipo('');
    setOrigem('');
    setSearchInput('');
    setSearch('');
    setPage(1);
  };

  const data = response?.data || [];
  const projected = response?.projected || [];
  const summary = response?.summary;

  return (
    <div className="space-y-5">
      <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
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
                placeholder="Buscar por histórico, conta ou grupo contábil..."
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
              value={tipo}
              onChange={(e) => {
                setTipo(e.target.value as '' | 'E' | 'S');
                setPage(1);
              }}
              aria-label="Filtrar por tipo de movimentação"
              className="h-9 px-3 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-200"
            >
              <option value="">Entradas e Saídas</option>
              <option value="E">Somente Entradas</option>
              <option value="S">Somente Saídas</option>
            </select>

            <select
              value={origem}
              onChange={(e) => {
                setOrigem(e.target.value as '' | 'banco' | 'caixa');
                setPage(1);
              }}
              aria-label="Filtrar por origem"
              className="h-9 px-3 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-200"
            >
              <option value="">Banco e Caixa</option>
              <option value="banco">Somente Banco</option>
              <option value="caixa">Somente Caixa</option>
            </select>
          </div>
        </div>

        <FinancialPeriodBar
          startDate={startDate}
          endDate={endDate}
          lojaId={lojaId}
          lojas={lojas}
          onChangeDates={(d) => {
            setStartDate(d.startDate);
            setEndDate(d.endDate);
            setPage(1);
          }}
          onChangeLojaId={(id) => {
            setLojaId(id);
            setPage(1);
          }}
          onClearAll={handleClearFilters}
        />
      </div>

      {response && !response.sqlServerConfigured && <FinancialUnconfiguredNotice message={response.message} />}
      {Boolean(error) && <FinancialErrorState error={error} onRetry={() => void loadData()} />}

      {!error && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <div className="text-[11px] font-semibold uppercase text-slate-500 dark:text-slate-400">
                Entradas Realizadas
              </div>
              <div className="text-xl font-bold text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">
                {formatCurrencyBRL(summary?.entradasRealizadas || 0)}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                Previstas no período: {formatCurrencyBRL(summary?.entradasPrevistas || 0)}
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <div className="text-[11px] font-semibold uppercase text-slate-500 dark:text-slate-400">
                Saídas Realizadas
              </div>
              <div className="text-xl font-bold text-rose-600 dark:text-rose-400 mt-1 tabular-nums">
                {formatCurrencyBRL(summary?.saidasRealizadas || 0)}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                Previstas no período: {formatCurrencyBRL(summary?.saidasPrevistas || 0)}
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <div className="text-[11px] font-semibold uppercase text-slate-500 dark:text-slate-400">
                Resultado Líquido Realizado
              </div>
              <div
                className={`text-xl font-bold mt-1 tabular-nums ${
                  (summary?.resultadoLiquidoRealizado || 0) >= 0
                    ? 'text-blue-600 dark:text-blue-400'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {formatCurrencyBRL(summary?.resultadoLiquidoRealizado || 0)}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                Resultado previsto: {formatCurrencyBRL(summary?.resultadoPrevisto || 0)}
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <div className="flex items-center justify-between text-[11px] font-semibold uppercase text-slate-500 dark:text-slate-400">
                <span>Saldo Projetado</span>
                <Landmark className="w-3.5 h-3.5 text-indigo-500" />
              </div>
              <div className="text-xl font-bold text-indigo-600 dark:text-indigo-400 mt-1 tabular-nums">
                {formatCurrencyBRL(summary?.saldoProjetado || 0)}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                Caixa &amp; Bancos atual: {formatCurrencyBRL(summary?.saldoAtualCaixaBancos || 0)}
              </div>
            </div>
          </div>

          {summary && (summary.dailySeries.length > 0 || summary.groupBreakdown.length > 0) && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  Evolução Diária (Entradas x Saídas)
                </h3>
                <CashFlowDailyChart series={summary.dailySeries} />
              </div>
              <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  Principais Grupos Contábeis
                </h3>
                <CashFlowGroupsChart groups={summary.groupBreakdown} />
              </div>
            </div>
          )}

          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">
                  {viewMode === 'realizado'
                    ? 'Movimentações Realizadas (Excluindo Transferências Internas)'
                    : 'Títulos Previstos a Vencer no Período'}
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {viewMode === 'realizado'
                    ? 'Lançamentos financeiros consolidados em FluxoFinanceiro (Banco e Caixa).'
                    : 'Projeção baseada em títulos abertos de Contas a Receber e Contas a Pagar.'}
                </p>
              </div>

              <div className="flex items-center gap-1 bg-slate-200/70 dark:bg-slate-800 p-1 rounded-lg">
                <button
                  type="button"
                  onClick={() => setViewMode('realizado')}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold transition cursor-pointer ${
                    viewMode === 'realizado'
                      ? 'bg-white dark:bg-slate-950 text-blue-600 dark:text-blue-400 shadow-sm'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Realizado ({response?.total || 0})
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('previsto')}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold transition cursor-pointer ${
                    viewMode === 'previsto'
                      ? 'bg-white dark:bg-slate-950 text-blue-600 dark:text-blue-400 shadow-sm'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Previsto ({projected.length})
                </button>
              </div>
            </div>

            {viewMode === 'realizado' ? (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50/60 dark:bg-slate-950/60 text-slate-600 dark:text-slate-400 text-[11px] font-bold uppercase tracking-wider border-b border-slate-200 dark:border-slate-800">
                        <th className="p-3.5">Data</th>
                        <th className="p-3.5">Origem / Loja</th>
                        <th className="p-3.5">Tipo</th>
                        <th className="p-3.5">Histórico / Conta</th>
                        <th className="p-3.5">Grupo Contábil</th>
                        <th className="p-3.5 text-right">Valor</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs text-slate-700 dark:text-slate-300">
                      {loading ? (
                        <tr>
                          <td colSpan={6} className="p-10 text-center text-slate-500 dark:text-slate-400">
                            Carregando fluxo de caixa...
                          </td>
                        </tr>
                      ) : data.length === 0 ? (
                        <tr>
                          <td colSpan={6}>
                            <FinancialEmptyState onClearFilters={handleClearFilters} />
                          </td>
                        </tr>
                      ) : (
                        data.map((item) => (
                          <tr key={item.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition">
                            <td className="p-3.5 tabular-nums">{formatDateSP(item.data, timezone)}</td>
                            <td className="p-3.5">
                              <span className="inline-block px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[11px] font-semibold uppercase text-slate-700 dark:text-slate-300">
                                {item.origem === 'caixa' ? 'Caixa' : 'Banco'}
                              </span>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{item.lojaNome}</div>
                            </td>
                            <td className="p-3.5">
                              {item.tipo === 'E' ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                                  <ArrowUpRight className="w-3 h-3" /> Entrada
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
                                  <ArrowDownRight className="w-3 h-3" /> Saída
                                </span>
                              )}
                            </td>
                            <td className="p-3.5">
                              <div className="font-medium text-slate-900 dark:text-slate-100">
                                {item.historico || 'Sem histórico'}
                              </div>
                              {item.contaDescricao && (
                                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                  {item.contaCodigo ? `${item.contaCodigo} · ` : ''}
                                  {item.contaDescricao}
                                </div>
                              )}
                            </td>
                            <td className="p-3.5 font-medium text-slate-700 dark:text-slate-300">{item.grupoNome}</td>
                            <td
                              className={`p-3.5 text-right font-bold tabular-nums ${
                                item.tipo === 'E'
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : 'text-rose-600 dark:text-rose-400'
                              }`}
                            >
                              {item.tipo === 'E' ? '+' : '-'}
                              {formatCurrencyBRL(item.valor)}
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
              </>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50/60 dark:bg-slate-950/60 text-slate-600 dark:text-slate-400 text-[11px] font-bold uppercase tracking-wider border-b border-slate-200 dark:border-slate-800">
                      <th className="p-3.5">Vencimento</th>
                      <th className="p-3.5">Natureza</th>
                      <th className="p-3.5">Título / Loja</th>
                      <th className="p-3.5">Cliente / Fornecedor</th>
                      <th className="p-3.5 text-right">Saldo Previsto</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs text-slate-700 dark:text-slate-300">
                    {loading ? (
                      <tr>
                        <td colSpan={5} className="p-10 text-center text-slate-500 dark:text-slate-400">
                          Carregando previsões...
                        </td>
                      </tr>
                    ) : projected.length === 0 ? (
                      <tr>
                        <td colSpan={5}>
                          <FinancialEmptyState onClearFilters={handleClearFilters} />
                        </td>
                      </tr>
                    ) : (
                      projected.map((item) => (
                        <tr key={item.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition">
                          <td className="p-3.5 tabular-nums">{formatDateSP(item.dataVencimento, timezone)}</td>
                          <td className="p-3.5">
                            {item.natureza === 'receber' ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                                <ArrowUpRight className="w-3 h-3" /> A Receber
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                                <ArrowDownRight className="w-3 h-3" /> A Pagar
                              </span>
                            )}
                          </td>
                          <td className="p-3.5">
                            <div className="font-semibold text-slate-900 dark:text-slate-100">{item.titulo}</div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">{item.lojaNome}</div>
                          </td>
                          <td className="p-3.5 font-medium text-slate-900 dark:text-slate-100">{item.entidade}</td>
                          <td
                            className={`p-3.5 text-right font-bold tabular-nums ${
                              item.natureza === 'receber'
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-amber-600 dark:text-amber-400'
                            }`}
                          >
                            {item.natureza === 'receber' ? '+' : '-'}
                            {formatCurrencyBRL(item.saldoAberto)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};
