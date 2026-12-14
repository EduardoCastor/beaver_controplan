import { useEffect, useState, type FormEvent } from 'react';
import {
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Eraser,
  Search,
} from 'lucide-react';
import { OrderDetailDrawer } from '../components/orders/OrderDetailDrawer';
import { apiClient } from '../services/apiClient';
import type {
  AppSettings,
  CatalogosMeta,
  OrderFilters,
  OrdersPagedResponse,
  OrigemPedido,
  PedidoDetalhe,
  PedidoResumo,
  SituacaoCategoria,
} from '../types/erp';
import {
  formatCpfCnpj,
  formatCurrencyBRL,
  formatDateTimeSP,
  getDateInputValue,
  getMonthStartInputValue,
} from '../utils/formatters';

interface OrdersPageProps {
  catalogs: CatalogosMeta | null;
  settings: AppSettings | null;
  canExport?: boolean;
  initialPresetFilter?: Partial<OrderFilters> | null;
  onConsumePresetFilter?: () => void;
}

const DEFAULT_FILTERS: OrderFilters = {
  lojaId: 'todas',
  origem: 'todas',
  situacao: 'todas',
  statusId: 'todos',
  vendedorId: 'todos',
  marketplace: 'todos',
  comNotaFiscal: 'todos',
  comVendaEfetivada: 'todos',
  sortBy: 'data',
  sortDir: 'desc',
  page: 1,
};

const SITUACAO_TEXT_COLOR: Record<SituacaoCategoria, string> = {
  aguardando_confirmacao: 'text-amber-700 dark:text-amber-400',
  aguardando_pagamento: 'text-orange-700 dark:text-orange-400',
  confirmado: 'text-blue-700 dark:text-blue-400',
  faturado: 'text-emerald-700 dark:text-emerald-400',
  cancelado: 'text-red-700 dark:text-red-400',
  devolvido: 'text-rose-700 dark:text-rose-400',
  outros: 'text-slate-600 dark:text-slate-400',
};

export function OrdersPage({
  catalogs,
  settings,
  canExport = true,
  initialPresetFilter,
  onConsumePresetFilter,
}: OrdersPageProps) {
  const [draftFilters, setDraftFilters] = useState<OrderFilters>(() => ({
    ...DEFAULT_FILTERS,
    pageSize: settings?.defaultPageSize || 25,
    ...(initialPresetFilter || {}),
  }));
  const [appliedFilters, setAppliedFilters] = useState<OrderFilters>(() => ({
    ...DEFAULT_FILTERS,
    pageSize: settings?.defaultPageSize || 25,
    ...(initialPresetFilter || {}),
  }));

  const [data, setData] = useState<OrdersPagedResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [exportOpen, setExportOpen] = useState(false);
  const [exporting, setExporting] = useState(false);

  const [selectedOrder, setSelectedOrder] = useState<{ origem: OrigemPedido; id: number } | null>(null);
  const [detail, setDetail] = useState<PedidoDetalhe | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  async function fetchOrders(filtersToRun: OrderFilters) {
    setLoading(true);
    setError(null);
    try {
      const res = await apiClient.getOrders(filtersToRun);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao consultar pedidos.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (initialPresetFilter) {
      const merged: OrderFilters = {
        ...DEFAULT_FILTERS,
        pageSize: settings?.defaultPageSize || 25,
        ...initialPresetFilter,
        page: 1,
      };
      setDraftFilters(merged);
      setAppliedFilters(merged);
      void fetchOrders(merged);
      onConsumePresetFilter?.();
    } else {
      void fetchOrders(appliedFilters);
    }
  }, [initialPresetFilter]);

  function handleSearch(e?: FormEvent) {
    if (e) e.preventDefault();
    const next = { ...draftFilters, page: 1 };
    setAppliedFilters(next);
    void fetchOrders(next);
  }

  function handleClear() {
    const clean: OrderFilters = {
      ...DEFAULT_FILTERS,
      pageSize: settings?.defaultPageSize || 25,
    };
    setDraftFilters(clean);
    setAppliedFilters(clean);
    void fetchOrders(clean);
  }

  function applyPeriodPreset(preset: 'hoje' | 'ontem' | '7d' | '30d' | 'mes') {
    let dataInicio: string;
    let dataFim = getDateInputValue(0);
    if (preset === 'hoje') {
      dataInicio = getDateInputValue(0);
    } else if (preset === 'ontem') {
      dataInicio = getDateInputValue(-1);
      dataFim = getDateInputValue(-1);
    } else if (preset === '7d') {
      dataInicio = getDateInputValue(-7);
    } else if (preset === '30d') {
      dataInicio = getDateInputValue(-30);
    } else {
      dataInicio = getMonthStartInputValue();
    }
    const next = { ...draftFilters, dataInicio, dataFim, page: 1 };
    setDraftFilters(next);
    setAppliedFilters(next);
    void fetchOrders(next);
  }

  function handleSort(col: 'data' | 'valorTotal' | 'numeroPedido') {
    const nextDir: 'asc' | 'desc' =
      appliedFilters.sortBy === col && appliedFilters.sortDir === 'desc' ? 'asc' : 'desc';
    const next: OrderFilters = {
      ...appliedFilters,
      sortBy: col,
      sortDir: nextDir,
      page: 1,
    };
    setDraftFilters((d) => ({ ...d, sortBy: col, sortDir: nextDir }));
    setAppliedFilters(next);
    void fetchOrders(next);
  }

  function handlePageChange(nextPage: number) {
    const next = { ...appliedFilters, page: nextPage };
    setAppliedFilters(next);
    void fetchOrders(next);
  }

  async function handleOpenOrder(order: PedidoResumo) {
    setSelectedOrder({ origem: order.origem, id: order.pedidoOrigemId });
    setDetail(null);
    setDetailError(null);
    setDetailLoading(true);
    try {
      const res = await apiClient.getOrderDetail(order.origem, order.pedidoOrigemId);
      setDetail(res.detail);
    } catch (err) {
      setDetailError(err instanceof Error ? err.message : 'Não foi possível carregar os detalhes.');
    } finally {
      setDetailLoading(false);
    }
  }

  async function handleExport(
    format: 'xlsx' | 'csv',
    scope: 'orders_only' | 'orders_with_items' | 'consolidated_report',
  ) {
    setExporting(true);
    setExportOpen(false);
    try {
      await apiClient.downloadExport(appliedFilters, format, scope);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao exportar arquivo.');
    } finally {
      setExporting(false);
    }
  }

  const timezone = settings?.timezone || 'America/Sao_Paulo';
  const dense = settings?.denseTable ?? true;
  const showIntegration = settings?.showIntegrationColumns ?? true;

  return (
    <div className="space-y-4">
      {/* Cabeçalho da página + Exportação */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">PEDIDOS DE VENDA</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Visão consolidada sem duplicidade: Loja 1 via Pré-Venda · Loja 2 via Venda Efetivada
          </p>
        </div>

        {canExport && (
          <div className="relative">
            <button
              type="button"
              disabled={exporting}
              onClick={() => setExportOpen((v) => !v)}
              className="h-9 px-3.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium inline-flex items-center gap-2 cursor-pointer whitespace-nowrap disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{exporting ? 'Gerando arquivo...' : 'Exportar Dados'}</span>
            </button>

          {exportOpen && (
            <div className="absolute right-0 mt-1.5 w-64 z-30 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-lg p-1.5 text-xs">
              <div className="px-2.5 py-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Excel (.xlsx)
              </div>
              <button
                type="button"
                onClick={() => void handleExport('xlsx', 'orders_only')}
                className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Somente pedidos (Excel)
              </button>
              <button
                type="button"
                onClick={() => void handleExport('xlsx', 'orders_with_items')}
                className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Pedidos com itens (Excel)
              </button>
              <button
                type="button"
                onClick={() => void handleExport('xlsx', 'consolidated_report')}
                className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Relatório consolidado (Excel)
              </button>
              <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
              <div className="px-2.5 py-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                CSV (.csv UTF-8)
              </div>
              <button
                type="button"
                onClick={() => void handleExport('csv', 'orders_only')}
                className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Somente pedidos (CSV)
              </button>
              <button
                type="button"
                onClick={() => void handleExport('csv', 'orders_with_items')}
                className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Pedidos com itens (CSV)
              </button>
            </div>
          )}
          </div>
        )}
      </div>

      {/* Painel de Filtros Combináveis */}
      <form
        onSubmit={handleSearch}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-4"
      >
        {/* Atalhos de período */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
          <span className="text-xs font-medium text-slate-600 dark:text-slate-400">Atalhos de período:</span>
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                ['hoje', 'Hoje'],
                ['ontem', 'Ontem'],
                ['7d', 'Últimos 7 dias'],
                ['30d', 'Últimos 30 dias'],
                ['mes', 'Mês atual'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => applyPeriodPreset(key)}
                className="h-8 px-2.5 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3">
          {/* Período */}
          <div>
            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
              Data Inicial
            </label>
            <input
              type="date"
              value={draftFilters.dataInicio || ''}
              onChange={(e) => setDraftFilters((f) => ({ ...f, dataInicio: e.target.value || undefined }))}
              className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs tabular-nums"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
              Data Final
            </label>
            <input
              type="date"
              value={draftFilters.dataFim || ''}
              onChange={(e) => setDraftFilters((f) => ({ ...f, dataFim: e.target.value || undefined }))}
              className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs tabular-nums"
            />
          </div>

          {/* Loja & Origem */}
          <div>
            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
              Loja
            </label>
            <select
              value={String(draftFilters.lojaId || 'todas')}
              onChange={(e) =>
                setDraftFilters((f) => ({
                  ...f,
                  lojaId: e.target.value === 'todas' ? 'todas' : Number(e.target.value),
                }))
              }
              className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
            >
              <option value="todas">Todas</option>
              <option value="1">ALTERNATIVA (Loja 1)</option>
              <option value="2">OPD (Loja 2)</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
              Origem
            </label>
            <select
              value={draftFilters.origem || 'todas'}
              onChange={(e) =>
                setDraftFilters((f) => ({ ...f, origem: e.target.value as OrderFilters['origem'] }))
              }
              className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
            >
              <option value="todas">Todas</option>
              <option value="PRE_VENDA">Pré-Venda (Loja 1)</option>
              <option value="NOTA_VENDA">Venda Efetivada (Loja 2)</option>
            </select>
          </div>

          {/* Pedido */}
          <div>
            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
              Número do Pedido / Canal
            </label>
            <input
              type="text"
              placeholder="Número ou código do canal"
              value={draftFilters.pedidoNumero || ''}
              onChange={(e) => setDraftFilters((f) => ({ ...f, pedidoNumero: e.target.value }))}
              className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
            />
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
              Código Interno do Pedido
            </label>
            <input
              type="text"
              placeholder="Código da pré-venda ou venda"
              value={draftFilters.pedidoId || ''}
              onChange={(e) => setDraftFilters((f) => ({ ...f, pedidoId: e.target.value }))}
              className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
            />
          </div>

          {/* Cliente */}
          <div>
            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
              Cliente (Nome ou CPF/CNPJ)
            </label>
            <input
              type="text"
              placeholder="Nome ou documento"
              value={draftFilters.clienteBusca || ''}
              onChange={(e) => setDraftFilters((f) => ({ ...f, clienteBusca: e.target.value }))}
              className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
            />
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
              Código do Cliente
            </label>
            <input
              type="text"
              placeholder="ex.: 054905"
              value={draftFilters.clienteCodigo || ''}
              onChange={(e) => setDraftFilters((f) => ({ ...f, clienteCodigo: e.target.value }))}
              className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
            />
          </div>

          {/* Situação + Status ERP */}
          <div>
            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
              Situação
            </label>
            <select
              value={draftFilters.situacao || 'todas'}
              onChange={(e) =>
                setDraftFilters((f) => ({ ...f, situacao: e.target.value as OrderFilters['situacao'] }))
              }
              className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
            >
              <option value="todas">Todas</option>
              <option value="aguardando_confirmacao">Aguardando confirmação</option>
              <option value="aguardando_pagamento">Aguardando pagamento</option>
              <option value="confirmado">Confirmado</option>
              <option value="faturado">Faturado</option>
              <option value="cancelado">Cancelado</option>
              <option value="devolvido">Devolvido</option>
              <option value="outros">Outros</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
              Situação específica
            </label>
            <select
              value={String(draftFilters.statusId || 'todos')}
              onChange={(e) =>
                setDraftFilters((f) => ({
                  ...f,
                  statusId: e.target.value === 'todos' ? 'todos' : Number(e.target.value),
                }))
              }
              className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
            >
              <option value="todos">Todos os códigos</option>
              {(catalogs?.statusCatalogo || []).map((st) => (
                <option key={st.statusId} value={st.statusId}>
                  {st.cdStatus} · {st.dsStatus}
                </option>
              ))}
            </select>
          </div>

          {/* Vendedor */}
          <div>
            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
              Vendedor
            </label>
            <select
              value={String(draftFilters.vendedorId || 'todos')}
              onChange={(e) =>
                setDraftFilters((f) => ({
                  ...f,
                  vendedorId: e.target.value === 'todos' ? 'todos' : Number(e.target.value),
                }))
              }
              className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
            >
              <option value="todos">Todos</option>
              {(catalogs?.vendedores || []).map((v) => (
                <option key={v.vendedorId} value={v.vendedorId}>
                  {v.nome}
                </option>
              ))}
            </select>
          </div>

          {/* Marketplace */}
          <div>
            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
              Canal de Venda
            </label>
            <select
              value={draftFilters.marketplace || 'todos'}
              onChange={(e) =>
                setDraftFilters((f) => ({
                  ...f,
                  marketplace: e.target.value as OrderFilters['marketplace'],
                }))
              }
              className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
            >
              <option value="todos">Todos</option>
              <option value="sim">Somente Marketplace</option>
              <option value="nao">Somente Venda Direta</option>
            </select>
          </div>

          {/* Produto e EAN */}
          <div>
            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
              Produto (Código ou Nome)
            </label>
            <input
              type="text"
              placeholder="ex.: 005059 ou JOELHO"
              value={draftFilters.produtoBusca || ''}
              onChange={(e) => setDraftFilters((f) => ({ ...f, produtoBusca: e.target.value }))}
              className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
            />
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
              Código de Barras (EAN)
            </label>
            <input
              type="text"
              placeholder="ex.: 78970790..."
              value={draftFilters.eanBusca || ''}
              onChange={(e) => setDraftFilters((f) => ({ ...f, eanBusca: e.target.value }))}
              className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
            />
          </div>

          {/* Transportadora */}
          <div>
            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
              Transportadora
            </label>
            <input
              type="text"
              placeholder="Nome da transportadora"
              value={draftFilters.transportadoraBusca || ''}
              onChange={(e) => setDraftFilters((f) => ({ ...f, transportadoraBusca: e.target.value }))}
              className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
            />
          </div>

          {/* NF e Venda Efetivada */}
          <div>
            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
              Nota Fiscal
            </label>
            <select
              value={draftFilters.comNotaFiscal || 'todos'}
              onChange={(e) =>
                setDraftFilters((f) => ({
                  ...f,
                  comNotaFiscal: e.target.value as OrderFilters['comNotaFiscal'],
                }))
              }
              className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
            >
              <option value="todos">Todas</option>
              <option value="sim">Com Nota Fiscal</option>
              <option value="nao">Sem Nota Fiscal</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
              Venda Efetivada
            </label>
            <select
              value={draftFilters.comVendaEfetivada || 'todos'}
              onChange={(e) =>
                setDraftFilters((f) => ({
                  ...f,
                  comVendaEfetivada: e.target.value as OrderFilters['comVendaEfetivada'],
                }))
              }
              className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
            >
              <option value="todos">Todos</option>
              <option value="sim">Com venda efetivada</option>
              <option value="nao">Sem venda efetivada</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={handleClear}
            className="h-9 px-3.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Eraser className="w-3.5 h-3.5" />
            LIMPAR FILTROS
          </button>
          <button
            type="submit"
            disabled={loading}
            className="h-9 px-4 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-50"
          >
            <Search className="w-3.5 h-3.5" />
            PESQUISAR
          </button>
        </div>
      </form>

      {error && (
        <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {/* Resumo dos resultados filtrados */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400 px-1 tabular-nums">
        <div>
          {data ? (
            <>
              Encontrados <strong className="text-slate-900 dark:text-slate-100">{data.total}</strong> pedidos
              {' · '}
              Soma do filtro:{' '}
              <strong className="text-slate-900 dark:text-slate-100">
                {formatCurrencyBRL(data.totalsSummary.valorTotalSomado)}
              </strong>
            </>
          ) : (
            'Carregando...'
          )}
        </div>
        {data && (
          <div>
            Página {data.page} de {data.totalPages} ({data.pageSize} por página)
          </div>
        )}
      </div>

      {/* Tabela de Pedidos */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-3 px-3 font-medium whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => handleSort('data')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                  >
                    Data <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3 px-3 font-medium whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => handleSort('numeroPedido')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                  >
                    Nº Pedido <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3 px-3 font-medium whitespace-nowrap">Loja</th>
                <th className="py-3 px-3 font-medium whitespace-nowrap">Cliente</th>
                <th className="py-3 px-3 font-medium whitespace-nowrap">CPF/CNPJ</th>
                <th className="py-3 px-3 font-medium whitespace-nowrap">Vendedor</th>
                <th className="py-3 px-3 font-medium text-right whitespace-nowrap">Itens</th>
                <th className="py-3 px-3 font-medium text-right whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => handleSort('valorTotal')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                  >
                    Valor Total <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3 px-3 font-medium whitespace-nowrap">Situação</th>
                <th className="py-3 px-3 font-medium whitespace-nowrap">Origem</th>
                <th className="py-3 px-3 font-medium whitespace-nowrap">Venda Efetivada</th>
                <th className="py-3 px-3 font-medium whitespace-nowrap">Marketplace</th>
                <th className="py-3 px-3 font-medium whitespace-nowrap">Situação Fiscal</th>
                {showIntegration && (
                  <th className="py-3 px-3 font-medium whitespace-nowrap">Integração API</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading ? (
                Array.from({ length: 6 }).map((_, idx) => (
                  <tr key={idx}>
                    <td colSpan={showIntegration ? 14 : 13} className="py-3.5 px-3">
                      <div className="h-4 bg-slate-100 dark:bg-slate-800 rounded animate-pulse" />
                    </td>
                  </tr>
                ))
              ) : !data || data.items.length === 0 ? (
                <tr>
                  <td colSpan={showIntegration ? 14 : 13} className="py-12 text-center text-slate-500">
                    Nenhum pedido encontrado com os filtros aplicados.
                  </td>
                </tr>
              ) : (
                data.items.map((o) => {
                  const rowPad = dense ? 'py-2' : 'py-3';
                  return (
                    <tr
                      key={o.idLogico}
                      onClick={() => void handleOpenOrder(o)}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer transition-colors"
                    >
                      <td className={`${rowPad} px-3 font-mono tabular-nums whitespace-nowrap`}>
                        {formatDateTimeSP(o.data, timezone)}
                      </td>
                      <td className={`${rowPad} px-3 font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums whitespace-nowrap`}>
                        {o.numeroPedido}
                      </td>
                      <td className={`${rowPad} px-3 whitespace-nowrap`}>
                        L{o.lojaId} · {o.lojaNome}
                      </td>
                      <td className={`${rowPad} px-3 max-w-[220px] truncate font-medium text-slate-900 dark:text-slate-100`}>
                        {o.clienteNome}
                      </td>
                      <td className={`${rowPad} px-3 font-mono tabular-nums whitespace-nowrap text-slate-600 dark:text-slate-400`}>
                        {formatCpfCnpj(o.clienteCpfCnpj)}
                      </td>
                      <td className={`${rowPad} px-3 max-w-[150px] truncate text-slate-600 dark:text-slate-400`}>
                        {o.vendedorNome || '—'}
                      </td>
                      <td className={`${rowPad} px-3 text-right tabular-nums`}>{o.quantidadeItens}</td>
                      <td className={`${rowPad} px-3 text-right font-semibold tabular-nums whitespace-nowrap`}>
                        {formatCurrencyBRL(o.valorTotal)}
                      </td>
                      <td className={`${rowPad} px-3 whitespace-nowrap`}>
                        <span className={`font-semibold ${SITUACAO_TEXT_COLOR[o.situacaoCategoria]}`}>
                          {o.situacaoLabel}
                        </span>
                        <span className="text-slate-400 dark:text-slate-500 ml-1 font-mono">
                          ({o.statusCodigo})
                        </span>
                      </td>
                      <td className={`${rowPad} px-3 font-mono whitespace-nowrap`}>
                        {o.origem === 'PRE_VENDA' ? `Pré-Venda #${o.pedidoOrigemId}` : `Venda #${o.pedidoOrigemId}`}
                      </td>
                      <td className={`${rowPad} px-3 font-mono tabular-nums whitespace-nowrap text-slate-600 dark:text-slate-400`}>
                        {o.notaVendaId ? `#${o.notaVendaId}` : '—'}
                      </td>
                      <td className={`${rowPad} px-3 whitespace-nowrap`}>
                        {o.ehMarketplace ? (
                          <span className="font-mono text-blue-700 dark:text-blue-400">
                            Sim{o.marketplaceOrderId ? ` · ${o.marketplaceOrderId}` : ''}
                          </span>
                        ) : (
                          <span className="text-slate-500">Direto</span>
                        )}
                      </td>
                      <td className={`${rowPad} px-3 whitespace-nowrap text-slate-600 dark:text-slate-400`}>
                        {o.situacaoFiscal}
                      </td>
                      {showIntegration && (
                        <td className={`${rowPad} px-3 whitespace-nowrap text-slate-400 dark:text-slate-500`}>
                          Aguardando integração
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Paginação */}
        {data && data.totalPages > 1 && (
          <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 text-xs">
            <button
              type="button"
              disabled={data.page <= 1}
              onClick={() => handlePageChange(data.page - 1)}
              className="h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 inline-flex items-center gap-1 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" /> Anterior
            </button>
            <span className="tabular-nums text-slate-600 dark:text-slate-400">
              Página {data.page} de {data.totalPages}
            </span>
            <button
              type="button"
              disabled={data.page >= data.totalPages}
              onClick={() => handlePageChange(data.page + 1)}
              className="h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 inline-flex items-center gap-1 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
            >
              Próxima <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Painel de Detalhamento (6 Abas) */}
      {selectedOrder && (
        <OrderDetailDrawer
          detail={detail}
          loading={detailLoading}
          error={detailError}
          timezone={timezone}
          onClose={() => setSelectedOrder(null)}
        />
      )}
    </div>
  );
}
