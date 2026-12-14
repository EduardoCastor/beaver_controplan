export interface FinancialKpis {
  totalReceivableOpen: number;
  totalReceivableOverdue: number;
  totalPayableOpen: number;
  totalPayableOverdue: number;
  realizedInflowMonth: number;
  realizedOutflowMonth: number;
  cashAndBankBalance: number;
  delinquentClientsCount: number;
}

export interface ReceivableItem {
  id: number;
  lojaId: number;
  lojaNome: string;
  clienteId: number;
  clienteNome: string;
  clienteCnpjCpf: string;
  titulo: string;
  emissao: string;
  vencimento: string;
  pagamento: string | null;
  valorTitulo: number;
  valorPago: number;
  valorDesconto: number;
  valorAcrescimo: number;
  saldoAberto: number;
  diasAtraso: number;
  status: 'aberto' | 'vencido' | 'pago' | 'parcial';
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
  emissao: string;
  vencimento: string;
  pagamento: string | null;
  valorTitulo: number;
  valorPago: number;
  valorDesconto: number;
  valorAcrescimo: number;
  saldoAberto: number;
  diasAtraso: number;
  status: 'aberto' | 'vencido' | 'pago' | 'parcial';
  observacao: string | null;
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

export interface FinancialFilterParams {
  page?: number;
  pageSize?: number;
  search?: string;
  lojaId?: number;
  status?: string;
  startDate?: string;
  endDate?: string;
}
