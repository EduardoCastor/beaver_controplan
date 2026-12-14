import React, { useCallback, useEffect, useState } from 'react';
import { AlertCircle, ArrowUpDown, CheckCircle2, Clock, Search } from 'lucide-react';
import { financialApi } from '../../services/financialApiClient';
import type { StoreConfig } from '../../types/erp';
import type { FinancialDateField, ReceivablesResponse } from '../../types/financial';
import { formatCpfCnpj, formatCurrencyBRL, formatDateSP, getDateInputValue, getMonthStartInputValue } from '../../utils/formatters';
import { TitleStatusChart, TitleTimelineChart } from './FinancialCharts';
import { FinancialPeriodBar } from './FinancialPeriodBar';
import {
  FinancialEmptyState,
  FinancialErrorState,
  FinancialPagination,
  FinancialUnconfiguredNotice,
} from './FinancialStateFeedback';

interface ReceivablesTabProps {
  lojas: StoreConfig[];
  timezone?: string;
}

export const FinancialReceivablesTab: React.FC<ReceivablesTabProps> = ({
  lojas,
  timezone = 'America/Sao_Paulo',
}) => {
  const [response, setResponse] = useState<ReceivablesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);

  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [lojaId, setLojaId] = useState<number | undefined>(undefined);
  const [dateField, setDateField] = useState<FinancialDateField>('vencimento');
  const [startDate, setStartDate] = useState<string | undefined>(() => getMonthStartInputValue());
  const [endDate, setEndDate] = useState<string | undefined>(() => getDateInputValue(0));
  const [sortBy, setSortBy] = useState('vencimento');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await financialApi.getReceivables({
        page,
        pageSize,
        search: search || undefined,
        lojaId,
        status: status || undefined,
        startDate,
        endDate,
        dateField,
        sortBy,
        sortDir,
      });
      setResponse(res);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, search, lojaId, status, startDate, endDate, dateField, sortBy, sortDir]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleClearFilters = () => {
    setSearchInput('');
    setSearch('');
    setStatus('');
    setLojaId(undefined);
    setDateField('vencimento');
    setStartDate(undefined);
    setEndDate(undefined);
    setSortBy('vencimento');
    setSortDir('asc');
    setPage(1);
  };

  const toggleSort = (field: string) => {
    if (sortBy === field) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(field);
      setSortDir(field === 'valorTitulo' || field === 'saldoAberto' || field === 'diasAtraso' ? 'desc' : 'asc');
    }
    setPage(1);
  };

  const data = response?.data || [];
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
                placeholder="Buscar por título, cliente ou CNPJ/CPF..."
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
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
              aria-label="Filtrar por status"
              className="h-9 px-3 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-200"
            >
              <option value="">Todos os Status</option>
              <option value="aberto">Em Aberto (A Vencer)</option>
              <option value="vencido">Vencidos</option>
              <option value="parcial">Baixa Parcial</option>
              <option value="pago">Quitados</option>
            </select>
          </div>
        </div>

        <FinancialPeriodBar
          startDate={startDate}
          endDate={endDate}
          dateField={dateField}
          showDateFieldSelector
          lojaId={lojaId}
          lojas={lojas}
          onChangeDates={(d) => {
            setStartDate(d.startDate);
            setEndDate(d.endDate);
            setPage(1);
          }}
          onChangeDateField={(field) => {
            setDateField(field);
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
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <div className="text-[11px] font-semibold uppercase text-slate-500 dark:text-slate-400">Valor dos Títulos</div>
              <div className="text-lg font-bold text-slate-900 dark:text-slate-100 mt-1 tabular-nums">
                {formatCurrencyBRL(summary?.totalValorTitulo || 0)}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                {summary?.totalTitulos || 0} título(s) no filtro
              </div>
            </div>
            <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <div className="text-[11px] font-semibold uppercase text-slate-500 dark:text-slate-400">Saldo em Aberto</div>
              <div className="text-lg font-bold text-blue-600 dark:text-blue-400 mt-1 tabular-nums">
                {formatCurrencyBRL(summary?.totalSaldoAberto || 0)}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">A vencer + vencidos</div>
            </div>
            <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <div className="text-[11px] font-semibold uppercase text-slate-500 dark:text-slate-400">Total Vencido</div>
              <div className="text-lg font-bold text-rose-600 dark:text-rose-400 mt-1 tabular-nums">
                {formatCurrencyBRL(summary?.totalVencido || 0)}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">Em atraso no recorte</div>
            </div>
            <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <div className="text-[11px] font-semibold uppercase text-slate-500 dark:text-slate-400">Total Recebido</div>
              <div className="text-lg font-bold text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">
                {formatCurrencyBRL(summary?.totalValorPago || 0)}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">Liquidado / parcial</div>
            </div>
            <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <div className="text-[11px] font-semibold uppercase text-slate-500 dark:text-slate-400">Critério de Data</div>
              <div className="text-sm font-bold text-slate-900 dark:text-slate-100 mt-1 capitalize">
                {dateField === 'emissao' ? 'Emissão' : dateField === 'pagamento' ? 'Pagamento' : 'Vencimento'}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                {startDate && endDate ? `${startDate} a ${endDate}` : 'Todo o histórico'}
              </div>
            </div>
          </div>

          {summary && summary.totalTitulos > 0 && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">Distribuição por Situação</h3>
                <TitleStatusChart summary={summary} />
              </div>
              <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  Evolução por Data de {dateField === 'emissao' ? 'Emissão' : dateField === 'pagamento' ? 'Pagamento' : 'Vencimento'}
                </h3>
                <TitleTimelineChart timeline={summary.timeline} />
              </div>
            </div>
          )}

          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400 text-[11px] font-bold uppercase tracking-wider border-b border-slate-200 dark:border-slate-800">
                    <th className="p-3.5">Título / Loja</th>
                    <th className="p-3.5">
                      <button type="button" onClick={() => toggleSort('clienteNome')} className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white cursor-pointer">
                        Cliente <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="p-3.5">
                      <button type="button" onClick={() => toggleSort('emissao')} className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white cursor-pointer">
                        Emissão <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="p-3.5">
                      <button type="button" onClick={() => toggleSort('vencimento')} className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white cursor-pointer">
                        Vencimento <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="p-3.5">
                      <button type="button" onClick={() => toggleSort('pagamento')} className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white cursor-pointer">
                        Pagamento <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="p-3.5 text-right">
                      <button type="button" onClick={() => toggleSort('valorTitulo')} className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white cursor-pointer">
                        Valor Título <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="p-3.5 text-right">Pago</th>
                    <th className="p-3.5 text-right">
                      <button type="button" onClick={() => toggleSort('saldoAberto')} className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white cursor-pointer">
                        Saldo Aberto <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="p-3.5 text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs text-slate-700 dark:text-slate-300">
                  {loading ? (
                    <tr>
                      <td colSpan={9} className="p-10 text-center text-slate-500 dark:text-slate-400">
                        Carregando contas a receber...
                      </td>
                    </tr>
                  ) : data.length === 0 ? (
                    <tr>
                      <td colSpan={9}>
                        <FinancialEmptyState onClearFilters={handleClearFilters} />
                      </td>
                    </tr>
                  ) : (
                    data.map((item) => (
                      <tr key={item.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition">
                        <td className="p-3.5">
                          <div className="font-semibold text-slate-900 dark:text-slate-100">
                            {item.titulo || `#${item.id}`}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {item.lojaNome}
                            {item.banco ? ` · Banco ${item.banco}` : ''}
                          </div>
                        </td>
                        <td className="p-3.5">
                          <div className="font-medium text-slate-900 dark:text-slate-100">{item.clienteNome}</div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                            {formatCpfCnpj(item.clienteCnpjCpf)}
                          </div>
                        </td>
                        <td className="p-3.5 tabular-nums">{formatDateSP(item.emissao, timezone)}</td>
                        <td className="p-3.5 tabular-nums">
                          <div className="text-slate-900 dark:text-slate-100">{formatDateSP(item.vencimento, timezone)}</div>
                          {item.diasAtraso > 0 && item.status !== 'pago' && (
                            <div className="text-[11px] text-rose-600 dark:text-rose-400 font-semibold">
                              {item.diasAtraso} dia(s) em atraso
                            </div>
                          )}
                        </td>
                        <td className="p-3.5 tabular-nums">{formatDateSP(item.pagamento, timezone)}</td>
                        <td className="p-3.5 text-right font-medium text-slate-900 dark:text-slate-100 tabular-nums">
                          {formatCurrencyBRL(item.valorTitulo)}
                        </td>
                        <td className="p-3.5 text-right text-emerald-700 dark:text-emerald-400 tabular-nums">
                          {formatCurrencyBRL(item.valorPago)}
                        </td>
                        <td className="p-3.5 text-right font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                          {formatCurrencyBRL(item.saldoAberto)}
                        </td>
                        <td className="p-3.5 text-center">
                          {item.status === 'pago' ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                              <CheckCircle2 className="w-3 h-3" /> Pago
                            </span>
                          ) : item.status === 'parcial' ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                              <Clock className="w-3 h-3" /> Parcial
                            </span>
                          ) : item.status === 'vencido' ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
                              <AlertCircle className="w-3 h-3" /> Vencido
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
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
