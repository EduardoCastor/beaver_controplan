import type { OrigemPedido, PeriodRangeInfo } from './erp';

export type ProductAreaTab = 'purchases' | 'sales' | 'stock' | 'validity';

export type ProductPurchaseSortBy = 'data' | 'valor' | 'quantidade' | 'nome';

export interface ProductPurchaseListQuery {
  dataInicio?: string;
  dataFim?: string;
  search?: string;
  fornecedorId?: number | 'todos';
  scope?: 'historico' | 'periodo';
  includeWithoutPurchase?: boolean;
  sortBy?: ProductPurchaseSortBy;
  sortDir?: 'asc' | 'desc';
  page?: number;
  pageSize?: number;
}

export interface ProductLastPurchaseItem {
  produtoId: number;
  produtoGradeId: number | null;
  codigo: string;
  nome: string;
  categoria: string;
  unidade: string;
  dataUltimaCompra: string | null;
  fornecedorId: number | null;
  fornecedorNome: string | null;
  quantidadeComprada: number | null;
  valorUnitario: number | null;
  valorTotalCompra: number | null;
  numeroDocumento: string | null;
  lojaNome: string | null;
  totalComprasHistorico: number;
}

export interface ProductSupplierOption {
  fornecedorId: number;
  nome: string;
}

export interface ProductSupplierChartItem {
  fornecedorId: number;
  fornecedorNome: string;
  valorTotal: number;
  comprasQtd: number;
}

export interface ProductPurchasesResponse {
  dataSourceMode: 'sqlserver' | 'demo';
  period: PeriodRangeInfo;
  kpis: {
    valorTotalComprasPeriodo: number;
    produtosCompradosQtd: number;
    numeroFornecedores: number;
    quantidadeComprasRealizadas: number;
    valorMedioCompras: number;
  };
  topFornecedoresPeriodo: ProductSupplierChartItem[];
  fornecedores: ProductSupplierOption[];
  items: ProductLastPurchaseItem[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  definicoes: string[];
}

export interface ProductPurchaseHistoryEntry {
  notaCompraId: number;
  notaCompraProdutoId: number;
  data: string;
  fornecedorId: number | null;
  fornecedorNome: string;
  documento: string;
  quantidade: number;
  valorUnitario: number;
  valorTotal: number;
  unidade: string;
  lojaNome: string;
}

export interface ProductPurchaseHistoryResponse {
  dataSourceMode: 'sqlserver' | 'demo';
  produto: {
    produtoId: number;
    codigo: string;
    nome: string;
    categoria: string;
    marca: string | null;
    unidade: string;
  };
  resumo: {
    totalCompras: number;
    quantidadeTotalComprada: number;
    valorTotalComprado: number;
    dataUltimaCompra: string | null;
    valorUnitarioUltimaCompra: number | null;
    ultimoFornecedor: string | null;
  };
  historico: ProductPurchaseHistoryEntry[];
}

export type ProductSaleSortBy =
  | 'ultimaVenda'
  | 'diasSemVender'
  | 'quantidade'
  | 'faturamento'
  | 'nome';

export interface ProductSalesListQuery {
  dataInicio?: string;
  dataFim?: string;
  lojaId?: number | 'todas';
  search?: string;
  clienteBusca?: string;
  minInactiveDays?: number;
  includeWithoutSales?: boolean;
  billingStatuses?: string[];
  sortBy?: ProductSaleSortBy;
  sortDir?: 'asc' | 'desc';
  page?: number;
  pageSize?: number;
}

export interface ProductLastSaleItem {
  produtoId: number;
  produtoGradeId: number | null;
  codigo: string;
  nome: string;
  categoria: string;
  unidade: string;
  dataUltimaVenda: string | null;
  diasSemVender: number | null;
  clienteId: number | null;
  clienteNome: string | null;
  quantidadeVendida: number | null;
  valorUnitario: number | null;
  valorTotalVenda: number | null;
  numeroPedido: string | null;
  origemRegistro: OrigemPedido | null;
  pedidoOrigemId: number | null;
  lojaId: number | null;
  origemVendaNome: string | null;
  quantidadeNoPeriodo: number;
  faturamentoNoPeriodo: number;
}

export interface ProductSalesResponse {
  dataSourceMode: 'sqlserver' | 'demo';
  period: PeriodRangeInfo;
  activeBillingStatusesLoja1: string[];
  kpis: {
    faturamentoTotalPeriodo: number;
    quantidadeTotalVendida: number;
    numeroProdutosVendidos: number;
    quantidadeClientesCompradores: number;
    ticketMedioPorProduto: number;
  };
  topProdutosPeriodo: Array<{
    produtoId: number;
    codigo: string;
    nome: string;
    quantidadeVendida: number;
    faturamento: number;
  }>;
  items: ProductLastSaleItem[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  definicoes: string[];
}

export interface ProductSaleHistoryEntry {
  origem: OrigemPedido;
  pedidoOrigemId: number;
  data: string;
  clienteId: number | null;
  clienteNome: string;
  pedidoNumero: string;
  quantidade: number;
  valorUnitario: number;
  valorTotal: number;
  unidade: string;
  lojaId: number;
  origemVendaNome: string;
}

export interface ProductSaleHistoryResponse {
  dataSourceMode: 'sqlserver' | 'demo';
  activeBillingStatusesLoja1: string[];
  produto: {
    produtoId: number;
    codigo: string;
    nome: string;
    categoria: string;
    marca: string | null;
    unidade: string;
  };
  resumo: {
    totalVendas: number;
    quantidadeTotalVendida: number;
    faturamentoTotal: number;
    dataUltimaVenda: string | null;
    diasSemVender: number | null;
    ultimoCliente: string | null;
  };
  historico: ProductSaleHistoryEntry[];
}

export type StockStatusCategory = 'normal' | 'baixo' | 'sem_estoque' | 'sem_minimo';
export type ProductStockSortBy = 'quantidade' | 'valorTotal' | 'nome' | 'codigo';

export interface ProductStockListQuery {
  search?: string;
  categoria?: string;
  situacao?: StockStatusCategory | 'todas';
  depositoId?: number | 'todos' | 'comerciais';
  onlyActive?: boolean;
  sortBy?: ProductStockSortBy;
  sortDir?: 'asc' | 'desc';
  page?: number;
  pageSize?: number;
}

export interface ProductStockItem {
  produtoId: number;
  produtoGradeId: number | null;
  codigo: string;
  nome: string;
  categoria: string;
  unidade: string;
  ativo: boolean;
  estoqueAtual: number;
  estoqueMinimo: number | null;
  estoqueMaximo: number | null;
  custoUnitario: number | null;
  valorTotalEstoque: number;
  depositoNome: string;
  localizacao: string | null;
  reservas: number;
  situacaoEstoque: StockStatusCategory;
  situacaoLabel: string;
}

export interface ProductStockDepositOption {
  depositoId: number;
  nome: string;
  comercial: boolean;
}

export interface ProductStockResponse {
  dataSourceMode: 'sqlserver' | 'demo';
  posicaoAtualEm: string;
  kpis: {
    totalProdutosCadastrados: number;
    produtosComEstoque: number;
    produtosEstoqueBaixo: number;
    produtosSemEstoque: number;
    valorTotalEstimadoEstoque: number;
  };
  categorias: string[];
  depositos: ProductStockDepositOption[];
  items: ProductStockItem[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  definicoes: string[];
}

export interface ProductStockDepositBalance {
  depositoId: number;
  depositoNome: string;
  estoqueAtual: number;
  estoqueMinimo: number | null;
  estoqueMaximo: number | null;
  reservas: number;
  custoUnitario: number | null;
  valorTotalEstoque: number;
  localizacao: string | null;
  situacaoEstoque: StockStatusCategory;
  situacaoLabel: string;
}

export interface ProductStockMovementEntry {
  movimentoId: number;
  data: string;
  tipo: 'entrada' | 'saida' | 'ajuste';
  tipoLabel: string;
  quantidade: number;
  saldoAnterior: number | null;
  saldoAtual: number | null;
  documento: string | null;
  historico: string;
  depositoNome: string;
  lote: string | null;
}

export interface ProductStockDetailResponse {
  dataSourceMode: 'sqlserver' | 'demo';
  produto: {
    produtoId: number;
    codigo: string;
    nome: string;
    categoria: string;
    marca: string | null;
    unidade: string;
    ativo: boolean;
  };
  resumo: {
    estoqueAtualTotal: number;
    estoqueMinimoTotal: number | null;
    estoqueMaximoTotal: number | null;
    custoUnitarioMedio: number | null;
    valorTotalEstimado: number;
    situacaoEstoque: StockStatusCategory;
    situacaoLabel: string;
  };
  depositos: ProductStockDepositBalance[];
  movimentacoesDisponiveis: boolean;
  movimentacoes: ProductStockMovementEntry[];
}

export type ExpirationStatusCategory =
  | 'vencido'
  | 'ate_7'
  | 'de_8_a_15'
  | 'de_16_a_30'
  | 'de_31_a_60'
  | 'acima_60';

export type ProductValiditySortBy = 'validade' | 'quantidade' | 'valor' | 'nome';

export interface ProductValidityListQuery {
  search?: string;
  fornecedorId?: number | 'todos';
  lote?: string;
  situacao?: ExpirationStatusCategory | 'todas';
  depositoId?: number | 'todos' | 'comerciais';
  dataInicio?: string;
  dataFim?: string;
  includeZeroBalance?: boolean;
  sortBy?: ProductValiditySortBy;
  sortDir?: 'asc' | 'desc';
  page?: number;
  pageSize?: number;
}

export interface ProductValidityLotItem {
  loteId: number;
  produtoId: number;
  produtoGradeId: number | null;
  codigo: string;
  nome: string;
  unidade: string;
  lote: string;
  dataFabricacao: string | null;
  dataValidade: string | null;
  diasParaVencer: number | null;
  quantidadeDisponivel: number;
  custoUnitario: number | null;
  valorTotalLote: number;
  fornecedorId: number | null;
  fornecedorNome: string | null;
  depositoId: number;
  depositoNome: string;
  situacaoValidade: ExpirationStatusCategory;
  situacaoLabel: string;
}

export interface ProductValidityResponse {
  dataSourceMode: 'sqlserver' | 'demo';
  disponivelNoBanco: boolean;
  mensagemIndisponibilidade?: string;
  kpis: {
    produtosVencidos: number;
    vencem7Dias: number;
    vencem15Dias: number;
    vencem30Dias: number;
    vencem60Dias: number;
    valorFinanceiroEmRisco: number;
  };
  fornecedores: ProductSupplierOption[];
  depositos: ProductStockDepositOption[];
  items: ProductValidityLotItem[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  definicoes: string[];
}

export interface ProductValidityDetailResponse {
  dataSourceMode: 'sqlserver' | 'demo';
  disponivelNoBanco: boolean;
  produto: {
    produtoId: number;
    codigo: string;
    nome: string;
    categoria: string;
    marca: string | null;
    unidade: string;
  };
  resumo: {
    totalLotes: number;
    quantidadeTotalLotes: number;
    valorTotalLotes: number;
    lotesVencidos: number;
    lotesProximosVencimento: number;
  };
  lotes: ProductValidityLotItem[];
}
