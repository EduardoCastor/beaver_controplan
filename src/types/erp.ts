export type OrigemPedido = 'PRE_VENDA' | 'NOTA_VENDA';

export type SituacaoCategoria =
  | 'aguardando_confirmacao'
  | 'aguardando_pagamento'
  | 'confirmado'
  | 'faturado'
  | 'cancelado'
  | 'devolvido'
  | 'outros';

export type IntegracaoStatus =
  | 'NAO_CONFIGURADO'
  | 'PENDENTE'
  | 'PROCESSANDO'
  | 'ENVIADO'
  | 'ERRO'
  | 'ATUALIZADO'
  | 'CANCELADO_DESTINO';

export type UserRole = 'admin' | 'gestor' | 'consulta';

export type AuthSource = 'controplan' | 'local_emergency' | 'local_demo';

export interface AppPermissions {
  overview: boolean;
  dashboard: boolean;
  orders: boolean;
  productsSales: boolean;
  productsStockPurchase: boolean;
  export: boolean;
  admin: boolean;
  financialOverview: boolean;
  financialReceivable: boolean;
  financialPayable: boolean;
  financialCashFlow: boolean;
  financialDelinquency: boolean;
  financialSuppliers: boolean;
}

export type PermissionKey = keyof AppPermissions;

export interface AuthUser {
  id: string;
  username: string;
  name: string;
  email: string;
  role: UserRole;
  active: boolean;
  createdAt: string;
  authSource?: AuthSource;
  controplanUserId?: number;
  groups?: string[];
  permissions?: AppPermissions;
  vendedorId?: number | null;
  vendedorNome?: string | null;
}

export interface StatusCatalogoItem {
  statusId: number;
  cdStatus: string;
  dsStatus: string;
  categoria: SituacaoCategoria;
  categoriaLabel: string;
  origemObservacao: string;
}

export interface StoreConfig {
  lojaId: number;
  codigo: string;
  nomeExibicao: string;
  nomeOriginalErp: string;
  origemPrincipal: OrigemPedido;
  ativa: boolean;
}

export interface AppSettings {
  appName: string;
  timezone: string;
  defaultPageSize: number;
  denseTable: boolean;
  darkModeDefault: boolean;
  showIntegrationColumns: boolean;
  billingStatusCodesLoja1: string[];
  stores: StoreConfig[];
  statusOverrides: Record<number, SituacaoCategoria>;
}

export interface PedidoIntegracaoInfo {
  situacao: IntegracaoStatus;
  destinoPedidoId: string | null;
  ultimaSincronizacao: string | null;
  mensagemRetorno: string | null;
}

export interface PedidoResumo {
  idLogico: string;
  origem: OrigemPedido;
  pedidoOrigemId: number;
  preVendaNotaId: number | null;
  notaVendaId: number | null;
  notaFiscalId: number | null;
  lojaId: number;
  lojaNome: string;
  numeroPedido: string;
  serieVenda: string | null;
  davNumero: string | null;
  data: string;
  dtAlteracao: string | null;
  dtCancelamento: string | null;
  cancelado: boolean;
  motivoCancelamento: string | null;
  statusId: number;
  statusCodigo: string;
  statusDescricao: string;
  situacaoCategoria: SituacaoCategoria;
  situacaoLabel: string;
  clienteId: number | null;
  clienteCodigo: string | null;
  clienteNome: string;
  clienteCpfCnpj: string | null;
  vendedorId: number | null;
  vendedorNome: string | null;
  quantidadeItens: number;
  valorProdutos: number;
  valorDesconto: number;
  valorAcrescimo: number;
  valorFrete: number;
  valorTotal: number;
  ehMarketplace: boolean;
  marketplaceOrderId: string | null;
  marketplaceOrigem: string | null;
  transportadoraNome: string | null;
  possuiNotaFiscal: boolean;
  nfNumero: string | null;
  nfSerie: string | null;
  situacaoFiscal: string;
  integracao: PedidoIntegracaoInfo;
}

export interface PedidoItem {
  itemOrigemId: number;
  origem: OrigemPedido;
  produtoGradeId: number | null;
  produtoId: number | null;
  codigoInterno: string;
  ean: string | null;
  descricao: string;
  marca: string | null;
  unidade: string;
  quantidade: number;
  valorUnitario: number;
  desconto: number;
  valorTotal: number;
  observacao: string | null;
}

export interface PedidoPagamento {
  pgtoOrigemId: number;
  origem: OrigemPedido;
  modalidadeId: number;
  codigoModalidade: string;
  descricaoModalidade: string;
  valorBruto: number;
  valorDesconto: number;
  valorLiquido: number;
  parcelasTotalPedido: number;
  dataVencimento: string | null;
  pagoNoErp: boolean;
  situacaoPagamentoLabel: string;
  observacaoSemantica: string;
}

export interface PedidoClienteDetalhe {
  clienteId: number | null;
  codigo: string | null;
  nome: string;
  fantasia: string | null;
  cpfCnpj: string | null;
  inscricaoEstadual: string | null;
  pessoaFisica: boolean | null;
  email: string | null;
  telefone: string | null;
  logradouro: string | null;
  numero: string | null;
  complemento: string | null;
  bairro: string | null;
  cidade: string | null;
  uf: string | null;
  cep: string | null;
  pontoReferencia: string | null;
  clienteBalcao: boolean;
}

export interface PedidoDocumentoFiscal {
  notaFiscalId: number | null;
  numero: string | null;
  serie: string | null;
  dataEmissao: string | null;
  chaveNfe: string | null;
  situacaoSefazId: number | null;
  situacaoSefazDescricao: string | null;
  dtCancelamentoNf: string | null;
  transportadoraNome: string | null;
  transportadoraCnpj: string | null;
  modalidadeFrete: string | null;
  valorNota: number | null;
}

export interface PedidoHistorico {
  origem: OrigemPedido;
  dataCriacao: string;
  dtAlteracao: string | null;
  dtAlteracaoDisponivel: boolean;
  dtCancelamento: string | null;
  motivoCancelamento: string | null;
  preVendaNotaId: number | null;
  notaVendaId: number | null;
  notaVendaNumero: string | null;
  notaVendaSerie: string | null;
  notaVendaData: string | null;
  notaVendaStatusDescricao: string | null;
  notaVendaCancelada: boolean;
  observacaoConsolidacao: string;
}

export interface PedidoDetalhe {
  resumo: PedidoResumo;
  observacoes: string | null;
  itens: PedidoItem[];
  pagamentos: PedidoPagamento[];
  cliente: PedidoClienteDetalhe;
  documentoFiscal: PedidoDocumentoFiscal;
  historico: PedidoHistorico;
}

export interface OrderFilters {
  dataInicio?: string;
  dataFim?: string;
  lojaId?: number | 'todas';
  clienteBusca?: string;
  clienteCodigo?: string;
  pedidoNumero?: string;
  pedidoId?: string;
  origem?: OrigemPedido | 'todas';
  situacao?: SituacaoCategoria | 'todas';
  statusId?: number | 'todos';
  vendedorId?: number | 'todos';
  produtoBusca?: string;
  eanBusca?: string;
  marketplace?: 'todos' | 'sim' | 'nao';
  transportadoraBusca?: string;
  comNotaFiscal?: 'todos' | 'sim' | 'nao';
  comVendaEfetivada?: 'todos' | 'sim' | 'nao';
  sortBy?: 'data' | 'valorTotal' | 'numeroPedido';
  sortDir?: 'asc' | 'desc';
  page?: number;
  pageSize?: number;
}

export interface OrdersPagedResponse {
  items: PedidoResumo[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  totalsSummary: {
    valorTotalSomado: number;
    quantidadeTotalItens: number;
  };
  dataSourceMode: 'sqlserver' | 'demo';
}

export interface DashboardMetrics {
  dataSourceMode: 'sqlserver' | 'demo';
  kpis: {
    totalPedidos: number;
    pedidosLoja1: number;
    pedidosLoja2: number;
    valorTotal: number;
    ticketMedio: number;
    pendentes: number;
    confirmados: number;
    cancelados: number;
    marketplace: number;
    faturados: number;
  };
  pedidosPorDia: Array<{ data: string; label: string; quantidade: number; valor: number }>;
  pedidosPorMes: Array<{ mes: string; label: string; loja1Qtd: number; loja2Qtd: number; valorTotal: number }>;
  comparativoLojas: Array<{ lojaId: number; lojaNome: string; quantidade: number; valorTotal: number }>;
  distribuicaoSituacao: Array<{ categoria: SituacaoCategoria; label: string; quantidade: number; valorTotal: number }>;
  vendasPorVendedor: Array<{ vendedorId: number | null; vendedorNome: string; quantidade: number; valorTotal: number }>;
  participacaoMarketplace: Array<{ canal: string; quantidade: number; valorTotal: number }>;
  evolucaoValores: Array<{ data: string; label: string; valorLoja1: number; valorLoja2: number; valorTotal: number }>;
  metodologia: string[];
}

export interface CatalogosMeta {
  dataSourceMode: 'sqlserver' | 'demo';
  sqlServerConfigured: boolean;
  sqlServerReachable: boolean;
  sqlServerMessage: string;
  lojas: StoreConfig[];
  vendedores: Array<{ vendedorId: number; nome: string; lojaId: number | null }>;
  statusCatalogo: StatusCatalogoItem[];
  transportadoras: Array<{ nome: string }>;
}

export type AnalyticsGranularity = 'day' | 'week' | 'month' | 'year';

export interface AnalyticsFilters {
  dataInicio?: string;
  dataFim?: string;
  lojaId?: number | 'todas';
  situacao?: SituacaoCategoria | 'todas';
  statusId?: number | 'todos';
  vendedorId?: number | 'todos';
  clienteBusca?: string;
  produtoBusca?: string;
  pedidoNumero?: string;
  granularity?: AnalyticsGranularity;
  inactiveDays?: number;
  billingStatuses?: string[];
}

export interface KpiComparison {
  atual: number;
  anterior: number | null;
  variacaoPercentual: number | null;
}

export interface PeriodRangeInfo {
  dataInicio: string | null;
  dataFim: string | null;
  prevDataInicio: string | null;
  prevDataFim: string | null;
  diasPeriodo: number | null;
  comparacaoDisponivel: boolean;
}

export interface AnalyticsSeriesPoint {
  chave: string;
  label: string;
  faturamento: number;
  faturamentoAnterior: number | null;
  pedidosFaturados: number;
  pedidosEmAberto: number;
  pedidosCancelados: number;
  unidadesVendidas: number;
  ticketMedio: number;
  valorLoja1: number;
  valorLoja2: number;
  pedidosLoja1: number;
  pedidosLoja2: number;
}

export interface OverviewAnalyticsResponse {
  dataSourceMode: 'sqlserver' | 'demo';
  period: PeriodRangeInfo;
  activeBillingStatusesLoja1: string[];
  inactiveDaysThreshold: number;
  kpis: {
    faturamentoPeriodo: KpiComparison;
    totalPedidosFaturados: KpiComparison;
    quantidadeItensVendidos: KpiComparison;
    ticketMedio: KpiComparison;
    clientesAtivos: KpiComparison;
    novosClientes: KpiComparison;
    clientesSemComprasRecentes: number;
    valorMedioPorPedidoGeral: KpiComparison;
    pedidosEmAbertoQtd: number;
    pedidosEmAbertoValor: number;
    pedidosCanceladosQtd: number;
  };
  evolucaoDiaria: AnalyticsSeriesPoint[];
  evolucaoMensal: AnalyticsSeriesPoint[];
  comparativoLojas: Array<{
    lojaId: number;
    lojaNome: string;
    pedidosFaturados: number;
    faturamento: number;
    unidadesVendidas: number;
  }>;
  topVendedores: Array<{
    vendedorId: number | null;
    vendedorNome: string;
    pedidosFaturados: number;
    faturamento: number;
    ticketMedio: number;
  }>;
  participacaoCanal: Array<{
    canal: string;
    pedidos: number;
    faturamento: number;
  }>;
  metodologia: string[];
}

export interface SalesDashboardResponse {
  dataSourceMode: 'sqlserver' | 'demo';
  granularity: AnalyticsGranularity;
  period: PeriodRangeInfo;
  activeBillingStatusesLoja1: string[];
  resumo: {
    faturamentoAtual: number;
    faturamentoAnterior: number | null;
    variacaoFaturamentoPct: number | null;
    pedidosFaturados: number;
    pedidosEmAberto: number;
    pedidosCancelados: number;
    unidadesVendidas: number;
    ticketMedio: number;
  };
  serieTemporal: AnalyticsSeriesPoint[];
  evolucaoMensalLojas: AnalyticsSeriesPoint[];
  comparativoLojas: Array<{
    lojaId: number;
    lojaNome: string;
    pedidosFaturados: number;
    faturamento: number;
    ticketMedio: number;
  }>;
  distribuicaoSituacao: Array<{
    categoria: SituacaoCategoria;
    label: string;
    quantidade: number;
    valorTotal: number;
  }>;
  vendasPorVendedor: Array<{
    vendedorId: number | null;
    vendedorNome: string;
    pedidosFaturados: number;
    faturamento: number;
    ticketMedio: number;
  }>;
  participacaoMarketplace: Array<{
    canal: string;
    quantidade: number;
    valorTotal: number;
  }>;
  metodologia: string[];
}

export type CustomerLastPurchaseSortBy = 'diasSemComprar' | 'nome' | 'data' | 'valor';

export interface CustomerLastPurchasesQuery {
  search?: string;
  minInactiveDays?: number;
  sortBy?: CustomerLastPurchaseSortBy;
  sortDir?: 'asc' | 'desc';
  page?: number;
  pageSize?: number;
  lojaId?: number | 'todas';
  billingStatuses?: string[];
}

export interface CustomerLastPurchaseItem {
  clienteId: number;
  clienteCodigo: string | null;
  clienteNome: string;
  clienteCpfCnpj: string | null;
  dataUltimaCompra: string;
  valorUltimaCompra: number;
  diasSemComprar: number;
  lojaUltimaCompraId: number;
  lojaUltimaCompraNome: string;
  numeroUltimoPedido: string;
}

export interface CustomerLastPurchasesResponse {
  dataSourceMode: 'sqlserver' | 'demo';
  activeBillingStatusesLoja1: string[];
  items: CustomerLastPurchaseItem[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface TopCustomerItem {
  posicao: number;
  clienteId: number;
  clienteCodigo: string | null;
  clienteNome: string;
  clienteCpfCnpj: string | null;
  totalComprado: number;
  numeroCompras: number;
  ticketMedio: number;
  ultimaCompraNoPeriodo: string;
}

export interface TopCustomersResponse {
  dataSourceMode: 'sqlserver' | 'demo';
  period: PeriodRangeInfo;
  activeBillingStatusesLoja1: string[];
  items: TopCustomerItem[];
}

export interface CustomerProfileDetail {
  clienteId: number;
  codigo: string | null;
  nome: string;
  fantasia: string | null;
  cpfCnpj: string | null;
  telefone: string | null;
  email: string | null;
  cidade: string | null;
  uf: string | null;
  ativo: boolean | null;
}

export interface CustomerPurchaseHistoryOrder {
  origem: OrigemPedido;
  pedidoOrigemId: number;
  dataCompra: string;
  numeroPedido: string;
  valorCompra: number;
  situacaoComercial: string;
  situacaoCategoria: SituacaoCategoria;
  statusCodigo: string;
  ehCompraEfetiva: boolean;
  lojaId: number;
  lojaNome: string;
  origemPedidoLabel: string;
  vendedorNome: string | null;
  ehMarketplace: boolean;
  canalVenda: string;
}

export interface CustomerHistoryResponse {
  dataSourceMode: 'sqlserver' | 'demo';
  activeBillingStatusesLoja1: string[];
  cliente: CustomerProfileDetail;
  resumoHistorico: {
    totalComprasEfetivas: number;
    valorTotalHistorico: number;
    ticketMedioHistorico: number;
    dataUltimaCompra: string | null;
    valorUltimaCompra: number | null;
    diasSemComprar: number | null;
    origensAtendidas: string[];
  };
  pedidos: CustomerPurchaseHistoryOrder[];
}


