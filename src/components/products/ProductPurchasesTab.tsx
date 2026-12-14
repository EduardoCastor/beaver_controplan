import { useEffect, useState, type FormEvent } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Eraser,
  Info,
  RefreshCw,
  Search,
  ShoppingCart,
} from 'lucide-react';
import { productApiClient } from '../../services/productApiClient';
import type {
  ProductPurchaseSortBy,
  ProductPurchasesResponse,
} from '../../types/products';
import {
  formatCurrencyBRL,
  formatDateSP,
  formatNumberBR,
  getDateInputValue,
} from '../../utils/formatters';
import { ProductPeriodFilterBar } from './ProductPeriodFilterBar';

interface ProductPurchasesTabProps {
  timezone: string;
  onSelectProduct: (produtoId: number) => void;
}

export function ProductPurchasesTab({ timezone, onSelectProduct }: ProductPurchasesTabProps) {
  const [dataInicio, setDataInicio] = useState<string | undefined>(() => getDateInputValue(-89));
  const [dataFim, setDataFim] = useState<string | undefined>(() => getDateInputValue(0));
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [fornecedorId, setFornecedorId] = useState<number | 'todos'>('todos');
  const [scope, setScope] = useState<'historico' | 'periodo'>('historico');
  const [includeWithoutPurchase, setIncludeWithoutPurchase] = useState(false);
  const [sortBy, setSortBy] = useState<ProductPurchaseSortBy>('data');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);

  const [data, setData] = useState<ProductPurchasesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const res = await productApiClient.getPurchases({
          dataInicio,
          dataFim,
          search: debouncedSearch || undefined,
          fornecedorId,
          scope,
          includeWithoutPurchase,
          sortBy,
          sortDir,
          page,
          pageSize: 20,
        });
        if (!cancelled) {
          setData(res);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : 'Não foi possível carregar as informações de compras dos produtos.',
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [
    dataInicio,
    dataFim,
    debouncedSearch,
    fornecedorId,
    scope,
    includeWithoutPurchase,
    sortBy,
    sortDir,
    page,
    reloadTick,
  ]);

  function handleReset() {
    setDataInicio(getDateInputValue(-89));
    setDataFim(getDateInputValue(0));
    setSearchInput('');
    setDebouncedSearch('');
    setFornecedorId('todos');
    setScope('historico');
    setIncludeWithoutPurchase(false);
    setSortBy('data');
    setSortDir('desc');
    setPage(1);
  }

  function handleSort(col: ProductPurchaseSortBy) {
    if (sortBy === col) {
      setSortDir((prev) => (prev === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortBy(col);
      setSortDir(col === 'nome' ? 'asc' : 'desc');
    }
    setPage(1);
  }

  function renderSortIcon(col: ProductPurchaseSortBy) {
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

  const kpis = data?.kpis;
  const maxSupplierValue = Math.max(
    1,
    ...(data?.topFornecedoresPeriodo || []).map((f) => f.valorTotal),
  );

  return (
    <div className="space-y-4">
      {/* Barra de filtros */}
      <form
        onSubmit={handleFormSubmit}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3"
      >
        <div className="flex flex-wrap items-end gap-2.5">
          <div className="flex-1 min-w-[220px]">
            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
              Produto ou Código
            </label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder="Buscar por nome ou código do produto..."
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                className="w-full h-9 pl-8 pr-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
              />
            </div>
          </div>

          <div className="min-w-[210px]">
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

          <div>
            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
              Exibição da tabela
            </label>
            <select
              value={scope}
              onChange={(e) => {
                setScope(e.target.value as 'historico' | 'periodo');
                setPage(1);
              }}
              className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
            >
              <option value="historico">Última compra do produto (histórico completo)</option>
              <option value="periodo">Somente compras dentro do período</option>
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

        <div className="flex flex-wrap items-end justify-between gap-3 pt-1 border-t border-slate-100 dark:border-slate-800">
          <ProductPeriodFilterBar
            dataInicio={dataInicio}
            dataFim={dataFim}
            label="Período das compras:"
            onChangeDates={(next) => {
              setDataInicio(next.dataInicio);
              setDataFim(next.dataFim);
              setPage(1);
            }}
          />

          <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer select-none pb-0.5">
            <input
              type="checkbox"
              checked={includeWithoutPurchase}
              onChange={(e) => {
                setIncludeWithoutPurchase(e.target.checked);
                setPage(1);
              }}
              className="rounded border-slate-300"
            />
            <span>Incluir produtos sem compra registrada</span>
          </label>
        </div>
      </form>

      {error && (
        <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {/* 5 Indicadores do Período */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <KpiCard
          label="Valor total comprado (período)"
          value={loading && !kpis ? '...' : formatCurrencyBRL(kpis?.valorTotalComprasPeriodo)}
        />
        <KpiCard
          label="Produtos comprados"
          value={loading && !kpis ? '...' : formatNumberBR(kpis?.produtosCompradosQtd, 0)}
          hint="Itens distintos no período"
        />
        <KpiCard
          label="Número de fornecedores"
          value={loading && !kpis ? '...' : formatNumberBR(kpis?.numeroFornecedores, 0)}
          hint="Fornecedores com entrada no período"
        />
        <KpiCard
          label="Compras realizadas"
          value={loading && !kpis ? '...' : formatNumberBR(kpis?.quantidadeComprasRealizadas, 0)}
          hint="Notas de compra válidas no período"
        />
        <KpiCard
          label="Valor médio por compra"
          value={loading && !kpis ? '...' : formatCurrencyBRL(kpis?.valorMedioCompras)}
          hint="Média por nota de entrada"
        />
      </div>

      {/* Resumo visual de fornecedores no período */}
      {data && data.topFornecedoresPeriodo.length > 0 && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Principais Fornecedores no Período
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Participação pelo valor total de compras entre {formatDateSP(data.period.dataInicio, timezone)} e{' '}
                {formatDateSP(data.period.dataFim, timezone)}.
              </p>
            </div>
            <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
              <Info className="w-3.5 h-3.5" />
              Clique em um produto abaixo para ver todo o histórico de compras
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
            {data.topFornecedoresPeriodo.slice(0, 8).map((sup) => {
              const pct = Math.max(4, Math.round((sup.valorTotal / maxSupplierValue) * 100));
              return (
                <button
                  key={sup.fornecedorId}
                  type="button"
                  onClick={() => {
                    setFornecedorId(
                      fornecedorId === sup.fornecedorId ? 'todos' : sup.fornecedorId,
                    );
                    setPage(1);
                  }}
                  className={`text-left p-3 rounded-lg border transition-colors cursor-pointer ${
                    fornecedorId === sup.fornecedorId
                      ? 'border-blue-600 bg-blue-50/50 dark:bg-blue-950/20'
                      : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                  }`}
                >
                  <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {sup.fornecedorNome}
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      {formatCurrencyBRL(sup.valorTotal)}
                    </span>
                    <span>
                      {formatNumberBR(sup.comprasQtd, 0)}{' '}
                      {sup.comprasQtd === 1 ? 'compra' : 'compras'}
                    </span>
                  </div>
                  <div className="mt-2 h-1.5 rounded bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-slate-900 dark:bg-blue-500 rounded"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Tabela principal de últimas compras por produto */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShoppingCart className="w-4 h-4 text-slate-500" />
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Últimas Compras por Produto
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {scope === 'historico'
                  ? 'Exibe a última compra registrada no histórico completo de cada produto.'
                  : 'Exibe a última compra de cada produto dentro do período selecionado.'}
              </p>
            </div>
          </div>
          <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {data ? `${formatNumberBR(data.total, 0)} produto(s)` : ''}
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
                <th className="px-3.5 py-2.5">
                  <button
                    type="button"
                    onClick={() => handleSort('data')}
                    className="inline-flex items-center gap-1 cursor-pointer hover:text-slate-900 dark:hover:text-white"
                  >
                    <span>Última Compra</span>
                    {renderSortIcon('data')}
                  </button>
                </th>
                <th className="px-3.5 py-2.5">Fornecedor</th>
                <th className="px-3.5 py-2.5 text-right">
                  <button
                    type="button"
                    onClick={() => handleSort('quantidade')}
                    className="inline-flex items-center gap-1 cursor-pointer hover:text-slate-900 dark:hover:text-white ml-auto"
                  >
                    <span>Quantidade</span>
                    {renderSortIcon('quantidade')}
                  </button>
                </th>
                <th className="px-3.5 py-2.5 text-right">Valor unitário</th>
                <th className="px-3.5 py-2.5 text-right">
                  <button
                    type="button"
                    onClick={() => handleSort('valor')}
                    className="inline-flex items-center gap-1 cursor-pointer hover:text-slate-900 dark:hover:text-white ml-auto"
                  >
                    <span>Valor total</span>
                    {renderSortIcon('valor')}
                  </button>
                </th>
                <th className="px-3.5 py-2.5">Documento</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading && (
                <tr>
                  <td colSpan={8} className="px-4 py-12 text-center text-slate-500 dark:text-slate-400">
                    Carregando últimas compras dos produtos...
                  </td>
                </tr>
              )}

              {!loading && data && data.items.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-4 py-12 text-center text-slate-500 dark:text-slate-400">
                    Nenhum produto encontrado com os filtros aplicados.
                  </td>
                </tr>
              )}

              {!loading &&
                data?.items.map((item) => (
                  <tr
                    key={item.produtoId}
                    onClick={() => onSelectProduct(item.produtoId)}
                    className="hover:bg-blue-50/50 dark:hover:bg-slate-800/60 cursor-pointer transition-colors"
                  >
                    <td className="px-3.5 py-2.5 max-w-[280px]">
                      <div className="font-medium text-slate-900 dark:text-slate-100 truncate">
                        {item.nome}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {item.categoria} · {item.unidade}
                      </div>
                    </td>
                    <td className="px-3.5 py-2.5 font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {item.codigo}
                    </td>
                    <td className="px-3.5 py-2.5 tabular-nums whitespace-nowrap">
                      {item.dataUltimaCompra ? (
                        <div>
                          <div className="font-medium text-slate-900 dark:text-slate-100">
                            {formatDateSP(item.dataUltimaCompra, timezone)}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {formatNumberBR(item.totalComprasHistorico, 0)}{' '}
                            {item.totalComprasHistorico === 1 ? 'entrada' : 'entradas'}
                          </div>
                        </div>
                      ) : (
                        <span className="text-slate-400 dark:text-slate-500">Sem compra registrada</span>
                      )}
                    </td>
                    <td className="px-3.5 py-2.5 max-w-[220px] truncate text-slate-700 dark:text-slate-300">
                      {item.fornecedorNome || '—'}
                    </td>
                    <td className="px-3.5 py-2.5 text-right tabular-nums whitespace-nowrap">
                      {item.quantidadeComprada !== null
                        ? `${formatNumberBR(item.quantidadeComprada)} ${item.unidade}`
                        : '—'}
                    </td>
                    <td className="px-3.5 py-2.5 text-right tabular-nums whitespace-nowrap">
                      {item.valorUnitario !== null ? formatCurrencyBRL(item.valorUnitario) : '—'}
                    </td>
                    <td className="px-3.5 py-2.5 text-right font-semibold tabular-nums whitespace-nowrap">
                      {item.valorTotalCompra !== null
                        ? formatCurrencyBRL(item.valorTotalCompra)
                        : '—'}
                    </td>
                    <td className="px-3.5 py-2.5 font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {item.numeroDocumento || '—'}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>

        {/* Paginação */}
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

function KpiCard({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
      <div className="text-xs font-medium text-slate-500 dark:text-slate-400">{label}</div>
      <div className="text-xl font-bold text-slate-900 dark:text-slate-100 mt-1 tabular-nums">
        {value}
      </div>
      {hint && <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">{hint}</div>}
    </div>
  );
}
