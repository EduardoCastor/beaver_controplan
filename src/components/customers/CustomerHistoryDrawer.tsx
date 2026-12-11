import { useEffect, useState } from 'react';
import { Calendar, Mail, MapPin, Phone, Store, X } from 'lucide-react';
import { apiClient } from '../../services/apiClient';
import type {
  CustomerHistoryResponse,
  OrigemPedido,
  PedidoDetalhe,
  SituacaoCategoria,
} from '../../types/erp';
import {
  formatCpfCnpj,
  formatCurrencyBRL,
  formatDateSP,
  formatNumberBR,
} from '../../utils/formatters';
import { OrderDetailDrawer } from '../orders/OrderDetailDrawer';

interface CustomerHistoryDrawerProps {
  clienteId: number | null;
  billingStatuses?: string[];
  timezone: string;
  onClose: () => void;
}

const SITUACAO_TEXT_COLOR: Record<SituacaoCategoria, string> = {
  aguardando_confirmacao: 'text-amber-700 dark:text-amber-400',
  aguardando_pagamento: 'text-orange-700 dark:text-orange-400',
  confirmado: 'text-blue-700 dark:text-blue-400',
  faturado: 'text-emerald-700 dark:text-emerald-400',
  cancelado: 'text-red-700 dark:text-red-400',
  devolvido: 'text-rose-700 dark:text-rose-400',
  outros: 'text-slate-600 dark:text-slate-400',
};

export function CustomerHistoryDrawer({
  clienteId,
  billingStatuses,
  timezone,
  onClose,
}: CustomerHistoryDrawerProps) {
  const [data, setData] = useState<CustomerHistoryResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [onlyEffective, setOnlyEffective] = useState(true);

  const [selectedOrder, setSelectedOrder] = useState<{
    origem: OrigemPedido;
    id: number;
  } | null>(null);
  const [orderDetail, setOrderDetail] = useState<PedidoDetalhe | null>(null);
  const [orderLoading, setOrderLoading] = useState(false);
  const [orderError, setOrderError] = useState<string | null>(null);

  useEffect(() => {
    if (!clienteId) {
      setData(null);
      return;
    }
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const res = await apiClient.getCustomerHistory(clienteId!, billingStatuses);
        if (!cancelled) {
          setData(res);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : 'Não foi possível carregar o histórico de compras do cliente.',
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
  }, [clienteId, billingStatuses]);

  if (!clienteId) return null;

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

  const cliente = data?.cliente;
  const resumo = data?.resumoHistorico;
  const pedidosVisiveis = (data?.pedidos || []).filter((p) =>
    onlyEffective ? p.ehCompraEfetiva : true,
  );
  const totalPedidos = data?.pedidos.length || 0;
  const totalEfetivos = (data?.pedidos || []).filter((p) => p.ehCompraEfetiva).length;

  return (
    <>
      <div
        className="fixed inset-0 z-[45] flex justify-end bg-slate-950/50"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <div className="w-full max-w-4xl bg-white dark:bg-slate-900 h-full flex flex-col border-l border-slate-200 dark:border-slate-800 shadow-2xl">
          {/* Cabeçalho */}
          <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-4 shrink-0">
            <div className="min-w-0">
              <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-2">
                <span>Histórico de Compras do Cliente</span>
                {cliente?.codigo && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">Código {cliente.codigo}</span>
                  </>
                )}
                {cliente?.cpfCnpj && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{formatCpfCnpj(cliente.cpfCnpj)}</span>
                  </>
                )}
              </div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 mt-0.5 truncate">
                {loading && !cliente ? 'Carregando cliente...' : cliente?.nome || 'Cliente'}
              </h2>
              {cliente?.fantasia && cliente.fantasia !== cliente.nome && (
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                  Nome fantasia: {cliente.fantasia}
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar histórico do cliente"
              className="w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-700 inline-flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Conteúdo */}
          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            {loading && (
              <div className="py-16 text-center text-sm text-slate-500 dark:text-slate-400">
                Carregando histórico comercial do cliente...
              </div>
            )}

            {!loading && error && (
              <div className="p-4 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-sm text-red-700 dark:text-red-300">
                {error}
              </div>
            )}

            {!loading && !error && data && cliente && resumo && (
              <>
                {/* Dados de contato e localização */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs">
                  <div className="flex items-start gap-2.5">
                    <MapPin className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <div className="text-slate-500 dark:text-slate-400">Localidade</div>
                      <div className="font-medium text-slate-900 dark:text-slate-100 mt-0.5 truncate">
                        {cliente.cidade
                          ? `${cliente.cidade}${cliente.uf ? ` / ${cliente.uf}` : ''}`
                          : 'Não informada'}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-start gap-2.5">
                    <Phone className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <div className="text-slate-500 dark:text-slate-400">Telefone</div>
                      <div className="font-medium text-slate-900 dark:text-slate-100 mt-0.5 tabular-nums truncate">
                        {cliente.telefone || 'Não informado'}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-start gap-2.5">
                    <Mail className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <div className="text-slate-500 dark:text-slate-400">E-mail</div>
                      <div className="font-medium text-slate-900 dark:text-slate-100 mt-0.5 truncate">
                        {cliente.email || 'Não informado'}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Resumo consolidado do histórico do cliente */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      Total comprado no histórico
                    </div>
                    <div className="mt-1.5 text-xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                      {formatCurrencyBRL(resumo.valorTotalHistorico)}
                    </div>
                    <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                      Apenas compras efetivas
                    </div>
                  </div>

                  <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      Número de compras
                    </div>
                    <div className="mt-1.5 text-xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                      {formatNumberBR(resumo.totalComprasEfetivas, 0)}
                    </div>
                    <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                      {resumo.origensAtendidas.length > 0
                        ? `Lojas: ${resumo.origensAtendidas.join(' e ')}`
                        : 'Sem compras efetivas'}
                    </div>
                  </div>

                  <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      Ticket médio do cliente
                    </div>
                    <div className="mt-1.5 text-xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                      {formatCurrencyBRL(resumo.ticketMedioHistorico)}
                    </div>
                    <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                      Média por compra efetiva
                    </div>
                  </div>

                  <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      Última compra efetiva
                    </div>
                    <div className="mt-1.5 text-xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                      {resumo.dataUltimaCompra
                        ? formatDateSP(resumo.dataUltimaCompra, timezone)
                        : '—'}
                    </div>
                    <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                      {resumo.diasSemComprar !== null
                        ? resumo.diasSemComprar === 0
                          ? `Hoje · ${formatCurrencyBRL(resumo.valorUltimaCompra || 0)}`
                          : `Há ${resumo.diasSemComprar} dia(s) · ${formatCurrencyBRL(resumo.valorUltimaCompra || 0)}`
                        : 'Nenhuma compra efetiva'}
                    </div>
                  </div>
                </div>

                {/* Controle de exibição e lista de compras */}
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        Compras registradas
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Clique em qualquer pedido para visualizar itens, condições de pagamento e nota fiscal.
                      </p>
                    </div>

                    <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 p-0.5 bg-slate-50 dark:bg-slate-950 text-xs">
                      <button
                        type="button"
                        onClick={() => setOnlyEffective(true)}
                        className={`px-3 py-1.5 rounded-md font-medium transition-colors cursor-pointer whitespace-nowrap ${
                          onlyEffective
                            ? 'bg-slate-900 text-white dark:bg-blue-600'
                            : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        Compras efetivas ({totalEfetivos})
                      </button>
                      <button
                        type="button"
                        onClick={() => setOnlyEffective(false)}
                        className={`px-3 py-1.5 rounded-md font-medium transition-colors cursor-pointer whitespace-nowrap ${
                          !onlyEffective
                            ? 'bg-slate-900 text-white dark:bg-blue-600'
                            : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        Todos os pedidos ({totalPedidos})
                      </button>
                    </div>
                  </div>

                  <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                        <tr>
                          <th className="py-3 px-3.5 font-medium whitespace-nowrap">
                            Data da compra
                          </th>
                          <th className="py-3 px-3.5 font-medium whitespace-nowrap">
                            Número do pedido
                          </th>
                          <th className="py-3 px-3.5 font-medium text-right whitespace-nowrap">
                            Valor da compra
                          </th>
                          <th className="py-3 px-3.5 font-medium whitespace-nowrap">
                            Situação comercial
                          </th>
                          <th className="py-3 px-3.5 font-medium whitespace-nowrap">
                            Origem do pedido
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {pedidosVisiveis.length === 0 ? (
                          <tr>
                            <td colSpan={5} className="py-10 text-center text-slate-500 dark:text-slate-400">
                              {onlyEffective
                                ? 'Nenhuma compra efetiva encontrada para este cliente. Alterne para "Todos os pedidos" para verificar orçamentos ou cancelamentos.'
                                : 'Nenhum pedido encontrado para este cliente.'}
                            </td>
                          </tr>
                        ) : (
                          pedidosVisiveis.map((ped) => (
                            <tr
                              key={`${ped.origem}-${ped.pedidoOrigemId}`}
                              onClick={() => void handleInspectOrder(ped.origem, ped.pedidoOrigemId)}
                              className="hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer transition-colors"
                            >
                              <td className="py-2.5 px-3.5 tabular-nums whitespace-nowrap text-slate-700 dark:text-slate-300">
                                <span className="inline-flex items-center gap-1.5">
                                  <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                  {formatDateSP(ped.dataCompra, timezone)}
                                </span>
                              </td>
                              <td className="py-2.5 px-3.5 font-semibold text-slate-900 dark:text-slate-100 tabular-nums whitespace-nowrap">
                                {ped.numeroPedido || '—'}
                              </td>
                              <td className="py-2.5 px-3.5 text-right font-semibold tabular-nums whitespace-nowrap text-slate-900 dark:text-slate-100">
                                {formatCurrencyBRL(ped.valorCompra)}
                              </td>
                              <td className="py-2.5 px-3.5 whitespace-nowrap">
                                <span className={`font-semibold ${SITUACAO_TEXT_COLOR[ped.situacaoCategoria]}`}>
                                  {ped.situacaoComercial}
                                </span>
                                {ped.statusCodigo && (
                                  <span className="ml-1.5 text-slate-400 dark:text-slate-500">
                                    ({ped.statusCodigo})
                                  </span>
                                )}
                              </td>
                              <td className="py-2.5 px-3.5 whitespace-nowrap text-slate-700 dark:text-slate-300">
                                <span className="inline-flex items-center gap-1.5">
                                  <Store className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                  {ped.origemPedidoLabel}
                                </span>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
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
          onClose={() => setSelectedOrder(null)}
        />
      )}
    </>
  );
}
