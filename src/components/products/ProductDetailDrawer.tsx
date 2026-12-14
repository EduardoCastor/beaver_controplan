import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  CalendarClock,
  Layers,
  Package,
  ShoppingCart,
  SlidersHorizontal,
  TrendingUp,
  Warehouse,
  X,
} from 'lucide-react';
import { apiClient } from '../../services/apiClient';
import { productApiClient } from '../../services/productApiClient';
import type { OrigemPedido, PedidoDetalhe } from '../../types/erp';
import type {
  ExpirationStatusCategory,
  ProductAreaTab,
  ProductPurchaseHistoryResponse,
  ProductSaleHistoryResponse,
  ProductStockDetailResponse,
  ProductValidityDetailResponse,
  StockStatusCategory,
} from '../../types/products';
import {
  formatCurrencyBRL,
  formatDateSP,
  formatDateTimeSP,
  formatNumberBR,
} from '../../utils/formatters';
import { OrderDetailDrawer } from '../orders/OrderDetailDrawer';

interface ProductDetailDrawerProps {
  produtoId: number | null;
  initialTab: ProductAreaTab;
  canViewSales?: boolean;
  canViewStockPurchase?: boolean;
  billingStatuses?: string[];
  timezone: string;
  onClose: () => void;
}

const DRAWER_TABS: Array<{ id: ProductAreaTab; label: string; icon: typeof ShoppingCart }> = [
  { id: 'purchases', label: 'Histórico de Compras', icon: ShoppingCart },
  { id: 'sales', label: 'Histórico de Vendas', icon: TrendingUp },
  { id: 'stock', label: 'Estoque e Movimentações', icon: Warehouse },
  { id: 'validity', label: 'Validades e Lotes', icon: CalendarClock },
];

const STOCK_STATUS_STYLE: Record<StockStatusCategory, string> = {
  normal: 'text-emerald-700 dark:text-emerald-400',
  baixo: 'text-amber-700 dark:text-amber-400',
  sem_estoque: 'text-red-700 dark:text-red-400',
  sem_minimo: 'text-slate-600 dark:text-slate-400',
};

const VALIDITY_STATUS_STYLE: Record<ExpirationStatusCategory, string> = {
  vencido: 'text-red-700 dark:text-red-400 font-semibold',
  ate_7: 'text-orange-700 dark:text-orange-400 font-semibold',
  de_8_a_15: 'text-amber-700 dark:text-amber-400 font-semibold',
  de_16_a_30: 'text-yellow-700 dark:text-yellow-400 font-medium',
  de_31_a_60: 'text-blue-700 dark:text-blue-400 font-medium',
  acima_60: 'text-emerald-700 dark:text-emerald-400 font-medium',
};

export function ProductDetailDrawer({
  produtoId,
  initialTab,
  canViewSales = true,
  canViewStockPurchase = true,
  billingStatuses,
  timezone,
  onClose,
}: ProductDetailDrawerProps) {
  const visibleTabs = DRAWER_TABS.filter((tab) =>
    tab.id === 'sales' ? canViewSales : canViewStockPurchase,
  );
  const [activeTab, setActiveTab] = useState<ProductAreaTab>(initialTab);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [purchaseData, setPurchaseData] = useState<ProductPurchaseHistoryResponse | null>(null);
  const [saleData, setSaleData] = useState<ProductSaleHistoryResponse | null>(null);
  const [stockData, setStockData] = useState<ProductStockDetailResponse | null>(null);
  const [validityData, setValidityData] = useState<ProductValidityDetailResponse | null>(null);

  // Drill-down para detalhamento completo do pedido
  const [selectedOrder, setSelectedOrder] = useState<{
    origem: OrigemPedido;
    id: number;
  } | null>(null);
  const [orderDetail, setOrderDetail] = useState<PedidoDetalhe | null>(null);
  const [orderLoading, setOrderLoading] = useState(false);
  const [orderError, setOrderError] = useState<string | null>(null);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab, produtoId]);

  useEffect(() => {
    setPurchaseData(null);
    setSaleData(null);
    setStockData(null);
    setValidityData(null);
    setError(null);
  }, [produtoId]);

  useEffect(() => {
    if (!produtoId) return;
    let cancelled = false;

    async function loadTab() {
      setLoading(true);
      setError(null);
      try {
        if (activeTab === 'purchases') {
          const res = await productApiClient.getProductPurchaseHistory(produtoId!);
          if (!cancelled) setPurchaseData(res);
        } else if (activeTab === 'sales') {
          const res = await productApiClient.getProductSaleHistory(produtoId!, billingStatuses);
          if (!cancelled) setSaleData(res);
        } else if (activeTab === 'stock') {
          const res = await productApiClient.getProductStockDetail(produtoId!);
          if (!cancelled) setStockData(res);
        } else {
          const res = await productApiClient.getProductValidityDetail(produtoId!);
          if (!cancelled) setValidityData(res);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : 'Não foi possível carregar os detalhes deste produto.',
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadTab();
    return () => {
      cancelled = true;
    };
  }, [produtoId, activeTab, billingStatuses]);

  if (!produtoId) return null;

  async function handleInspectOrder(origem: OrigemPedido, pedidoOrigemId: number) {
    setSelectedOrder({ origem, id: pedidoOrigemId });
    setOrderDetail(null);
    setOrderError(null);
    setOrderLoading(true);
    try {
      const res = await apiClient.getOrderDetail(origem, pedidoOrigemId);
      setOrderDetail(res.detail);
    } catch (err) {
      setOrderError(
        err instanceof Error ? err.message : 'Não foi possível carregar os detalhes do pedido.',
      );
    } finally {
      setOrderLoading(false);
    }
  }

  const productHeader =
    purchaseData?.produto ||
    saleData?.produto ||
    stockData?.produto ||
    validityData?.produto ||
    null;

  return (
    <>
      <div
        className="fixed inset-0 z-[45] flex justify-end bg-slate-950/50"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <div className="w-full max-w-5xl bg-white dark:bg-slate-900 h-full flex flex-col border-l border-slate-200 dark:border-slate-800 shadow-2xl">
          {/* Cabeçalho */}
          <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-4 shrink-0">
            <div className="min-w-0">
              <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1">
                  <Package className="w-3.5 h-3.5" />
                  Ficha do Produto
                </span>
                {productHeader && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">Código {productHeader.codigo}</span>
                    <span aria-hidden="true">·</span>
                    <span>{productHeader.categoria}</span>
                    {productHeader.marca && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>Marca {productHeader.marca}</span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span>Unidade {productHeader.unidade}</span>
                  </>
                )}
              </div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 mt-0.5 truncate">
                {productHeader ? productHeader.nome : 'Carregando produto...'}
              </h2>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar ficha do produto"
              className="w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-700 inline-flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Navegação por área */}
          <div className="px-6 border-b border-slate-200 dark:border-slate-800 flex items-center gap-1 overflow-x-auto shrink-0">
            {visibleTabs.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-3.5 py-3 text-xs font-medium border-b-2 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'border-slate-900 text-slate-900 dark:border-blue-500 dark:text-blue-400'
                      : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* Conteúdo */}
          <div className="flex-1 overflow-y-auto p-6 space-y-5">
            {loading && (
              <div className="py-16 text-center text-sm text-slate-500 dark:text-slate-400">
                Carregando histórico e indicadores do produto...
              </div>
            )}

            {!loading && error && (
              <div className="p-4 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-sm text-red-700 dark:text-red-300">
                {error}
              </div>
            )}

            {/* ABA: HISTÓRICO DE COMPRAS */}
            {!loading && !error && activeTab === 'purchases' && purchaseData && (
              <>
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  <SummaryMetricCard
                    label="Compras registradas"
                    value={formatNumberBR(purchaseData.resumo.totalCompras, 0)}
                  />
                  <SummaryMetricCard
                    label="Quantidade comprada"
                    value={`${formatNumberBR(purchaseData.resumo.quantidadeTotalComprada)} ${purchaseData.produto.unidade}`}
                  />
                  <SummaryMetricCard
                    label="Valor total comprado"
                    value={formatCurrencyBRL(purchaseData.resumo.valorTotalComprado)}
                  />
                  <SummaryMetricCard
                    label="Último custo unitário"
                    value={
                      purchaseData.resumo.valorUnitarioUltimaCompra !== null
                        ? formatCurrencyBRL(purchaseData.resumo.valorUnitarioUltimaCompra)
                        : '—'
                    }
                    subtext={
                      purchaseData.resumo.dataUltimaCompra
                        ? `${formatDateSP(purchaseData.resumo.dataUltimaCompra, timezone)}${
                            purchaseData.resumo.ultimoFornecedor
                              ? ` · ${purchaseData.resumo.ultimoFornecedor}`
                              : ''
                          }`
                        : 'Sem compras registradas'
                    }
                  />
                </div>

                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      Notas e Entradas de Compra
                    </h3>
                    <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {purchaseData.historico.length}{' '}
                      {purchaseData.historico.length === 1 ? 'registro' : 'registros'}
                    </span>
                  </div>

                  {purchaseData.historico.length === 0 ? (
                    <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                      Este produto não possui entradas de compra registradas no histórico.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs">
                        <thead>
                          <tr className="bg-slate-50 dark:bg-slate-800/50 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                            <th className="px-3.5 py-2.5">Data</th>
                            <th className="px-3.5 py-2.5">Fornecedor</th>
                            <th className="px-3.5 py-2.5">Documento</th>
                            <th className="px-3.5 py-2.5">Loja</th>
                            <th className="px-3.5 py-2.5 text-right">Quantidade</th>
                            <th className="px-3.5 py-2.5 text-right">Valor unitário</th>
                            <th className="px-3.5 py-2.5 text-right">Valor total</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          {purchaseData.historico.map((entry) => (
                            <tr
                              key={entry.notaCompraProdutoId}
                              className="hover:bg-slate-50 dark:hover:bg-slate-800/40"
                            >
                              <td className="px-3.5 py-2.5 tabular-nums whitespace-nowrap">
                                {formatDateSP(entry.data, timezone)}
                              </td>
                              <td className="px-3.5 py-2.5 font-medium text-slate-900 dark:text-slate-100">
                                {entry.fornecedorNome}
                              </td>
                              <td className="px-3.5 py-2.5 font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                                {entry.documento}
                              </td>
                              <td className="px-3.5 py-2.5 text-slate-600 dark:text-slate-400 whitespace-nowrap">
                                {entry.lojaNome}
                              </td>
                              <td className="px-3.5 py-2.5 text-right tabular-nums whitespace-nowrap">
                                {formatNumberBR(entry.quantidade)} {entry.unidade}
                              </td>
                              <td className="px-3.5 py-2.5 text-right tabular-nums whitespace-nowrap">
                                {formatCurrencyBRL(entry.valorUnitario)}
                              </td>
                              <td className="px-3.5 py-2.5 text-right font-semibold tabular-nums whitespace-nowrap">
                                {formatCurrencyBRL(entry.valorTotal)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </>
            )}

            {/* ABA: HISTÓRICO DE VENDAS */}
            {!loading && !error && activeTab === 'sales' && saleData && (
              <>
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  <SummaryMetricCard
                    label="Vendas registradas"
                    value={formatNumberBR(saleData.resumo.totalVendas, 0)}
                  />
                  <SummaryMetricCard
                    label="Quantidade vendida"
                    value={`${formatNumberBR(saleData.resumo.quantidadeTotalVendida)} ${saleData.produto.unidade}`}
                  />
                  <SummaryMetricCard
                    label="Faturamento acumulado"
                    value={formatCurrencyBRL(saleData.resumo.faturamentoTotal)}
                  />
                  <SummaryMetricCard
                    label="Última venda"
                    value={
                      saleData.resumo.dataUltimaVenda
                        ? formatDateSP(saleData.resumo.dataUltimaVenda, timezone)
                        : 'Sem vendas'
                    }
                    subtext={
                      saleData.resumo.diasSemVender !== null
                        ? `${formatNumberBR(saleData.resumo.diasSemVender, 0)} dias sem vender${
                            saleData.resumo.ultimoCliente
                              ? ` · ${saleData.resumo.ultimoCliente}`
                              : ''
                          }`
                        : undefined
                    }
                  />
                </div>

                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        Histórico de Saídas por Venda
                      </h3>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Clique em qualquer venda para abrir os detalhes completos do pedido.
                      </p>
                    </div>
                    <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      Critério Loja 1: {saleData.activeBillingStatusesLoja1.join(', ') || 'Todos'}
                    </span>
                  </div>

                  {saleData.historico.length === 0 ? (
                    <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                      Este produto não possui vendas efetivadas no critério comercial selecionado.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs">
                        <thead>
                          <tr className="bg-slate-50 dark:bg-slate-800/50 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                            <th className="px-3.5 py-2.5">Data</th>
                            <th className="px-3.5 py-2.5">Cliente</th>
                            <th className="px-3.5 py-2.5">Pedido / Doc</th>
                            <th className="px-3.5 py-2.5">Origem</th>
                            <th className="px-3.5 py-2.5 text-right">Quantidade</th>
                            <th className="px-3.5 py-2.5 text-right">Valor unitário</th>
                            <th className="px-3.5 py-2.5 text-right">Valor total</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          {saleData.historico.map((entry, idx) => (
                            <tr
                              key={`${entry.origem}-${entry.pedidoOrigemId}-${idx}`}
                              onClick={() => void handleInspectOrder(entry.origem, entry.pedidoOrigemId)}
                              className="hover:bg-blue-50/50 dark:hover:bg-slate-800/60 cursor-pointer transition-colors"
                            >
                              <td className="px-3.5 py-2.5 tabular-nums whitespace-nowrap">
                                {formatDateSP(entry.data, timezone)}
                              </td>
                              <td className="px-3.5 py-2.5 font-medium text-slate-900 dark:text-slate-100">
                                {entry.clienteNome}
                              </td>
                              <td className="px-3.5 py-2.5 font-mono tabular-nums text-blue-700 dark:text-blue-400 whitespace-nowrap">
                                {entry.pedidoNumero}
                              </td>
                              <td className="px-3.5 py-2.5 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                                {entry.origemVendaNome}
                              </td>
                              <td className="px-3.5 py-2.5 text-right tabular-nums whitespace-nowrap">
                                {formatNumberBR(entry.quantidade)} {entry.unidade}
                              </td>
                              <td className="px-3.5 py-2.5 text-right tabular-nums whitespace-nowrap">
                                {formatCurrencyBRL(entry.valorUnitario)}
                              </td>
                              <td className="px-3.5 py-2.5 text-right font-semibold tabular-nums whitespace-nowrap">
                                {formatCurrencyBRL(entry.valorTotal)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </>
            )}

            {/* ABA: ESTOQUE E MOVIMENTAÇÕES */}
            {!loading && !error && activeTab === 'stock' && stockData && (
              <>
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  <SummaryMetricCard
                    label="Estoque atual consolidado"
                    value={`${formatNumberBR(stockData.resumo.estoqueAtualTotal)} ${stockData.produto.unidade}`}
                    subtext={
                      <span className={`font-medium ${STOCK_STATUS_STYLE[stockData.resumo.situacaoEstoque]}`}>
                        {stockData.resumo.situacaoLabel}
                      </span>
                    }
                  />
                  <SummaryMetricCard
                    label="Mínimo / Máximo"
                    value={`${
                      stockData.resumo.estoqueMinimoTotal !== null
                        ? formatNumberBR(stockData.resumo.estoqueMinimoTotal)
                        : 'N/D'
                    } / ${
                      stockData.resumo.estoqueMaximoTotal !== null
                        ? formatNumberBR(stockData.resumo.estoqueMaximoTotal)
                        : 'N/D'
                    }`}
                  />
                  <SummaryMetricCard
                    label="Custo unitário médio"
                    value={
                      stockData.resumo.custoUnitarioMedio !== null
                        ? formatCurrencyBRL(stockData.resumo.custoUnitarioMedio)
                        : '—'
                    }
                  />
                  <SummaryMetricCard
                    label="Valor total estimado"
                    value={formatCurrencyBRL(stockData.resumo.valorTotalEstimado)}
                  />
                </div>

                {/* Saldos por depósito/loja */}
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      Posição por Depósito / Loja
                    </h3>
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      {stockData.depositos.length}{' '}
                      {stockData.depositos.length === 1 ? 'localização' : 'localizações'}
                    </span>
                  </div>

                  {stockData.depositos.length === 0 ? (
                    <div className="p-6 text-center text-sm text-slate-500 dark:text-slate-400">
                      Nenhum saldo registrado em depósitos para este produto.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs">
                        <thead>
                          <tr className="bg-slate-50 dark:bg-slate-800/50 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                            <th className="px-3.5 py-2.5">Depósito / Loja</th>
                            <th className="px-3.5 py-2.5">Endereço</th>
                            <th className="px-3.5 py-2.5 text-right">Estoque atual</th>
                            <th className="px-3.5 py-2.5 text-right">Reservado</th>
                            <th className="px-3.5 py-2.5 text-right">Mínimo</th>
                            <th className="px-3.5 py-2.5 text-right">Custo unit.</th>
                            <th className="px-3.5 py-2.5 text-right">Valor total</th>
                            <th className="px-3.5 py-2.5">Situação</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          {stockData.depositos.map((dep) => (
                            <tr key={dep.depositoId}>
                              <td className="px-3.5 py-2.5 font-medium text-slate-900 dark:text-slate-100">
                                {dep.depositoNome}
                              </td>
                              <td className="px-3.5 py-2.5 text-slate-500 dark:text-slate-400">
                                {dep.localizacao || '—'}
                              </td>
                              <td className="px-3.5 py-2.5 text-right font-semibold tabular-nums">
                                {formatNumberBR(dep.estoqueAtual)}
                              </td>
                              <td className="px-3.5 py-2.5 text-right tabular-nums text-slate-500 dark:text-slate-400">
                                {formatNumberBR(dep.reservas)}
                              </td>
                              <td className="px-3.5 py-2.5 text-right tabular-nums text-slate-500 dark:text-slate-400">
                                {dep.estoqueMinimo !== null ? formatNumberBR(dep.estoqueMinimo) : '—'}
                              </td>
                              <td className="px-3.5 py-2.5 text-right tabular-nums">
                                {dep.custoUnitario !== null ? formatCurrencyBRL(dep.custoUnitario) : '—'}
                              </td>
                              <td className="px-3.5 py-2.5 text-right font-semibold tabular-nums">
                                {formatCurrencyBRL(dep.valorTotalEstoque)}
                              </td>
                              <td className={`px-3.5 py-2.5 font-medium ${STOCK_STATUS_STYLE[dep.situacaoEstoque]}`}>
                                {dep.situacaoLabel}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {/* Movimentações recentes de estoque */}
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      Movimentações Recentes de Estoque
                    </h3>
                    <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {stockData.movimentacoes.length}{' '}
                      {stockData.movimentacoes.length === 1 ? 'movimento' : 'movimentos'}
                    </span>
                  </div>

                  {!stockData.movimentacoesDisponiveis || stockData.movimentacoes.length === 0 ? (
                    <div className="p-6 text-center text-sm text-slate-500 dark:text-slate-400">
                      Nenhuma movimentação registrada para este produto.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs">
                        <thead>
                          <tr className="bg-slate-50 dark:bg-slate-800/50 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                            <th className="px-3.5 py-2.5">Data / Hora</th>
                            <th className="px-3.5 py-2.5">Tipo</th>
                            <th className="px-3.5 py-2.5">Depósito</th>
                            <th className="px-3.5 py-2.5">Documento</th>
                            <th className="px-3.5 py-2.5">Descrição</th>
                            <th className="px-3.5 py-2.5 text-right">Quantidade</th>
                            <th className="px-3.5 py-2.5 text-right">Saldo anterior</th>
                            <th className="px-3.5 py-2.5 text-right">Saldo atual</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          {stockData.movimentacoes.map((mov) => {
                            const TypeIcon =
                              mov.tipo === 'entrada'
                                ? ArrowDownLeft
                                : mov.tipo === 'saida'
                                  ? ArrowUpRight
                                  : SlidersHorizontal;
                            const typeColor =
                              mov.tipo === 'entrada'
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : mov.tipo === 'saida'
                                  ? 'text-red-700 dark:text-red-400'
                                  : 'text-amber-700 dark:text-amber-400';
                            return (
                              <tr key={mov.movimentoId}>
                                <td className="px-3.5 py-2.5 tabular-nums whitespace-nowrap">
                                  {formatDateTimeSP(mov.data, timezone)}
                                </td>
                                <td className="px-3.5 py-2.5 whitespace-nowrap">
                                  <span className={`inline-flex items-center gap-1 font-medium ${typeColor}`}>
                                    <TypeIcon className="w-3.5 h-3.5" />
                                    {mov.tipoLabel}
                                  </span>
                                </td>
                                <td className="px-3.5 py-2.5 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                                  {mov.depositoNome}
                                </td>
                                <td className="px-3.5 py-2.5 font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                                  {mov.documento || '—'}
                                  {mov.lote ? ` · Lote ${mov.lote}` : ''}
                                </td>
                                <td className="px-3.5 py-2.5 text-slate-700 dark:text-slate-300">
                                  {mov.historico}
                                </td>
                                <td className={`px-3.5 py-2.5 text-right font-semibold tabular-nums whitespace-nowrap ${typeColor}`}>
                                  {mov.tipo === 'entrada' ? '+' : mov.tipo === 'saida' ? '-' : ''}
                                  {formatNumberBR(mov.quantidade)}
                                </td>
                                <td className="px-3.5 py-2.5 text-right tabular-nums text-slate-500 dark:text-slate-400">
                                  {mov.saldoAnterior !== null ? formatNumberBR(mov.saldoAnterior) : '—'}
                                </td>
                                <td className="px-3.5 py-2.5 text-right font-medium tabular-nums">
                                  {mov.saldoAtual !== null ? formatNumberBR(mov.saldoAtual) : '—'}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </>
            )}

            {/* ABA: VALIDADES E LOTES */}
            {!loading && !error && activeTab === 'validity' && validityData && (
              <>
                {!validityData.disponivelNoBanco ? (
                  <div className="p-5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 flex items-start gap-3 text-sm text-amber-900 dark:text-amber-200">
                    <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
                    <div>
                      <div className="font-semibold">Controle de lotes e validade sem registros</div>
                      <p className="text-xs mt-1">
                        Não há lotes com data de validade cadastrados para consulta nesta base.
                      </p>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                      <SummaryMetricCard
                        label="Lotes do produto"
                        value={formatNumberBR(validityData.resumo.totalLotes, 0)}
                      />
                      <SummaryMetricCard
                        label="Quantidade em lotes"
                        value={`${formatNumberBR(validityData.resumo.quantidadeTotalLotes)} ${validityData.produto.unidade}`}
                      />
                      <SummaryMetricCard
                        label="Valor total dos lotes"
                        value={formatCurrencyBRL(validityData.resumo.valorTotalLotes)}
                      />
                      <SummaryMetricCard
                        label="Atenção de vencimento"
                        value={`${formatNumberBR(validityData.resumo.lotesVencidos, 0)} vencido(s)`}
                        subtext={`${formatNumberBR(validityData.resumo.lotesProximosVencimento, 0)} vence(m) em até 30 dias`}
                      />
                    </div>

                    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                      <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                          <Layers className="w-4 h-4 text-slate-500" />
                          <span>Lotes e Prazos de Validade</span>
                        </h3>
                        <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          {validityData.lotes.length}{' '}
                          {validityData.lotes.length === 1 ? 'lote' : 'lotes'}
                        </span>
                      </div>

                      {validityData.lotes.length === 0 ? (
                        <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                          Este produto não possui lotes com saldo ou validade registrados.
                        </div>
                      ) : (
                        <div className="overflow-x-auto">
                          <table className="w-full text-xs">
                            <thead>
                              <tr className="bg-slate-50 dark:bg-slate-800/50 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                                <th className="px-3.5 py-2.5">Lote</th>
                                <th className="px-3.5 py-2.5">Depósito</th>
                                <th className="px-3.5 py-2.5">Fornecedor</th>
                                <th className="px-3.5 py-2.5">Fabricação</th>
                                <th className="px-3.5 py-2.5">Validade</th>
                                <th className="px-3.5 py-2.5 text-right">Saldo lote</th>
                                <th className="px-3.5 py-2.5 text-right">Custo unit.</th>
                                <th className="px-3.5 py-2.5 text-right">Valor total</th>
                                <th className="px-3.5 py-2.5">Situação</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                              {validityData.lotes.map((lot) => (
                                <tr
                                  key={lot.loteId}
                                  className={
                                    lot.situacaoValidade === 'vencido'
                                      ? 'bg-red-50/40 dark:bg-red-950/20'
                                      : lot.situacaoValidade === 'ate_7'
                                        ? 'bg-orange-50/40 dark:bg-orange-950/20'
                                        : ''
                                  }
                                >
                                  <td className="px-3.5 py-2.5 font-mono font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                                    {lot.lote}
                                  </td>
                                  <td className="px-3.5 py-2.5 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                                    {lot.depositoNome}
                                  </td>
                                  <td className="px-3.5 py-2.5 text-slate-700 dark:text-slate-300">
                                    {lot.fornecedorNome || 'Não identificado'}
                                  </td>
                                  <td className="px-3.5 py-2.5 tabular-nums whitespace-nowrap text-slate-500 dark:text-slate-400">
                                    {formatDateSP(lot.dataFabricacao, timezone)}
                                  </td>
                                  <td className="px-3.5 py-2.5 font-medium tabular-nums whitespace-nowrap">
                                    {formatDateSP(lot.dataValidade, timezone)}
                                  </td>
                                  <td className="px-3.5 py-2.5 text-right font-semibold tabular-nums whitespace-nowrap">
                                    {formatNumberBR(lot.quantidadeDisponivel)} {lot.unidade}
                                  </td>
                                  <td className="px-3.5 py-2.5 text-right tabular-nums whitespace-nowrap">
                                    {lot.custoUnitario !== null
                                      ? formatCurrencyBRL(lot.custoUnitario)
                                      : '—'}
                                  </td>
                                  <td className="px-3.5 py-2.5 text-right font-semibold tabular-nums whitespace-nowrap">
                                    {formatCurrencyBRL(lot.valorTotalLote)}
                                  </td>
                                  <td
                                    className={`px-3.5 py-2.5 whitespace-nowrap ${VALIDITY_STATUS_STYLE[lot.situacaoValidade]}`}
                                  >
                                    {lot.situacaoLabel}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  </>
                )}
              </>
            )}
          </div>
        </div>
      </div>

      {selectedOrder && (
        <OrderDetailDrawer
          detail={orderDetail}
          loading={orderLoading}
          error={orderError}
          timezone={timezone}
          onClose={() => {
            setSelectedOrder(null);
            setOrderDetail(null);
            setOrderError(null);
          }}
        />
      )}
    </>
  );
}

function SummaryMetricCard({
  label,
  value,
  subtext,
}: {
  label: string;
  value: string;
  subtext?: React.ReactNode;
}) {
  return (
    <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40">
      <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{label}</div>
      <div className="text-base font-bold text-slate-900 dark:text-slate-100 mt-1 tabular-nums">
        {value}
      </div>
      {subtext && <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">{subtext}</div>}
    </div>
  );
}
