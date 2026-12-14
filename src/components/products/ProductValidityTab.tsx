import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Calendar,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  Eraser,
  RefreshCw,
  Search,
} from 'lucide-react';
import { productApiClient } from '../../services/productApiClient';
import type {
  ExpirationStatusCategory,
  ProductValidityResponse,
  ProductValiditySortBy,
} from '../../types/products';
import {
  formatCurrencyBRL,
  formatDateSP,
  formatNumberBR,
  getDateInputValue,
} from '../../utils/formatters';

interface ProductValidityTabProps {
  timezone: string;
  onSelectProduct: (produtoId: number) => void;
}

const VALIDITY_STATUS_STYLE: Record<ExpirationStatusCategory, string> = {
  vencido: 'text-red-700 dark:text-red-400 font-semibold',
  ate_7: 'text-orange-700 dark:text-orange-400 font-semibold',
  de_8_a_15: 'text-amber-700 dark:text-amber-400 font-semibold',
  de_16_a_30: 'text-yellow-700 dark:text-yellow-400 font-medium',
  de_31_a_60: 'text-blue-700 dark:text-blue-400 font-medium',
  acima_60: 'text-emerald-700 dark:text-emerald-400 font-medium',
};

type ValidityWindowId = 'todos' | 'vencidos' | 'prox_7' | 'prox_15' | 'prox_30' | 'prox_60';

function getValidityWindowDates(id: ValidityWindowId): { dataInicio?: string; dataFim?: string } {
  if (id === 'todos') return { dataInicio: undefined, dataFim: undefined };
  if (id === 'vencidos') return { dataInicio: undefined, dataFim: getDateInputValue(-1) };
  if (id === 'prox_7') return { dataInicio: getDateInputValue(0), dataFim: getDateInputValue(7) };
  if (id === 'prox_15') return { dataInicio: getDateInputValue(0), dataFim: getDateInputValue(15) };
  if (id === 'prox_30') return { dataInicio: getDateInputValue(0), dataFim: getDateInputValue(30) };
  return { dataInicio: getDateInputValue(0), dataFim: getDateInputValue(60) };
}

const VALIDITY_WINDOWS: Array<{ id: ValidityWindowId; label: string }> = [
  { id: 'todos', label: 'Todos os prazos' },
  { id: 'vencidos', label: 'Já vencidos' },
  { id: 'prox_7', label: 'Próximos 7 dias' },
  { id: 'prox_15', label: 'Próximos 15 dias' },
  { id: 'prox_30', label: 'Próximos 30 dias' },
  { id: 'prox_60', label: 'Próximos 60 dias' },
];

export function ProductValidityTab({ timezone, onSelectProduct }: ProductValidityTabProps) {
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [fornecedorId, setFornecedorId] = useState<number | 'todos'>('todos');
  const [loteInput, setLoteInput] = useState('');
  const [debouncedLote, setDebouncedLote] = useState('');
  const [situacao, setSituacao] = useState<ExpirationStatusCategory | 'todas'>('todas');
  const [depositoId, setDepositoId] = useState<number | 'todos' | 'comerciais'>('comerciais');
  const [dataInicio, setDataInicio] = useState<string | undefined>(undefined);
  const [dataFim, setDataFim] = useState<string | undefined>(undefined);
  const [includeZeroBalance, setIncludeZeroBalance] = useState(false);
  const [sortBy, setSortBy] = useState<ProductValiditySortBy>('validade');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(1);

  const [data, setData] = useState<ProductValidityResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setDebouncedLote(loteInput.trim());
      setPage(1);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput, loteInput]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const res = await productApiClient.getValidity({
          search: debouncedSearch || undefined,
          fornecedorId,
          lote: debouncedLote || undefined,
          situacao,
          depositoId,
          dataInicio,
          dataFim,
          includeZeroBalance,
          sortBy,
          sortDir,
          page,
          pageSize: 20,
        });
        if (!cancelled) setData(res);
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : 'Não foi possível consultar o controle de validade dos produtos.',
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [
    debouncedSearch,
    fornecedorId,
    debouncedLote,
    situacao,
    depositoId,
    dataInicio,
    dataFim,
    includeZeroBalance,
    sortBy,
    sortDir,
    page,
    reloadTick,
  ]);

  function handleReset() {
    setSearchInput('');
    setDebouncedSearch('');
    setFornecedorId('todos');
    setLoteInput('');
    setDebouncedLote('');
    setSituacao('todas');
    setDepositoId('comerciais');
    setDataInicio(undefined);
    setDataFim(undefined);
    setIncludeZeroBalance(false);
    setSortBy('validade');
    setSortDir('asc');
    setPage(1);
  }

  function handleSort(col: ProductValiditySortBy) {
    if (sortBy === col) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(col);
      setSortDir(col === 'validade' || col === 'nome' ? 'asc' : 'desc');
    }
    setPage(1);
  }

  function renderSortIcon(col: ProductValiditySortBy) {
    if (sortBy !== col) return <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />;
    return sortDir === 'asc' ? (
      <ArrowUp className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
    ) : (
      <ArrowDown className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
    );
  }

  function handleFormSubmit(e: FormEvent) {
    e.preventDefault();
    setReloadTick((v) => v + 1);
  }

  if (!loading && data && !data.disponivelNoBanco) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-900 rounded-xl p-6 space-y-3">
        <div className="flex items-start gap-3 text-amber-900 dark:text-amber-200">
          <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
          <div>
            <h2 className="text-sm font-semibold">
              Controle de Validade sem Lotes Cadastrados na Base
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
              {data.mensagemIndisponibilidade ||
                'Não há registros de lotes com data de validade cadastrados na base atual.'}
            </p>
          </div>
        </div>
      </div>
    );
  }

  const kpis = data?.kpis;

  return (
    <div className="space-y-4">
      {/* Barra de filtros */}
      <form
        onSubmit={handleFormSubmit}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3"
      >
        <div className="flex flex-wrap items-end gap-2.5">
          <div className="flex-1 min-w-[200px]">
            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
              Produto ou Código
            </label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder="Buscar produto por nome ou código..."
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                className="w-full h-9 pl-8 pr-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
              />
            </div>
          </div>

          <div className="w-36">
            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
              Lote
            </label>
            <input
              type="text"
              placeholder="Nº do lote..."
              value={loteInput}
              onChange={(e) => setLoteInput(e.target.value)}
              className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
            />
          </div>

          <div className="min-w-[180px]">
            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
              Fornecedor
            </label>
            <select
              value={String(fornecedorId)}
              onChange={(e) => {
                setFornecedorId(e.target.value === 'todos' ? 'todos' : Number(e.target.value));
                setPage(1);
              }}
              className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
            >
              <option value="todos">Todos os fornecedores</option>
              {(data?.fornecedores || []).map((f) => (
                <option key={f.fornecedorId} value={f.fornecedorId}>
                  {f.nome}
                </option>
              ))}
            </select>
          </div>

          <div className="min-w-[175px]">
            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
              Situação de validade
            </label>
            <select
              value={situacao}
              onChange={(e) => {
                setSituacao(e.target.value as ExpirationStatusCategory | 'todas');
                setPage(1);
              }}
              className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
            >
              <option value="todas">Todas as situações</option>
              <option value="vencido">Vencido</option>
              <option value="ate_7">Vence em até 7 dias</option>
              <option value="de_8_a_15">Vence entre 8 e 15 dias</option>
              <option value="de_16_a_30">Vence entre 16 e 30 dias</option>
              <option value="de_31_a_60">Vence entre 31 e 60 dias</option>
              <option value="acima_60">Superior a 60 dias</option>
            </select>
          </div>

          <div className="min-w-[180px]">
            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
              Depósito / Loja
            </label>
            <select
              value={String(depositoId)}
              onChange={(e) => {
                const val = e.target.value;
                setDepositoId(
                  val === 'comerciais' || val === 'todos' ? val : Number(val),
                );
                setPage(1);
              }}
              className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
            >
              <option value="comerciais">Lojas comerciais (ALTERNATIVA + OPD)</option>
              <option value="todos">Todos os depósitos e locais internos</option>
              {(data?.depositos || []).map((dep) => (
                <option key={dep.depositoId} value={dep.depositoId}>
                  {dep.nome}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5 ml-auto">
            <button
              type="button"
              onClick={handleReset}
              className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
            >
              <Eraser className="w-3.5 h-3.5" />
              <span>Limpar filtros</span>
            </button>

            <button
              type="submit"
              disabled={loading}
              className="h-9 px-3.5 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Atualizar</span>
            </button>
          </div>
        </div>

        {/* Faixa de datas de vencimento + atalhos */}
        <div className="flex flex-wrap items-end justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="flex flex-wrap items-end gap-2.5">
            <div>
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                Validade de
              </label>
              <input
                type="date"
                value={dataInicio || ''}
                onChange={(e) => {
                  setDataInicio(e.target.value || undefined);
                  setPage(1);
                }}
                className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                Validade até
              </label>
              <input
                type="date"
                value={dataFim || ''}
                onChange={(e) => {
                  setDataFim(e.target.value || undefined);
                  setPage(1);
                }}
                className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs tabular-nums"
              />
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer select-none pb-0.5">
            <input
              type="checkbox"
              checked={includeZeroBalance}
              onChange={(e) => {
                setIncludeZeroBalance(e.target.checked);
                setPage(1);
              }}
              className="rounded border-slate-300"
            />
            <span>Incluir lotes com saldo zerado</span>
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400 mr-1">
            <Calendar className="w-3 h-3" />
            Janela de vencimento:
          </span>
          {VALIDITY_WINDOWS.map((win) => {
            const dates = getValidityWindowDates(win.id);
            const active =
              (dates.dataInicio || undefined) === (dataInicio || undefined) &&
              (dates.dataFim || undefined) === (dataFim || undefined);
            return (
              <button
                key={win.id}
                type="button"
                onClick={() => {
                  setDataInicio(dates.dataInicio);
                  setDataFim(dates.dataFim);
                  setPage(1);
                }}
                className={`h-7 px-2.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-slate-900 text-white dark:bg-blue-600'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {win.label}
              </button>
            );
          })}
        </div>
      </form>

      {error && (
        <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {/* 6 Indicadores de Validade */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <KpiCard
          label="Lotes vencidos"
          value={loading && !kpis ? '...' : formatNumberBR(kpis?.produtosVencidos, 0)}
          tone="text-red-700 dark:text-red-400"
        />
        <KpiCard
          label="Vencem em até 7 dias"
          value={loading && !kpis ? '...' : formatNumberBR(kpis?.vencem7Dias, 0)}
          tone="text-orange-700 dark:text-orange-400"
        />
        <KpiCard
          label="Vencem em até 15 dias"
          value={loading && !kpis ? '...' : formatNumberBR(kpis?.vencem15Dias, 0)}
          tone="text-amber-700 dark:text-amber-400"
        />
        <KpiCard
          label="Vencem em até 30 dias"
          value={loading && !kpis ? '...' : formatNumberBR(kpis?.vencem30Dias, 0)}
          tone="text-yellow-700 dark:text-yellow-400"
        />
        <KpiCard
          label="Vencem em até 60 dias"
          value={loading && !kpis ? '...' : formatNumberBR(kpis?.vencem60Dias, 0)}
          tone="text-blue-700 dark:text-blue-400"
        />
        <KpiCard
          label="Valor em risco (até 30d)"
          value={loading && !kpis ? '...' : formatCurrencyBRL(kpis?.valorFinanceiroEmRisco)}
          hint="Vencidos ou próximos 30 dias"
          tone="text-red-700 dark:text-red-400"
        />
      </div>

      {/* Tabela de lotes e validades */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CalendarClock className="w-4 h-4 text-slate-500" />
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Lotes e Datas de Vencimento
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Clique em qualquer item para consultar todos os lotes vinculados ao produto.
              </p>
            </div>
          </div>
          <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {data ? `${formatNumberBR(data.total, 0)} lote(s)` : ''}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/50 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                <th className="px-3.5 py-2.5">
                  <button
                    type="button"
                    onClick={() => handleSort('nome')}
                    className="inline-flex items-center gap-1 cursor-pointer hover:text-slate-900 dark:hover:text-white"
                  >
                    <span>Produto</span>
                    {renderSortIcon('nome')}
                  </button>
                </th>
                <th className="px-3.5 py-2.5">Código</th>
                <th className="px-3.5 py-2.5">Lote</th>
                <th className="px-3.5 py-2.5">
                  <button
                    type="button"
                    onClick={() => handleSort('validade')}
                    className="inline-flex items-center gap-1 cursor-pointer hover:text-slate-900 dark:hover:text-white"
                  >
                    <span>Validade</span>
                    {renderSortIcon('validade')}
                  </button>
                </th>
                <th className="px-3.5 py-2.5 text-right">
                  <button
                    type="button"
                    onClick={() => handleSort('quantidade')}
                    className="inline-flex items-center gap-1 cursor-pointer hover:text-slate-900 dark:hover:text-white ml-auto"
                  >
                    <span>Qtd disponível</span>
                    {renderSortIcon('quantidade')}
                  </button>
                </th>
                <th className="px-3.5 py-2.5 text-right">Custo unit.</th>
                <th className="px-3.5 py-2.5 text-right">
                  <button
                    type="button"
                    onClick={() => handleSort('valor')}
                    className="inline-flex items-center gap-1 cursor-pointer hover:text-slate-900 dark:hover:text-white ml-auto"
                  >
                    <span>Valor estimado</span>
                    {renderSortIcon('valor')}
                  </button>
                </th>
                <th className="px-3.5 py-2.5">Fornecedor</th>
                <th className="px-3.5 py-2.5">Depósito</th>
                <th className="px-3.5 py-2.5">Situação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading && (
                <tr>
                  <td colSpan={10} className="px-4 py-12 text-center text-slate-500 dark:text-slate-400">
                    Consultando lotes e validades...
                  </td>
                </tr>
              )}

              {!loading && data && data.items.length === 0 && (
                <tr>
                  <td colSpan={10} className="px-4 py-12 text-center text-slate-500 dark:text-slate-400">
                    Nenhum lote encontrado com os filtros aplicados.
                  </td>
                </tr>
              )}

              {!loading &&
                data?.items.map((item) => {
                  const rowTint =
                    item.situacaoValidade === 'vencido'
                      ? 'bg-red-50/45 dark:bg-red-950/20'
                      : item.situacaoValidade === 'ate_7'
                        ? 'bg-orange-50/45 dark:bg-orange-950/20'
                        : item.situacaoValidade === 'de_8_a_15'
                          ? 'bg-amber-50/35 dark:bg-amber-950/15'
                          : '';

                  return (
                    <tr
                      key={item.loteId}
                      onClick={() => onSelectProduct(item.produtoId)}
                      className={`hover:bg-blue-50/50 dark:hover:bg-slate-800/60 cursor-pointer transition-colors ${rowTint}`}
                    >
                      <td className="px-3.5 py-2.5 max-w-[230px]">
                        <div className="font-medium text-slate-900 dark:text-slate-100 truncate">
                          {item.nome}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {item.unidade}
                        </div>
                      </td>
                      <td className="px-3.5 py-2.5 font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {item.codigo}
                      </td>
                      <td className="px-3.5 py-2.5 font-mono font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {item.lote}
                      </td>
                      <td className="px-3.5 py-2.5 tabular-nums whitespace-nowrap">
                        <div className="font-medium text-slate-900 dark:text-slate-100">
                          {formatDateSP(item.dataValidade, timezone)}
                        </div>
                        {item.diasParaVencer !== null && (
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {item.diasParaVencer < 0
                              ? `Há ${formatNumberBR(Math.abs(item.diasParaVencer), 0)} dia(s)`
                              : item.diasParaVencer === 0
                                ? 'Vence hoje'
                                : `Em ${formatNumberBR(item.diasParaVencer, 0)} dia(s)`}
                          </div>
                        )}
                      </td>
                      <td className="px-3.5 py-2.5 text-right font-semibold tabular-nums whitespace-nowrap">
                        {formatNumberBR(item.quantidadeDisponivel)} {item.unidade}
                      </td>
                      <td className="px-3.5 py-2.5 text-right tabular-nums whitespace-nowrap">
                        {item.custoUnitario !== null ? formatCurrencyBRL(item.custoUnitario) : '—'}
                      </td>
                      <td className="px-3.5 py-2.5 text-right font-semibold tabular-nums whitespace-nowrap">
                        {formatCurrencyBRL(item.valorTotalLote)}
                      </td>
                      <td className="px-3.5 py-2.5 max-w-[180px] truncate text-slate-700 dark:text-slate-300">
                        {item.fornecedorNome || 'Não identificado'}
                      </td>
                      <td className="px-3.5 py-2.5 whitespace-nowrap text-slate-600 dark:text-slate-300">
                        {item.depositoNome}
                      </td>
                      <td
                        className={`px-3.5 py-2.5 whitespace-nowrap ${VALIDITY_STATUS_STYLE[item.situacaoValidade]}`}
                      >
                        {item.situacaoLabel}
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>

        {data && data.totalPages > 1 && (
          <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
            <span className="tabular-nums">
              Página {data.page} de {data.totalPages} ({formatNumberBR(data.total, 0)} registros)
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={data.page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="h-8 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Anterior</span>
              </button>
              <button
                type="button"
                disabled={data.page >= data.totalPages}
                onClick={() => setPage((p) => Math.min(data.totalPages, p + 1))}
                className="h-8 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
              >
                <span>Próxima</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function KpiCard({
  label,
  value,
  hint,
  tone,
}: {
  label: string;
  value: string;
  hint?: string;
  tone?: string;
}) {
  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
      <div className="text-xs font-medium text-slate-500 dark:text-slate-400">{label}</div>
      <div
        className={`text-xl font-bold mt-1 tabular-nums ${
          tone || 'text-slate-900 dark:text-slate-100'
        }`}
      >
        {value}
      </div>
      {hint && <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">{hint}</div>}
    </div>
  );
}
