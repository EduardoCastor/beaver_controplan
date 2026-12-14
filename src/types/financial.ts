export type FinancialDataSourceMode = 'sqlserver' | 'demo';

export type FinancialDateField = 'vencimento' | 'emissao' | 'pagamento';

export type FinancialTitleStatus = 'aberto' | 'vencido' | 'pago' | 'parcial';

export interface FinancialMetadata {
  dataSourceMode: FinancialDataSourceMode;
  sqlServerConfigured: boolean;
  message?: string;
}

export interface FinancialKpis extends FinancialMetadata {
  totalReceivableOpen: number;
  totalReceivableOverdue: number;
  totalReceivableUpcoming: number;
  totalPayableOpen: number;
  totalPayableOverdue: number;
  totalPayableUpcoming: number;
  realizedInflowMonth: number;
  realizedOutflowMonth: number;
  cashAndBankBalance: number;
  delinquentClientsCount: number;
  openSuppliersCount: number;
  storeBreakdown: Array<{
    lojaId: number;
    lojaNome: string;
    receivableOpen: number;
    receivableOverdue: number;
    payableOpen: number;
    payableOverdue: number;
  }>;
  periodStart?: string;
  periodEnd?: string;
}

export interface ReceivableItem {
  id: number;
  lojaId: number;
  lojaNome: string;
  clienteId: number;
  clienteNome: string;
  clienteCnpjCpf: string;
  titulo: string;
  emissao: string | null;
  vencimento: string | null;
  pagamento: string | null;
  valorTitulo: number;
  valorPago: number;
  valorDesconto: number;
  valorAcrescimo: number;
  saldoAberto: number;
  diasAtraso: number;
  status: FinancialTitleStatus;
  banco: string | null;
  observacao: string | null;
}

export interface PayableItem {
  id: number;
  lojaId: number;
  lojaNome: string;
  fornecedorId: number;
  fornecedorNome: string;
  fornecedorCnpj: string;
  titulo: string;
  emissao: string | null;
  vencimento: string | null;
  pagamento: string | null;
  valorTitulo: number;
  valorPago: number;
  valorDesconto: number;
  valorAcrescimo: number;
  saldoAberto: number;
  diasAtraso: number;
  status: FinancialTitleStatus;
  observacao: string | null;
}

export interface FinancialTitlesSummary {
  totalValorTitulo: number;
  totalValorPago: number;
  totalSaldoAberto: number;
  totalVencido: number;
  totalTitulos: number;
  statusDistribution: Array<{
    status: FinancialTitleStatus;
    label: string;
    quantidade: number;
    valorTotal: number;
    saldoAberto: number;
  }>;
  timeline: Array<{
    data: string;
    label: string;
    valorTitulo: number;
    saldoAberto: number;
    quantidade: number;
  }>;
}

export interface ReceivablesResponse extends FinancialMetadata {
  data: ReceivableItem[];
  total: number;
  page: number;
  pageSize: number;
  summary: FinancialTitlesSummary;
}

export interface PayablesResponse extends FinancialMetadata {
  data: PayableItem[];
  total: number;
  page: number;
  pageSize: number;
  summary: FinancialTitlesSummary;
}

export interface CashFlowTransaction {
  id: string;
  origem: 'banco' | 'caixa';
  data: string;
  tipo: 'E' | 'S';
  valor: number;
  historico: string;
  contaCodigo: string;
  contaDescricao: string;
  grupoId: number;
  grupoNome: string;
  lojaId: number;
  lojaNome: string;
}

export interface CashFlowProjectedItem {
  id: string;
  natureza: 'receber' | 'pagar';
  dataVencimento: string;
  entidade: string;
  titulo: string;
  lojaId: number;
  lojaNome: string;
  saldoAberto: number;
}

export interface CashFlowSummary {
  entradasRealizadas: number;
  saidasRealizadas: number;
  resultadoLiquidoRealizado: number;
  entradasPrevistas: number;
  saidasPrevistas: number;
  resultadoPrevisto: number;
  saldoAtualCaixaBancos: number;
  saldoProjetado: number;
  dailySeries: Array<{
    data: string;
    label: string;
    entradasRealizadas: number;
    saidasRealizadas: number;
    entradasPrevistas: number;
    saidasPrevistas: number;
  }>;
  groupBreakdown: Array<{
    grupoId: number;
    grupoNome: string;
    tipo: 'E' | 'S';
    valor: number;
  }>;
}

export interface CashFlowResponse extends FinancialMetadata {
  data: CashFlowTransaction[];
  projected: CashFlowProjectedItem[];
  total: number;
  page: number;
  pageSize: number;
  summary: CashFlowSummary;
}

export interface DelinquentClient {
  clienteId: number;
  clienteNome: string;
  cnpjCpf: string;
  telefone: string;
  cidadeUf: string;
  titulosVencidosCount: number;
  maiorAtrasoDias: number;
  totalAberto: number;
  totalVencido: number;
  aging1to7: number;
  aging8to15: number;
  aging16to30: number;
  aging31to60: number;
  aging61to90: number;
  agingOver90: number;
}

export interface DelinquencySummary {
  totalClientes: number;
  totalTitulosVencidos: number;
  totalGeralAberto: number;
  totalGeralVencido: number;
  maiorAtrasoDias: number;
  aging: {
    aging1to7: number;
    aging8to15: number;
    aging16to30: number;
    aging31to60: number;
    aging61to90: number;
    agingOver90: number;
  };
}

export interface DelinquencyResponse extends FinancialMetadata {
  data: DelinquentClient[];
  total: number;
  page: number;
  pageSize: number;
  summary: DelinquencySummary;
}

export interface SupplierOpenItem {
  fornecedorId: number;
  fornecedorNome: string;
  cnpj: string;
  titulosAbertosCount: number;
  totalAberto: number;
  totalVencido: number;
  venceHoje: number;
  vence7Dias: number;
  vence15Dias: number;
  vence30Dias: number;
  venceMais30: number;
}

export interface SuppliersOpenSummary {
  totalFornecedores: number;
  totalTitulosAbertos: number;
  totalGeralAberto: number;
  totalGeralVencido: number;
  totalVenceHoje: number;
  totalVence7Dias: number;
  totalVence15Dias: number;
  totalVence30Dias: number;
  totalVenceMais30: number;
}

export interface SuppliersOpenResponse extends FinancialMetadata {
  data: SupplierOpenItem[];
  total: number;
  page: number;
  pageSize: number;
  summary: SuppliersOpenSummary;
}

export interface FinancialFilterParams {
  page?: number;
  pageSize?: number;
  search?: string;
  lojaId?: number;
  status?: string;
  startDate?: string;
  endDate?: string;
  dateField?: FinancialDateField;
  tipo?: '' | 'E' | 'S';
  origem?: '' | 'banco' | 'caixa';
  minDays?: number;
  dueBucket?: '' | 'vencidos' | 'hoje' | '7d' | '15d' | '30d';
  sortBy?: string;
  sortDir?: 'asc' | 'desc';
}
