import { useState } from 'react';
import { X } from 'lucide-react';
import type { PedidoDetalhe } from '../../types/erp';
import {
  formatCep,
  formatCpfCnpj,
  formatCurrencyBRL,
  formatDateSP,
  formatDateTimeSP,
  formatNumberBR,
} from '../../utils/formatters';

interface OrderDetailDrawerProps {
  detail: PedidoDetalhe | null;
  loading: boolean;
  error: string | null;
  timezone: string;
  onClose: () => void;
}

type DetailTab = 'geral' | 'itens' | 'pagamentos' | 'cliente' | 'fiscal' | 'historico';

const TABS: Array<{ id: DetailTab; label: string }> = [
  { id: 'geral', label: 'Dados Gerais' },
  { id: 'itens', label: 'Itens' },
  { id: 'pagamentos', label: 'Pagamentos' },
  { id: 'cliente', label: 'Cliente' },
  { id: 'fiscal', label: 'Documento Fiscal' },
  { id: 'historico', label: 'Histórico' },
];

export function OrderDetailDrawer({
  detail,
  loading,
  error,
  timezone,
  onClose,
}: OrderDetailDrawerProps) {
  const [activeTab, setActiveTab] = useState<DetailTab>('geral');

  const resumo = detail?.resumo;
  const totalItensCalculado = (detail?.itens || []).reduce((acc, it) => acc + it.valorTotal, 0);
  const totalPagamentosCalculado = (detail?.pagamentos || []).reduce((acc, pg) => acc + pg.valorLiquido, 0);

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/50">
      <div className="w-full max-w-4xl bg-white dark:bg-slate-900 h-full flex flex-col border-l border-slate-200 dark:border-slate-800 shadow-2xl">
        {/* Cabeçalho do Drawer */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums flex flex-wrap items-center gap-2">
              <span>{resumo ? `ID Lógico: ${resumo.idLogico}` : 'Carregando pedido...'}</span>
              {resumo && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Loja {resumo.lojaId} ({resumo.lojaNome})</span>
                  <span aria-hidden="true">·</span>
                  <span>Origem: {resumo.origem === 'PRE_VENDA' ? 'Pré-Venda' : 'Venda Efetivada'}</span>
                </>
              )}
            </div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 mt-0.5 tabular-nums truncate">
              {resumo ? `Pedido ${resumo.numeroPedido}` : 'Detalhamento do Pedido'}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar detalhamento"
            className="w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-700 inline-flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navegação das 6 Abas */}
        <div className="px-6 border-b border-slate-200 dark:border-slate-800 flex items-center gap-1 overflow-x-auto shrink-0">
          {TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3.5 py-3 text-xs font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'border-slate-900 text-slate-900 dark:border-blue-500 dark:text-blue-400'
                    : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Conteúdo */}
        <div className="flex-1 overflow-y-auto p-6">
          {loading && (
            <div className="py-16 text-center text-sm text-slate-500 dark:text-slate-400">
              Consultando dados completos do pedido...
            </div>
          )}

          {!loading && error && (
            <div className="p-4 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-sm text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          {!loading && !error && detail && resumo && (
            <>
              {/* ABA 1 — DADOS GERAIS */}
              {activeTab === 'geral' && (
                <div className="space-y-6">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    <InfoField label="Identificador Lógico" value={resumo.idLogico} mono />
                    <InfoField label="Número Comercial" value={resumo.numeroPedido} mono />
                    <InfoField label="Loja" value={`Loja ${resumo.lojaId} — ${resumo.lojaNome}`} />
                    <InfoField label="Data do Pedido" value={formatDateTimeSP(resumo.data, timezone)} mono />
                    <InfoField
                      label="Origem do Registro"
                      value={resumo.origem === 'PRE_VENDA' ? 'dbo.PreVendaNota' : 'dbo.NotaVenda'}
                      mono
                    />
                    <InfoField
                      label="Situação Operacional"
                      value={`${resumo.situacaoLabel} (${resumo.statusCodigo} - ${resumo.statusDescricao})`}
                    />
                    <InfoField label="Cliente" value={resumo.clienteNome} />
                    <InfoField label="CPF / CNPJ" value={formatCpfCnpj(resumo.clienteCpfCnpj)} mono />
                    <InfoField label="Vendedor" value={resumo.vendedorNome || 'Não informado'} />
                    <InfoField
                      label="Pré-Venda ID (PreVendaNotaID)"
                      value={resumo.preVendaNotaId ? String(resumo.preVendaNotaId) : 'Não aplicável'}
                      mono
                    />
                    <InfoField
                      label="Venda Efetivada ID (NotaVendaId)"
                      value={resumo.notaVendaId ? String(resumo.notaVendaId) : 'Ainda não efetivada'}
                      mono
                    />
                    <InfoField label="DAV Número" value={resumo.davNumero || '—'} mono />
                  </div>

                  <div className="pt-4 border-t border-slate-200 dark:border-slate-800 grid grid-cols-2 sm:grid-cols-5 gap-4">
                    <InfoField label="Valor Produtos" value={formatCurrencyBRL(resumo.valorProdutos)} mono />
                    <InfoField label="Descontos" value={formatCurrencyBRL(resumo.valorDesconto)} mono />
                    <InfoField label="Acréscimos" value={formatCurrencyBRL(resumo.valorAcrescimo)} mono />
                    <InfoField label="Frete" value={formatCurrencyBRL(resumo.valorFrete)} mono />
                    <InfoField label="Valor Total" value={formatCurrencyBRL(resumo.valorTotal)} mono strong />
                  </div>

                  {resumo.ehMarketplace && (
                    <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
                      <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-3">
                        Origem E-commerce / Marketplace (dbo.DetalheSite)
                      </h3>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <InfoField label="ID Pedido Marketplace" value={resumo.marketplaceOrderId || '—'} mono />
                        <InfoField label="Canal / Origem" value={resumo.marketplaceOrigem || 'Site / Marketplace'} />
                        <InfoField label="Transportadora" value={resumo.transportadoraNome || '—'} />
                      </div>
                    </div>
                  )}

                  <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
                    <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                      Observações do Pedido
                    </h3>
                    <p className="text-sm text-slate-700 dark:text-slate-300 whitespace-pre-wrap">
                      {detail.observacoes || 'Nenhuma observação registrada no ERP.'}
                    </p>
                  </div>

                  {/* Estrutura preparada para futura integração n8n/API (§12) */}
                  <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
                    <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-3">
                      Sincronização Externa (Preparado para futura integração n8n / API)
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 p-3.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                      <InfoField label="Situação da Integração" value="Aguardando implantação (n8n)" />
                      <InfoField
                        label="ID no Sistema de Destino"
                        value={resumo.integracao.destinoPedidoId || '—'}
                        mono
                      />
                      <InfoField
                        label="Última Sincronização"
                        value={
                          resumo.integracao.ultimaSincronizacao
                            ? formatDateTimeSP(resumo.integracao.ultimaSincronizacao, timezone)
                            : '—'
                        }
                        mono
                      />
                      <InfoField
                        label="Retorno da API"
                        value={resumo.integracao.mensagemRetorno || 'Somente consulta nesta versão'}
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* ABA 2 — ITENS */}
              {activeTab === 'itens' && (
                <div className="space-y-4">
                  <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                        <tr>
                          <th className="py-2.5 px-3 font-medium">Código</th>
                          <th className="py-2.5 px-3 font-medium">EAN</th>
                          <th className="py-2.5 px-3 font-medium">Produto</th>
                          <th className="py-2.5 px-3 font-medium">Marca</th>
                          <th className="py-2.5 px-3 font-medium">Un.</th>
                          <th className="py-2.5 px-3 font-medium text-right">Qtd.</th>
                          <th className="py-2.5 px-3 font-medium text-right">Vlr. Unit.</th>
                          <th className="py-2.5 px-3 font-medium text-right">Desconto</th>
                          <th className="py-2.5 px-3 font-medium text-right">Total</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {detail.itens.length === 0 ? (
                          <tr>
                            <td colSpan={9} className="py-8 text-center text-slate-500">
                              Nenhum item encontrado para este pedido.
                            </td>
                          </tr>
                        ) : (
                          detail.itens.map((it) => (
                            <tr key={`${it.origem}-${it.itemOrigemId}`} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                              <td className="py-2.5 px-3 font-mono tabular-nums">{it.codigoInterno || '—'}</td>
                              <td className="py-2.5 px-3 font-mono tabular-nums text-slate-500">{it.ean || '—'}</td>
                              <td className="py-2.5 px-3 font-medium text-slate-900 dark:text-slate-100">{it.descricao}</td>
                              <td className="py-2.5 px-3 text-slate-600 dark:text-slate-400">{it.marca || '—'}</td>
                              <td className="py-2.5 px-3">{it.unidade}</td>
                              <td className="py-2.5 px-3 text-right tabular-nums">{formatNumberBR(it.quantidade, 3)}</td>
                              <td className="py-2.5 px-3 text-right tabular-nums">{formatCurrencyBRL(it.valorUnitario)}</td>
                              <td className="py-2.5 px-3 text-right tabular-nums">{formatCurrencyBRL(it.desconto)}</td>
                              <td className="py-2.5 px-3 text-right font-semibold tabular-nums">
                                {formatCurrencyBRL(it.valorTotal)}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                      {detail.itens.length > 0 && (
                        <tfoot className="bg-slate-50 dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 font-semibold">
                          <tr>
                            <td colSpan={8} className="py-2.5 px-3 text-right">
                              Soma dos Itens:
                            </td>
                            <td className="py-2.5 px-3 text-right tabular-nums">
                              {formatCurrencyBRL(totalItensCalculado)}
                            </td>
                          </tr>
                        </tfoot>
                      )}
                    </table>
                  </div>
                </div>
              )}

              {/* ABA 3 — PAGAMENTOS */}
              {activeTab === 'pagamentos' && (
                <div className="space-y-4">
                  <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400">
                    {resumo.origem === 'NOTA_VENDA'
                      ? 'Nota semântica: Em dbo.NotaVendaPgto, o indicador Pago = 1 indica forma de pagamento confirmada no fechamento da venda/PDV (não garante liquidação bancária de parcelas futuras de boleto).'
                      : 'Nota semântica: Em dbo.PreVendaPgto, modalidades faturadas (boletos) costumam registrar Pago = 0 até o faturamento/baixa financeira.'}
                  </div>

                  <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                        <tr>
                          <th className="py-2.5 px-3 font-medium">Parcela</th>
                          <th className="py-2.5 px-3 font-medium">Modalidade</th>
                          <th className="py-2.5 px-3 font-medium">Vencimento</th>
                          <th className="py-2.5 px-3 font-medium text-right">Valor</th>
                          <th className="py-2.5 px-3 font-medium">Situação</th>
                          <th className="py-2.5 px-3 font-medium">Indicador Pago (ERP)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {detail.pagamentos.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="py-8 text-center text-slate-500">
                              Nenhum registro de pagamento vinculado.
                            </td>
                          </tr>
                        ) : (
                          detail.pagamentos.map((pg, idx) => (
                            <tr key={`${pg.origem}-${pg.pgtoOrigemId}`}>
                              <td className="py-2.5 px-3 tabular-nums">
                                {idx + 1} / {pg.parcelasTotalPedido}
                              </td>
                              <td className="py-2.5 px-3 font-medium text-slate-900 dark:text-slate-100">
                                {pg.codigoModalidade} · {pg.descricaoModalidade}
                              </td>
                              <td className="py-2.5 px-3 tabular-nums">
                                {pg.dataVencimento ? formatDateSP(pg.dataVencimento, timezone) : '—'}
                              </td>
                              <td className="py-2.5 px-3 text-right font-semibold tabular-nums">
                                {formatCurrencyBRL(pg.valorLiquido)}
                              </td>
                              <td className="py-2.5 px-3">{pg.situacaoPagamentoLabel}</td>
                              <td className="py-2.5 px-3 font-mono">
                                {pg.pagoNoErp ? 'Sim (Pago = 1)' : 'Não (Pago = 0)'}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                      {detail.pagamentos.length > 0 && (
                        <tfoot className="bg-slate-50 dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 font-semibold">
                          <tr>
                            <td colSpan={3} className="py-2.5 px-3 text-right">
                              Soma dos Pagamentos:
                            </td>
                            <td className="py-2.5 px-3 text-right tabular-nums">
                              {formatCurrencyBRL(totalPagamentosCalculado)}
                            </td>
                            <td colSpan={2} />
                          </tr>
                        </tfoot>
                      )}
                    </table>
                  </div>
                </div>
              )}

              {/* ABA 4 — CLIENTE */}
              {activeTab === 'cliente' && (
                <div className="space-y-5">
                  {detail.cliente.clienteBalcao && (
                    <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 text-xs text-amber-900 dark:text-amber-200">
                      Pedido registrado sem vínculo de cadastro completo (`clienteId IS NULL`), exibindo os dados informados nos campos de balcão do cabeçalho.
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    <InfoField label="Código do Cliente" value={detail.cliente.codigo || '—'} mono />
                    <InfoField label="Nome / Razão Social" value={detail.cliente.nome} />
                    <InfoField label="Nome Fantasia" value={detail.cliente.fantasia || '—'} />
                    <InfoField label="CPF / CNPJ" value={formatCpfCnpj(detail.cliente.cpfCnpj)} mono />
                    <InfoField label="Inscrição Estadual" value={detail.cliente.inscricaoEstadual || '—'} mono />
                    <InfoField
                      label="Tipo de Pessoa"
                      value={
                        detail.cliente.pessoaFisica === null
                          ? 'Não informado'
                          : detail.cliente.pessoaFisica
                            ? 'Pessoa Física'
                            : 'Pessoa Jurídica'
                      }
                    />
                    <InfoField label="Telefone" value={detail.cliente.telefone || '—'} mono />
                    <InfoField label="E-mail" value={detail.cliente.email || '—'} />
                  </div>

                  <div className="pt-4 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    <InfoField label="Logradouro" value={detail.cliente.logradouro || '—'} />
                    <InfoField label="Número" value={detail.cliente.numero || '—'} mono />
                    <InfoField label="Complemento" value={detail.cliente.complemento || '—'} />
                    <InfoField label="Bairro" value={detail.cliente.bairro || '—'} />
                    <InfoField label="Cidade" value={detail.cliente.cidade || '—'} />
                    <InfoField label="UF" value={detail.cliente.uf || '—'} />
                    <InfoField label="CEP" value={formatCep(detail.cliente.cep)} mono />
                    <InfoField label="Ponto de Referência" value={detail.cliente.pontoReferencia || '—'} />
                  </div>
                </div>
              )}

              {/* ABA 5 — DOCUMENTO FISCAL */}
              {activeTab === 'fiscal' && (
                <div className="space-y-4">
                  {!detail.documentoFiscal.notaFiscalId ? (
                    <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm text-slate-600 dark:text-slate-400">
                      Este pedido ainda não possui Nota Fiscal vinculada (`NotaFiscalId IS NULL`).
                    </div>
                  ) : null}

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    <InfoField
                      label="NotaFiscalId"
                      value={detail.documentoFiscal.notaFiscalId ? String(detail.documentoFiscal.notaFiscalId) : '—'}
                      mono
                    />
                    <InfoField label="Número da Nota" value={detail.documentoFiscal.numero || '—'} mono />
                    <InfoField label="Série" value={detail.documentoFiscal.serie || '—'} mono />
                    <InfoField
                      label="Data de Emissão"
                      value={
                        detail.documentoFiscal.dataEmissao
                          ? formatDateTimeSP(detail.documentoFiscal.dataEmissao, timezone)
                          : '—'
                      }
                      mono
                    />
                    <InfoField
                      label="Situação SEFAZ"
                      value={detail.documentoFiscal.situacaoSefazDescricao || 'Não informada'}
                    />
                    <InfoField
                      label="Valor da Nota"
                      value={
                        detail.documentoFiscal.valorNota !== null
                          ? formatCurrencyBRL(detail.documentoFiscal.valorNota)
                          : '—'
                      }
                      mono
                    />
                    <div className="sm:col-span-2 lg:col-span-3">
                      <InfoField label="Chave NF-e" value={detail.documentoFiscal.chaveNfe || '—'} mono />
                    </div>
                    <InfoField label="Transportadora" value={detail.documentoFiscal.transportadoraNome || '—'} />
                    <InfoField
                      label="CNPJ Transportadora"
                      value={formatCpfCnpj(detail.documentoFiscal.transportadoraCnpj)}
                      mono
                    />
                    <InfoField label="Modalidade de Frete" value={detail.documentoFiscal.modalidadeFrete || '—'} />
                    {detail.documentoFiscal.dtCancelamentoNf && (
                      <InfoField
                        label="Cancelamento Fiscal"
                        value={formatDateTimeSP(detail.documentoFiscal.dtCancelamentoNf, timezone)}
                        mono
                      />
                    )}
                  </div>
                </div>
              )}

              {/* ABA 6 — HISTÓRICO */}
              {activeTab === 'historico' && (
                <div className="space-y-5">
                  <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400">
                    {detail.historico.observacaoConsolidacao}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <InfoField
                      label="Data de Criação"
                      value={formatDateTimeSP(detail.historico.dataCriacao, timezone)}
                      mono
                    />
                    <InfoField
                      label="Última Alteração"
                      value={
                        detail.historico.dtAlteracaoDisponivel
                          ? detail.historico.dtAlteracao
                            ? formatDateTimeSP(detail.historico.dtAlteracao, timezone)
                            : 'Não alterada após criação'
                          : 'Não disponível na tabela dbo.NotaVenda'
                      }
                      mono
                    />
                    <InfoField
                      label="Data de Cancelamento"
                      value={
                        detail.historico.dtCancelamento
                          ? formatDateTimeSP(detail.historico.dtCancelamento, timezone)
                          : 'Não cancelado'
                      }
                      mono
                    />
                    <InfoField
                      label="Motivo do Cancelamento"
                      value={detail.historico.motivoCancelamento || '—'}
                    />
                  </div>

                  <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
                    <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-3">
                      Relacionamento Pré-Venda × Venda Efetivada
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                      <InfoField
                        label="PreVendaNotaID"
                        value={
                          detail.historico.preVendaNotaId ? String(detail.historico.preVendaNotaId) : 'Sem pré-venda (fluxo direto OPD)'
                        }
                        mono
                      />
                      <InfoField
                        label="NotaVendaId"
                        value={detail.historico.notaVendaId ? String(detail.historico.notaVendaId) : 'Sem venda efetivada'}
                        mono
                      />
                      <InfoField
                        label="Número / Série da NotaVenda"
                        value={
                          detail.historico.notaVendaNumero
                            ? `${detail.historico.notaVendaNumero}${detail.historico.notaVendaSerie ? ` · Série ${detail.historico.notaVendaSerie}` : ''}`
                            : '—'
                        }
                        mono
                      />
                      <InfoField
                        label="Data da NotaVenda"
                        value={
                          detail.historico.notaVendaData
                            ? formatDateTimeSP(detail.historico.notaVendaData, timezone)
                            : '—'
                        }
                        mono
                      />
                      <InfoField
                        label="Status da NotaVenda"
                        value={detail.historico.notaVendaStatusDescricao || '—'}
                      />
                      <InfoField
                        label="NotaVenda Cancelada"
                        value={detail.historico.notaVendaId ? (detail.historico.notaVendaCancelada ? 'Sim' : 'Não') : '—'}
                      />
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function InfoField({
  label,
  value,
  mono = false,
  strong = false,
}: {
  label: string;
  value: string;
  mono?: boolean;
  strong?: boolean;
}) {
  return (
    <div>
      <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{label}</div>
      <div
        className={`mt-0.5 text-sm text-slate-900 dark:text-slate-100 break-words ${
          mono ? 'font-mono tabular-nums' : ''
        } ${strong ? 'font-bold' : 'font-medium'}`}
      >
        {value}
      </div>
    </div>
  );
}
