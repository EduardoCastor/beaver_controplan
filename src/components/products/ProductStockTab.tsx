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
  Warehouse,
} from 'lucide-react';
import { productApiClient } from '../../services/productApiClient';
import type {
  ProductStockResponse,
  ProductStockSortBy,
  StockStatusCategory,
} from '../../types/products';
import {
  formatCurrencyBRL,
  formatDateTimeSP,
  formatNumberBR,
} from '../../utils/formatters';

interface ProductStockTabProps {
  timezone: string;
  onSelectProduct: (produtoId: number) => void;
}

const STOCK_STATUS_STYLE: Record<StockStatusCategory, string> = {
  normal: 'text-emerald-700 dark:text-emerald-400 font-medium',
  baixo: 'text-amber-700 dark:text-amber-400 font-semibold',
  sem_estoque: 'text-red-700 dark:text-red-400 font-semibold',
  sem_minimo: 'text-slate-600 dark:text-slate-400 font-medium',
};

export function ProductStockTab({ timezone, onSelectProduct }: ProductStockTabProps) {
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [categoria, setCategoria] = useState('todas');
  const [situacao, setSituacao] = useState<StockStatusCategory | 'todas'>('todas');
  const [depositoId, setDepositoId] = useState<number | 'todos' | 'comerciais'>('comerciais');
  const [onlyActive, setOnlyActive] = useState(true);
  const [sortBy, setSortBy] = useState<ProductStockSortBy>('quantidade');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);

  const [data, setData] = useState<ProductStockResponse | null>(null);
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
        const res = await productApiClient.getStock({
          search: debouncedSearch || undefined,
          categoria,
          situacao,
          depositoId,
          onlyActive,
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
              : 'Não foi possível carregar a posição atual de estoque.',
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
    categoria,
    situacao,
    depositoId,
    onlyActive,
    sortBy,
    sortDir,
    page,
    reloadTick,
  ]);

  function handleReset() {
    setSearchInput('');
    setDebouncedSearch('');
    setCategoria('todas');
    setSituacao('todas');
    setDepositoId('comerciais');
    setOnlyActive(true);
    setSortBy('quantidade');
    setSortDir('desc');
    setPage(1);
  }

  function handleSort(col: ProductStockSortBy) {
    if (sortBy === col) {
      setSortDir((prev) => (prev === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortBy(col);
      setSortDir(col === 'nome' || col === 'codigo' ? 'asc' : 'desc');
    }
    setPage(1);
  }

  function renderSortIcon(col: ProductStockSortBy) {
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

  return (
    <div className="space-y-4">
      {/* Aviso explícito de posição atual (sem filtro por período) */}
      <div className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300">
        <span className="inline-flex items-center gap-2">
          <Info className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
          <span>
            <strong>Posição atual do estoque:</strong> os saldos abaixo representam a disponibilidade neste momento e não dependem de seleção de período.
          </span>
        </span>
        {data?.posicaoAtualEm && (
          <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            Consultado em {formatDateTimeSP(data.posicaoAtualEm, timezone)}
          </span>
        )}
      </div>

      {/* Filtros de estoque */}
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

          <div className="min-w-[170px]">
            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
              Categoria
            </label>
            <select
              value={categoria}
              onChange={(e) => {
                setCategoria(e.target.value);
                setPage(1);
              }}
              className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
            >
              <option value="todas">Todas as categorias</option>
              {(data?.categorias || []).map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div className="min-w-[180px]">
            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
              Situação do estoque
            </label>
            <select
              value={situacao}
              onChange={(e) => {
                setSituacao(e.target.value as StockStatusCategory | 'todas');
                setPage(1);
              }}
              className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
            >
              <option value="todas">Todas as situações</option>
              <option value="normal">Estoque normal</option>
              <option value="baixo">Estoque baixo</option>
              <option value="sem_estoque">Sem estoque</option>
              <option value="sem_minimo">Sem estoque mínimo definido</option>
            </select>
          </div>

          <div className="min-w-[200px]">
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

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
          <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={!onlyActive}
              onChange={(e) => {
                setOnlyActive(!e.target.checked);
                setPage(1);
              }}
              className="rounded border-slate-300"
            />
            <span>Incluir produtos inativos</span>
          </label>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            Clique em qualquer produto para consultar saldo por depósito e histórico de movimentações
          </span>
        </div>
      </form>

      {error && (
        <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {/* 5 Indicadores de Estoque */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <KpiCard
          label="Produtos cadastrados"
          value={loading && !kpis ? '...' : formatNumberBR(kpis?.totalProdutosCadastrados, 0)}
        />
        <KpiCard
          label="Com estoque disponível"
          value={loading && !kpis ? '...' : formatNumberBR(kpis?.produtosComEstoque, 0)}
          tone="text-emerald-700 dark:text-emerald-400"
        />
        <KpiCard
          label="Com estoque baixo"
          value={loading && !kpis ? '...' : formatNumberBR(kpis?.produtosEstoqueBaixo, 0)}
          tone="text-amber-700 dark:text-amber-400"
        />
        <KpiCard
          label="Sem estoque"
          value={loading && !kpis ? '...' : formatNumberBR(kpis?.produtosSemEstoque, 0)}
          tone="text-red-700 dark:text-red-400"
        />
        <KpiCard
          label="Valor total estimado"
          value={loading && !kpis ? '...' : formatCurrencyBRL(kpis?.valorTotalEstimadoEstoque)}
          hint="Custo unitário x saldo atual"
        />
      </div>

      {/* Tabela principal de estoque */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Warehouse className="w-4 h-4 text-slate-500" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Posição Atual por Produto
            </h2>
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
                <th className="px-3.5 py-2.5">
                  <button
                    type="button"
                    onClick={() => handleSort('codigo')}
                    className="inline-flex items-center gap-1 cursor-pointer hover:text-slate-900 dark:hover:text-white"
                  >
                    <span>Código</span>
                    {renderSortIcon('codigo')}
                  </button>
                </th>
                <th className="px-3.5 py-2.5">Categoria</th>
                <th className="px-3.5 py-2.5">Un.</th>
                <th className="px-3.5 py-2.5 text-right">
                  <button
                    type="button"
                    onClick={() => handleSort('quantidade')}
                    className="inline-flex items-center gap-1 cursor-pointer hover:text-slate-900 dark:hover:text-white ml-auto"
                  >
                    <span>Estoque atual</span>
                    {renderSortIcon('quantidade')}
                  </button>
                </th>
                <th className="px-3.5 py-2.5 text-right">Mínimo</th>
                <th className="px-3.5 py-2.5 text-right">Máximo</th>
                <th className="px-3.5 py-2.5 text-right">Custo unit.</th>
                <th className="px-3.5 py-2.5 text-right">
                  <button
                    type="button"
                    onClick={() => handleSort('valorTotal')}
                    className="inline-flex items-center gap-1 cursor-pointer hover:text-slate-900 dark:hover:text-white ml-auto"
                  >
                    <span>Valor em estoque</span>
                    {renderSortIcon('valorTotal')}
                  </button>
                </th>
                <th className="px-3.5 py-2.5">Localização / Depósito</th>
                <th className="px-3.5 py-2.5">Situação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading && (
                <tr>
                  <td colSpan={11} className="px-4 py-12 text-center text-slate-500 dark:text-slate-400">
                    Consultando saldos de estoque...
                  </td>
                </tr>
              )}

              {!loading && data && data.items.length === 0 && (
                <tr>
                  <td colSpan={11} className="px-4 py-12 text-center text-slate-500 dark:text-slate-400">
                    Nenhum produto encontrado com os filtros aplicados.
                  </td>
                </tr>
              )}

              {!loading &&
                data?.items.map((item) => (
                  <tr
                    key={item.produtoId}
                    onClick={() => onSelectProduct(item.produtoId)}
                    className={`hover:bg-blue-50/50 dark:hover:bg-slate-800/60 cursor-pointer transition-colors ${
                      item.situacaoEstoque === 'sem_estoque'
                        ? 'bg-red-50/30 dark:bg-red-950/10'
                        : item.situacaoEstoque === 'baixo'
                          ? 'bg-amber-50/30 dark:bg-amber-950/10'
                          : ''
                    }`}
                  >
                    <td className="px-3.5 py-2.5 max-w-[240px]">
                      <div className="font-medium text-slate-900 dark:text-slate-100 truncate">
                        {item.nome}
                      </div>
                      {!item.ativo && (
                        <div className="text-[11px] text-slate-400">Produto inativo</div>
                      )}
                    </td>
                    <td className="px-3.5 py-2.5 font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {item.codigo}
                    </td>
                    <td className="px-3.5 py-2.5 text-slate-600 dark:text-slate-300 max-w-[140px] truncate">
                      {item.categoria}
                    </td>
                    <td className="px-3.5 py-2.5 text-slate-600 dark:text-slate-400 whitespace-nowrap">
                      {item.unidade}
                    </td>
                    <td className="px-3.5 py-2.5 text-right font-semibold tabular-nums whitespace-nowrap">
                      {formatNumberBR(item.estoqueAtual)}
                    </td>
                    <td className="px-3.5 py-2.5 text-right tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {item.estoqueMinimo !== null ? formatNumberBR(item.estoqueMinimo) : '—'}
                    </td>
                    <td className="px-3.5 py-2.5 text-right tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {item.estoqueMaximo !== null ? formatNumberBR(item.estoqueMaximo) : '—'}
                    </td>
                    <td className="px-3.5 py-2.5 text-right tabular-nums whitespace-nowrap">
                      {item.custoUnitario !== null ? formatCurrencyBRL(item.custoUnitario) : '—'}
                    </td>
                    <td className="px-3.5 py-2.5 text-right font-semibold tabular-nums whitespace-nowrap">
                      {formatCurrencyBRL(item.valorTotalEstoque)}
                    </td>
                    <td className="px-3.5 py-2.5 max-w-[180px] truncate text-slate-600 dark:text-slate-300">
                      {item.depositoNome}
                      {item.localizacao ? ` · ${item.localizacao}` : ''}
                    </td>
                    <td
                      className={`px-3.5 py-2.5 whitespace-nowrap ${STOCK_STATUS_STYLE[item.situacaoEstoque]}`}
                    >
                      {item.situacaoLabel}
                    </td>
                  </tr>
                ))}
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
