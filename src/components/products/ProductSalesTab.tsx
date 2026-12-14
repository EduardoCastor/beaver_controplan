import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eraser,
  Info,
  RefreshCw,
  RotateCcw,
  Search,
  TrendingUp,
} from 'lucide-react';
import { productApiClient } from '../../services/productApiClient';
import type { CatalogosMeta } from '../../types/erp';
import type { ProductSaleSortBy, ProductSalesResponse } from '../../types/products';
import {
  formatCurrencyBRL,
  formatDateSP,
  formatNumberBR,
  getDateInputValue,
} from '../../utils/formatters';
import { ProductPeriodFilterBar } from './ProductPeriodFilterBar';

interface ProductSalesTabProps {
  catalogs: CatalogosMeta | null;
  defaultBillingStatuses: string[];
  isAdmin: boolean;
  timezone: string;
  onSaveDefaultBillingStatuses?: (codes: string[]) => Promise<void>;
  onSelectProduct: (produtoId: number) => void;
}

const EXCLUDED_BILLING_CODES = new Set(['CN', 'CE', 'DV', 'AD']);

const INACTIVITY_OPTIONS: Array<{ value: number; label: string }> = [
  { value: 0, label: 'Todos' },
  { value: 15, label: 'Sem venda há +15 dias' },
  { value: 30, label: 'Sem venda há +30 dias' },
  { value: 60, label: 'Sem venda há +60 dias' },
  { value: 90, label: 'Sem venda há +90 dias' },
  { value: 180, label: 'Sem venda há +180 dias' },
];

export function ProductSalesTab({
  catalogs,
  defaultBillingStatuses,
  isAdmin,
  timezone,
  onSaveDefaultBillingStatuses,
  onSelectProduct,
}: ProductSalesTabProps) {
  const [dataInicio, setDataInicio] = useState<string | undefined>(() => getDateInputValue(-29));
  const [dataFim, setDataFim] = useState<string | undefined>(() => getDateInputValue(0));
  const [lojaId, setLojaId] = useState<number | 'todas'>('todas');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [clienteInput, setClienteInput] = useState('');
  const [debouncedCliente, setDebouncedCliente] = useState('');
  const [minInactiveDays, setMinInactiveDays] = useState(0);
  const [includeWithoutSales, setIncludeWithoutSales] = useState(false);
  const [billingStatuses, setBillingStatuses] = useState<string[] | undefined>(undefined);
  const [sortBy, setSortBy] = useState<ProductSaleSortBy>('ultimaVenda');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);

  const [billingMenuOpen, setBillingMenuOpen] = useState(false);
  const [draftBilling, setDraftBilling] = useState<string[]>(defaultBillingStatuses);
  const [savingDefault, setSavingDefault] = useState(false);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  const [data, setData] = useState<ProductSalesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    setDraftBilling(billingStatuses !== undefined ? billingStatuses : defaultBillingStatuses);
  }, [billingStatuses, defaultBillingStatuses]);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setBillingMenuOpen(false);
      }
    }
    if (billingMenuOpen) {
      document.addEventListener('mousedown', handleOutside);
      return () => document.removeEventListener('mousedown', handleOutside);
    }
  }, [billingMenuOpen]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setDebouncedCliente(clienteInput.trim());
      setPage(1);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput, clienteInput]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const res = await productApiClient.getSales({
          dataInicio,
          dataFim,
          lojaId,
          search: debouncedSearch || undefined,
          clienteBusca: debouncedCliente || undefined,
          minInactiveDays: minInactiveDays > 0 ? minInactiveDays : undefined,
          includeWithoutSales,
          billingStatuses,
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
              : 'Não foi possível carregar as informações de vendas dos produtos.',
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
    dataInicio,
    dataFim,
    lojaId,
    debouncedSearch,
    debouncedCliente,
    minInactiveDays,
    includeWithoutSales,
    billingStatuses,
    defaultBillingStatuses,
    sortBy,
    sortDir,
    page,
    reloadTick,
  ]);

  const effectiveBillingCodes =
    billingStatuses !== undefined ? billingStatuses : defaultBillingStatuses;

  const eligibleStatuses = (catalogs?.statusCatalogo || []).filter(
    (s) => !EXCLUDED_BILLING_CODES.has(s.cdStatus.toUpperCase()),
  );

  function toggleBillingCode(code: string) {
    const upper = code.toUpperCase();
    if (EXCLUDED_BILLING_CODES.has(upper)) return;
    const set = new Set(draftBilling.map((c) => c.toUpperCase()));
    if (set.has(upper)) {
      set.delete(upper);
    } else {
      set.add(upper);
    }
    setDraftBilling(Array.from(set));
  }

  async function handleSaveAsDefault() {
    if (!onSaveDefaultBillingStatuses) return;
    setSavingDefault(true);
    try {
      await onSaveDefaultBillingStatuses(draftBilling);
      setBillingStatuses(draftBilling);
      setBillingMenuOpen(false);
      setPage(1);
    } finally {
      setSavingDefault(false);
    }
  }

  function handleReset() {
    setDataInicio(getDateInputValue(-29));
    setDataFim(getDateInputValue(0));
    setLojaId('todas');
    setSearchInput('');
    setDebouncedSearch('');
    setClienteInput('');
    setDebouncedCliente('');
    setMinInactiveDays(0);
    setIncludeWithoutSales(false);
    setBillingStatuses(undefined);
    setSortBy('ultimaVenda');
    setSortDir('desc');
    setPage(1);
  }

  function handleSort(col: ProductSaleSortBy) {
    if (sortBy === col) {
      setSortDir((prev) => (prev === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortBy(col);
      setSortDir(col === 'nome' ? 'asc' : 'desc');
    }
    setPage(1);
  }

  function renderSortIcon(col: ProductSaleSortBy) {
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
  const maxProductRev = Math.max(
    1,
    ...(data?.topProdutosPeriodo || []).map((p) => p.faturamento),
  );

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

          <div className="min-w-[180px]">
            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
              Cliente comprador
            </label>
            <input
              type="text"
              placeholder="Nome ou código do cliente..."
              value={clienteInput}
              onChange={(e) => setClienteInput(e.target.value)}
              className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
            />
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
              Loja / Origem
            </label>
            <select
              value={String(lojaId)}
              onChange={(e) => {
                setLojaId(e.target.value === 'todas' ? 'todas' : Number(e.target.value));
                setPage(1);
              }}
              className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
            >
              <option value="todas">Todas as lojas (Consolidado)</option>
              <option value="1">ALTERNATIVA</option>
              <option value="2">OPD</option>
            </select>
          </div>

          {/* Seletor de situações Loja 1 */}
          <div className="relative" ref={popoverRef}>
            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
              Situações de Faturamento (Loja 1)
            </label>
            <button
              type="button"
              onClick={() => setBillingMenuOpen((v) => !v)}
              className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <span className="font-semibold text-blue-700 dark:text-blue-400">
                {effectiveBillingCodes.length > 0 ? effectiveBillingCodes.join(', ') : 'Nenhuma'}
              </span>
              <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
            </button>

            {billingMenuOpen && (
              <div className="absolute left-0 sm:left-auto sm:right-0 mt-1.5 z-30 w-80 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-lg p-3 space-y-2.5">
                <div>
                  <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    Critério de Faturamento — ALTERNATIVA
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Escolha quais situações comerciais da Loja ALTERNATIVA contam como venda efetiva. Padrão: CF e EN.
                  </p>
                </div>

                <div className="max-h-56 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg">
                  {eligibleStatuses.map((st) => {
                    const code = st.cdStatus.toUpperCase();
                    const checked = draftBilling.includes(code);
                    return (
                      <label
                        key={st.statusId}
                        className="flex items-center justify-between gap-2 px-2.5 py-1.5 text-xs hover:bg-slate-50 dark:hover:bg-slate-800/60 cursor-pointer"
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleBillingCode(code)}
                            className="rounded border-slate-300"
                          />
                          <span className="font-semibold text-slate-900 dark:text-slate-100 shrink-0">
                            {code}
                          </span>
                          <span className="text-slate-600 dark:text-slate-400 truncate">
                            {st.dsStatus}
                          </span>
                        </span>
                        {checked && <Check className="w-3.5 h-3.5 text-blue-600 shrink-0" />}
                      </label>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setDraftBilling(['CF', 'EN']);
                      setBillingStatuses(['CF', 'EN']);
                      setPage(1);
                    }}
                    className="text-[11px] font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white inline-flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Padrão (CF, EN)</span>
                  </button>

                  <div className="flex items-center gap-1.5">
                    {isAdmin && onSaveDefaultBillingStatuses && (
                      <button
                        type="button"
                        disabled={savingDefault}
                        onClick={() => void handleSaveAsDefault()}
                        className="h-7 px-2 rounded border border-slate-300 dark:border-slate-700 text-[11px] font-medium hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
                      >
                        {savingDefault ? 'Salvando...' : 'Salvar padrão'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setBillingStatuses(draftBilling);
                        setBillingMenuOpen(false);
                        setPage(1);
                      }}
                      className="h-7 px-2.5 rounded bg-slate-900 dark:bg-blue-600 text-white text-[11px] font-medium cursor-pointer"
                    >
                      Aplicar
                    </button>
                  </div>
                </div>
              </div>
            )}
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

        {/* Período dos indicadores de vendas + Inatividade */}
        <div className="flex flex-wrap items-end justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <ProductPeriodFilterBar
            dataInicio={dataInicio}
            dataFim={dataFim}
            label="Período dos indicadores:"
            onChangeDates={(next) => {
              setDataInicio(next.dataInicio);
              setDataFim(next.dataFim);
              setPage(1);
            }}
          />

          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includeWithoutSales}
                onChange={(e) => {
                  setIncludeWithoutSales(e.target.checked);
                  setPage(1);
                }}
                className="rounded border-slate-300"
              />
              <span>Incluir produtos sem venda registrada</span>
            </label>
          </div>
        </div>

        {/* Filtros rápidos de inatividade */}
        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400 mr-1">
            <Clock className="w-3 h-3" />
            Produtos parados:
          </span>
          {INACTIVITY_OPTIONS.map((opt) => {
            const active = minInactiveDays === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => {
                  setMinInactiveDays(opt.value);
                  setPage(1);
                }}
                className={`h-7 px-2.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-slate-900 text-white dark:bg-blue-600'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {opt.label}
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

      {/* 5 KPIs do Período */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <KpiCard
          label="Faturamento no período"
          value={loading && !kpis ? '...' : formatCurrencyBRL(kpis?.faturamentoTotalPeriodo)}
        />
        <KpiCard
          label="Quantidade vendida"
          value={loading && !kpis ? '...' : formatNumberBR(kpis?.quantidadeTotalVendida)}
          hint="Unidades vendidas no período"
        />
        <KpiCard
          label="Produtos vendidos"
          value={loading && !kpis ? '...' : formatNumberBR(kpis?.numeroProdutosVendidos, 0)}
          hint="Itens distintos com saída"
        />
        <KpiCard
          label="Clientes compradores"
          value={loading && !kpis ? '...' : formatNumberBR(kpis?.quantidadeClientesCompradores, 0)}
          hint="Clientes distintos atendidos"
        />
        <KpiCard
          label="Ticket médio por produto"
          value={loading && !kpis ? '...' : formatCurrencyBRL(kpis?.ticketMedioPorProduto)}
          hint="Faturamento médio por item"
        />
      </div>

      {/* Top produtos do período */}
      {data && data.topProdutosPeriodo.length > 0 && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Produtos com Maior Faturamento no Período
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Consolidado ALTERNATIVA e OPD entre {formatDateSP(data.period.dataInicio, timezone)} e{' '}
                {formatDateSP(data.period.dataFim, timezone)}.
              </p>
            </div>
            <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
              <Info className="w-3.5 h-3.5" />
              Clique para abrir histórico completo de vendas
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
            {data.topProdutosPeriodo.slice(0, 8).map((prod) => {
              const pct = Math.max(4, Math.round((prod.faturamento / maxProductRev) * 100));
              return (
                <button
                  key={prod.produtoId}
                  type="button"
                  onClick={() => onSelectProduct(prod.produtoId)}
                  className="text-left p-3 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors cursor-pointer"
                >
                  <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {prod.nome}
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      {formatCurrencyBRL(prod.faturamento)}
                    </span>
                    <span>{formatNumberBR(prod.quantidadeVendida)} un.</span>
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

      {/* Tabela principal: última venda por produto (histórico completo) */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-slate-500" />
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Últimas Vendas por Produto (Histórico Comercial Completo)
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Mostra a última venda registrada de cada produto em todo o histórico, mantendo os filtros de período apenas nos indicadores acima.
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
                    onClick={() => handleSort('ultimaVenda')}
                    className="inline-flex items-center gap-1 cursor-pointer hover:text-slate-900 dark:hover:text-white"
                  >
                    <span>Última Venda</span>
                    {renderSortIcon('ultimaVenda')}
                  </button>
                </th>
                <th className="px-3.5 py-2.5">
                  <button
                    type="button"
                    onClick={() => handleSort('diasSemVender')}
                    className="inline-flex items-center gap-1 cursor-pointer hover:text-slate-900 dark:hover:text-white"
                  >
                    <span>Sem Vender</span>
                    {renderSortIcon('diasSemVender')}
                  </button>
                </th>
                <th className="px-3.5 py-2.5">Cliente Comprador</th>
                <th className="px-3.5 py-2.5 text-right">
                  <button
                    type="button"
                    onClick={() => handleSort('quantidade')}
                    className="inline-flex items-center gap-1 cursor-pointer hover:text-slate-900 dark:hover:text-white ml-auto"
                  >
                    <span>Qtd / Período</span>
                    {renderSortIcon('quantidade')}
                  </button>
                </th>
                <th className="px-3.5 py-2.5 text-right">Valor unit.</th>
                <th className="px-3.5 py-2.5 text-right">
                  <button
                    type="button"
                    onClick={() => handleSort('faturamento')}
                    className="inline-flex items-center gap-1 cursor-pointer hover:text-slate-900 dark:hover:text-white ml-auto"
                  >
                    <span>Total / Faturado</span>
                    {renderSortIcon('faturamento')}
                  </button>
                </th>
                <th className="px-3.5 py-2.5">Pedido / Origem</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading && (
                <tr>
                  <td colSpan={9} className="px-4 py-12 text-center text-slate-500 dark:text-slate-400">
                    Carregando últimas vendas dos produtos...
                  </td>
                </tr>
              )}

              {!loading && data && data.items.length === 0 && (
                <tr>
                  <td colSpan={9} className="px-4 py-12 text-center text-slate-500 dark:text-slate-400">
                    Nenhum produto encontrado com os critérios selecionados.
                  </td>
                </tr>
              )}

              {!loading &&
                data?.items.map((item) => {
                  const days = item.diasSemVender;
                  const daysTone =
                    days === null
                      ? 'text-slate-400 dark:text-slate-500'
                      : days > 90
                        ? 'text-red-700 dark:text-red-400 font-semibold'
                        : days > 30
                          ? 'text-amber-700 dark:text-amber-400 font-semibold'
                          : 'text-slate-700 dark:text-slate-300';

                  return (
                    <tr
                      key={item.produtoId}
                      onClick={() => onSelectProduct(item.produtoId)}
                      className="hover:bg-blue-50/50 dark:hover:bg-slate-800/60 cursor-pointer transition-colors"
                    >
                      <td className="px-3.5 py-2.5 max-w-[260px]">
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
                        {item.dataUltimaVenda
                          ? formatDateSP(item.dataUltimaVenda, timezone)
                          : 'Sem venda'}
                      </td>
                      <td className={`px-3.5 py-2.5 tabular-nums whitespace-nowrap ${daysTone}`}>
                        {days === null
                          ? '—'
                          : days === 0
                            ? 'Hoje'
                            : days === 1
                              ? '1 dia'
                              : `${formatNumberBR(days, 0)} dias`}
                      </td>
                      <td className="px-3.5 py-2.5 max-w-[200px] truncate text-slate-700 dark:text-slate-300">
                        {item.clienteNome || '—'}
                      </td>
                      <td className="px-3.5 py-2.5 text-right tabular-nums whitespace-nowrap">
                        <div>
                          {item.quantidadeVendida !== null
                            ? `${formatNumberBR(item.quantidadeVendida)} ${item.unidade}`
                            : '—'}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          Período: {formatNumberBR(item.quantidadeNoPeriodo)}
                        </div>
                      </td>
                      <td className="px-3.5 py-2.5 text-right tabular-nums whitespace-nowrap">
                        {item.valorUnitario !== null ? formatCurrencyBRL(item.valorUnitario) : '—'}
                      </td>
                      <td className="px-3.5 py-2.5 text-right tabular-nums whitespace-nowrap">
                        <div className="font-semibold text-slate-900 dark:text-slate-100">
                          {item.valorTotalVenda !== null
                            ? formatCurrencyBRL(item.valorTotalVenda)
                            : '—'}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          Período: {formatCurrencyBRL(item.faturamentoNoPeriodo)}
                        </div>
                      </td>
                      <td className="px-3.5 py-2.5 whitespace-nowrap">
                        {item.numeroPedido ? (
                          <div>
                            <div className="font-mono tabular-nums text-blue-700 dark:text-blue-400">
                              {item.numeroPedido}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">
                              {item.origemVendaNome}
                            </div>
                          </div>
                        ) : (
                          '—'
                        )}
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
