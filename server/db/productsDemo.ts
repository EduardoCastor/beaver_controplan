import type { AppSettings, PeriodRangeInfo } from '../../src/types/erp.ts';
import type {
  ExpirationStatusCategory,
  ProductLastPurchaseItem,
  ProductLastSaleItem,
  ProductPurchaseHistoryEntry,
  ProductPurchaseHistoryResponse,
  ProductPurchaseListQuery,
  ProductPurchasesResponse,
  ProductSaleHistoryEntry,
  ProductSaleHistoryResponse,
  ProductSalesListQuery,
  ProductSalesResponse,
  ProductStockDepositBalance,
  ProductStockDepositOption,
  ProductStockDetailResponse,
  ProductStockItem,
  ProductStockListQuery,
  ProductStockMovementEntry,
  ProductStockResponse,
  ProductSupplierOption,
  ProductValidityDetailResponse,
  ProductValidityListQuery,
  ProductValidityLotItem,
  ProductValidityResponse,
  StockStatusCategory,
} from '../../src/types/products.ts';
import { getDemoOrderSeeds } from './demoRepository.ts';

interface DemoProductCatalogEntry {
  produtoId: number;
  produtoGradeId: number;
  codigo: string;
  nome: string;
  categoria: string;
  marca: string;
  unidade: string;
  ativo: boolean;
}

interface DemoPurchaseSeed {
  notaCompraId: number;
  notaCompraProdutoId: number;
  produtoId: number;
  data: string;
  fornecedorId: number;
  fornecedorNome: string;
  documento: string;
  quantidade: number;
  valorUnitario: number;
  valorTotal: number;
  lojaId: number;
}

interface DemoStockSeed {
  produtoId: number;
  depositoId: number;
  depositoNome: string;
  comercial: boolean;
  estoqueAtual: number;
  estoqueMinimo: number | null;
  estoqueMaximo: number | null;
  reservas: number;
  custoUnitario: number;
  localizacao: string | null;
}

interface DemoMovementSeed {
  movimentoId: number;
  produtoId: number;
  data: string;
  tipo: 'entrada' | 'saida' | 'ajuste';
  quantidade: number;
  saldoAnterior: number;
  saldoAtual: number;
  documento: string | null;
  historico: string;
  depositoNome: string;
  lote: string | null;
}

interface DemoLotSeed {
  loteId: number;
  produtoId: number;
  lote: string;
  dataFabricacao: string | null;
  daysOffsetFromToday: number;
  quantidadeDisponivel: number;
  custoUnitario: number;
  fornecedorId: number | null;
  fornecedorNome: string | null;
  depositoId: number;
  depositoNome: string;
}

const STOCK_STATUS_LABELS: Record<StockStatusCategory, string> = {
  normal: 'Estoque normal',
  baixo: 'Estoque baixo',
  sem_estoque: 'Sem estoque',
  sem_minimo: 'Sem estoque mínimo definido',
};

const VALIDITY_STATUS_LABELS: Record<ExpirationStatusCategory, string> = {
  vencido: 'Vencido',
  ate_7: 'Vence em até 7 dias',
  de_8_a_15: 'Vence entre 8 e 15 dias',
  de_16_a_30: 'Vence entre 16 e 30 dias',
  de_31_a_60: 'Vence entre 31 e 60 dias',
  acima_60: 'Validade superior a 60 dias',
};

function classifyStock(qty: number, minQty: number | null): StockStatusCategory {
  if (qty <= 0) return 'sem_estoque';
  if (minQty === null || minQty <= 0) return 'sem_minimo';
  if (qty <= minQty) return 'baixo';
  return 'normal';
}

function classifyValidity(days: number | null): ExpirationStatusCategory {
  if (days === null) return 'acima_60';
  if (days < 0) return 'vencido';
  if (days <= 7) return 'ate_7';
  if (days <= 15) return 'de_8_a_15';
  if (days <= 30) return 'de_16_a_30';
  if (days <= 60) return 'de_31_a_60';
  return 'acima_60';
}

function isoDaysOffset(daysOffset: number): string {
  const now = new Date();
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + daysOffset, 12, 0, 0));
  return d.toISOString();
}

function diffDaysFromToday(isoDate: string): number {
  const todayUtc = Date.UTC(new Date().getFullYear(), new Date().getMonth(), new Date().getDate());
  const d = new Date(isoDate);
  const targetUtc = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  return Math.round((targetUtc - todayUtc) / 86_400_000);
}

const DEMO_PRODUCTS: DemoProductCatalogEntry[] = [
  { produtoId: 7565, produtoGradeId: 166994, codigo: '007565', nome: 'JOELHO 90 GRAUS ESGOTO 100MM REFORCADO', categoria: 'HIDRÁULICA E CONEXÕES', marca: 'TIGRE', unidade: 'PEÇA', ativo: true },
  { produtoId: 4849, produtoGradeId: 164179, codigo: '004849', nome: 'REGISTRO ESFERA SOLDAVEL 50MM', categoria: 'HIDRÁULICA E CONEXÕES', marca: 'TIGRE', unidade: 'PEÇA', ativo: true },
  { produtoId: 8122, produtoGradeId: 162754, codigo: '008122', nome: 'TUBO SOLDAVEL MARROM 50MM 6M', categoria: 'TUBOS E PVC', marca: 'AMANCO', unidade: 'PEÇA', ativo: true },
  { produtoId: 3742, produtoGradeId: 165109, codigo: '003742', nome: 'LUVA SOLDAVEL 25MM', categoria: 'HIDRÁULICA E CONEXÕES', marca: 'TIGRE', unidade: 'PEÇA', ativo: true },
  { produtoId: 1374, produtoGradeId: 162741, codigo: '001374', nome: 'TE SOLDAVEL 25MM', categoria: 'HIDRÁULICA E CONEXÕES', marca: 'TIGRE', unidade: 'PEÇA', ativo: true },
  { produtoId: 5059, produtoGradeId: 166426, codigo: '005059', nome: 'ADAPTADOR SOLDAVEL C/ ANEL 25MM', categoria: 'HIDRÁULICA E CONEXÕES', marca: 'KRONA', unidade: 'PEÇA', ativo: true },
  { produtoId: 9101, produtoGradeId: 170101, codigo: '009101', nome: 'ARGAMASSA COLANTE AC-III FLEXIVEL 20KG', categoria: 'ARGAMASSAS E QUÍMICOS', marca: 'QUARTZOLIT', unidade: 'SACO', ativo: true },
  { produtoId: 9102, produtoGradeId: 170102, codigo: '009102', nome: 'IMPERMEABILIZANTE ACRILICO PAREDE 18KG', categoria: 'IMPERMEABILIZANTES', marca: 'VEDACIT', unidade: 'BALDE', ativo: true },
  { produtoId: 9103, produtoGradeId: 170103, codigo: '009103', nome: 'CIMENTO PORTLAND CP-II-E 50KG', categoria: 'BÁSICOS E CIMENTOS', marca: 'VOTORAN', unidade: 'SACO', ativo: true },
  { produtoId: 9104, produtoGradeId: 170104, codigo: '009104', nome: 'SELADOR ACRILICO PREMIUM 18L', categoria: 'TINTAS E ACABAMENTOS', marca: 'SUVINIL', unidade: 'LATA', ativo: true },
  { produtoId: 9105, produtoGradeId: 170105, codigo: '009105', nome: 'SILICONE ACETICO TRANSPARENTE 280G', categoria: 'ADESIVOS E SELANTES', marca: 'TEK BOND', unidade: 'TUBO', ativo: true },
  { produtoId: 9106, produtoGradeId: 170106, codigo: '009106', nome: 'DISCO CORTE DIAMANTADO 110MM PORCELANATO', categoria: 'FERRAMENTAS E ABRASIVOS', marca: 'BOSCH', unidade: 'PEÇA', ativo: true },
  { produtoId: 9107, produtoGradeId: 170107, codigo: '009107', nome: 'ADESIVO PLASTICO PVC 850G C/ PINCEL', categoria: 'ADESIVOS E SELANTES', marca: 'TIGRE', unidade: 'FRASCO', ativo: true },
  { produtoId: 9108, produtoGradeId: 170108, codigo: '009108', nome: 'REJUNTE EPOXI BRANCO 1KG', categoria: 'ARGAMASSAS E QUÍMICOS', marca: 'PORTOKOLL', unidade: 'POTE', ativo: true },
  { produtoId: 9109, produtoGradeId: 170109, codigo: '009109', nome: 'ESMALTE SINTETICO BRANCO BRILHANTE 3,6L', categoria: 'TINTAS E ACABAMENTOS', marca: 'CORAL', unidade: 'GALÃO', ativo: true },
  { produtoId: 9110, produtoGradeId: 170110, codigo: '009110', nome: 'CHAVE DE FENDA ISOLADA 1/4 X 6', categoria: 'FERRAMENTAS E ABRASIVOS', marca: 'TRAMONTINA', unidade: 'PEÇA', ativo: true },
];

function getDemoPurchasesSeed(): DemoPurchaseSeed[] {
  return [
    { notaCompraId: 3011, notaCompraProdutoId: 40111, produtoId: 7565, data: isoDaysOffset(-4), fornecedorId: 101, fornecedorNome: 'TIGRE MATERIAIS E SOLUÇÕES S.A.', documento: '0048912/1', quantidade: 300, valorUnitario: 9.45, valorTotal: 2835.0, lojaId: 1 },
    { notaCompraId: 2980, notaCompraProdutoId: 39810, produtoId: 7565, data: isoDaysOffset(-38), fornecedorId: 101, fornecedorNome: 'TIGRE MATERIAIS E SOLUÇÕES S.A.', documento: '0047210/1', quantidade: 250, valorUnitario: 9.20, valorTotal: 2300.0, lojaId: 1 },
    { notaCompraId: 3012, notaCompraProdutoId: 40112, produtoId: 4849, data: isoDaysOffset(-6), fornecedorId: 101, fornecedorNome: 'TIGRE MATERIAIS E SOLUÇÕES S.A.', documento: '0048925/1', quantidade: 80, valorUnitario: 32.80, valorTotal: 2624.0, lojaId: 2 },
    { notaCompraId: 3015, notaCompraProdutoId: 40115, produtoId: 8122, data: isoDaysOffset(-2), fornecedorId: 102, fornecedorNome: 'WAVIN AMANCO BRASIL LTDA', documento: '0123341/1', quantidade: 400, valorUnitario: 14.10, valorTotal: 5640.0, lojaId: 1 },
    { notaCompraId: 2950, notaCompraProdutoId: 39510, produtoId: 8122, data: isoDaysOffset(-46), fornecedorId: 102, fornecedorNome: 'WAVIN AMANCO BRASIL LTDA', documento: '0119904/1', quantidade: 320, valorUnitario: 13.75, valorTotal: 4400.0, lojaId: 1 },
    { notaCompraId: 3018, notaCompraProdutoId: 40118, produtoId: 3742, data: isoDaysOffset(-9), fornecedorId: 101, fornecedorNome: 'TIGRE MATERIAIS E SOLUÇÕES S.A.', documento: '0049001/1', quantidade: 1000, valorUnitario: 1.42, valorTotal: 1420.0, lojaId: 1 },
    { notaCompraId: 3019, notaCompraProdutoId: 40119, produtoId: 1374, data: isoDaysOffset(-11), fornecedorId: 101, fornecedorNome: 'TIGRE MATERIAIS E SOLUÇÕES S.A.', documento: '0049014/1', quantidade: 200, valorUnitario: 9.85, valorTotal: 1970.0, lojaId: 2 },
    { notaCompraId: 3020, notaCompraProdutoId: 40120, produtoId: 5059, data: isoDaysOffset(-14), fornecedorId: 103, fornecedorNome: 'KRONA TUBOS E CONEXÕES S.A.', documento: '0089412/1', quantidade: 150, valorUnitario: 5.90, valorTotal: 885.0, lojaId: 1 },
    { notaCompraId: 3021, notaCompraProdutoId: 40121, produtoId: 9101, data: isoDaysOffset(-5), fornecedorId: 104, fornecedorNome: 'SAINT-GOBAIN QUARTZOLIT LTDA', documento: '0778231/1', quantidade: 180, valorUnitario: 28.50, valorTotal: 5130.0, lojaId: 1 },
    { notaCompraId: 3022, notaCompraProdutoId: 40122, produtoId: 9102, data: isoDaysOffset(-18), fornecedorId: 105, fornecedorNome: 'VEDACIT OTTO BAUMGART IND.', documento: '0334912/1', quantidade: 60, valorUnitario: 142.00, valorTotal: 8520.0, lojaId: 1 },
    { notaCompraId: 3023, notaCompraProdutoId: 40123, produtoId: 9103, data: isoDaysOffset(-3), fornecedorId: 106, fornecedorNome: 'VOTORANTIM CIMENTOS S.A.', documento: '0991244/1', quantidade: 500, valorUnitario: 27.90, valorTotal: 13950.0, lojaId: 2 },
    { notaCompraId: 3024, notaCompraProdutoId: 40124, produtoId: 9104, data: isoDaysOffset(-24), fornecedorId: 107, fornecedorNome: 'BASF S.A. (SUVINIL)', documento: '0552811/1', quantidade: 45, valorUnitario: 118.40, valorTotal: 5328.0, lojaId: 1 },
    { notaCompraId: 3025, notaCompraProdutoId: 40125, produtoId: 9105, data: isoDaysOffset(-12), fornecedorId: 108, fornecedorNome: 'TEKBOND SAINT-GOBAIN', documento: '0442100/1', quantidade: 144, valorUnitario: 14.20, valorTotal: 2044.8, lojaId: 1 },
    { notaCompraId: 3026, notaCompraProdutoId: 40126, produtoId: 9106, data: isoDaysOffset(-72), fornecedorId: 109, fornecedorNome: 'ROBERT BOSCH LTDA', documento: '0619921/1', quantidade: 50, valorUnitario: 31.00, valorTotal: 1550.0, lojaId: 1 },
    { notaCompraId: 3027, notaCompraProdutoId: 40127, produtoId: 9107, data: isoDaysOffset(-20), fornecedorId: 101, fornecedorNome: 'TIGRE MATERIAIS E SOLUÇÕES S.A.', documento: '0048102/1', quantidade: 96, valorUnitario: 34.50, valorTotal: 3312.0, lojaId: 1 },
    { notaCompraId: 3028, notaCompraProdutoId: 40128, produtoId: 9108, data: isoDaysOffset(-45), fornecedorId: 110, fornecedorNome: 'PORTOKOLL ARGAMASSAS LTDA', documento: '0221840/1', quantidade: 48, valorUnitario: 46.80, valorTotal: 2246.4, lojaId: 2 },
    { notaCompraId: 3029, notaCompraProdutoId: 40129, produtoId: 9109, data: isoDaysOffset(-98), fornecedorId: 111, fornecedorNome: 'AKZONOBEL TINTAS CORAL', documento: '0814420/1', quantidade: 30, valorUnitario: 94.00, valorTotal: 2820.0, lojaId: 1 },
    // produtoId 9110 propositalmente SEM compras registradas para validar cenário de teste
  ];
}

const DEMO_STOCK_ROWS: DemoStockSeed[] = [
  { produtoId: 7565, depositoId: 1, depositoNome: 'ALTERNATIVA', comercial: true, estoqueAtual: 420, estoqueMinimo: 100, estoqueMaximo: 800, reservas: 20, custoUnitario: 9.45, localizacao: 'A-04-02' },
  { produtoId: 7565, depositoId: 2, depositoNome: 'OPD', comercial: true, estoqueAtual: 185, estoqueMinimo: 60, estoqueMaximo: 400, reservas: 0, custoUnitario: 9.45, localizacao: 'B-01-03' },
  { produtoId: 4849, depositoId: 1, depositoNome: 'ALTERNATIVA', comercial: true, estoqueAtual: 24, estoqueMinimo: 30, estoqueMaximo: 120, reservas: 4, custoUnitario: 32.80, localizacao: 'A-04-08' },
  { produtoId: 4849, depositoId: 2, depositoNome: 'OPD', comercial: true, estoqueAtual: 18, estoqueMinimo: 20, estoqueMaximo: 80, reservas: 0, custoUnitario: 32.80, localizacao: 'B-02-01' },
  { produtoId: 8122, depositoId: 1, depositoNome: 'ALTERNATIVA', comercial: true, estoqueAtual: 510, estoqueMinimo: 150, estoqueMaximo: 900, reservas: 40, custoUnitario: 14.10, localizacao: 'PÁTIO-01' },
  { produtoId: 8122, depositoId: 2, depositoNome: 'OPD', comercial: true, estoqueAtual: 260, estoqueMinimo: 80, estoqueMaximo: 500, reservas: 0, custoUnitario: 14.10, localizacao: 'PÁTIO-02' },
  { produtoId: 3742, depositoId: 1, depositoNome: 'ALTERNATIVA', comercial: true, estoqueAtual: 1340, estoqueMinimo: 400, estoqueMaximo: 2500, reservas: 0, custoUnitario: 1.42, localizacao: 'A-01-01' },
  { produtoId: 1374, depositoId: 1, depositoNome: 'ALTERNATIVA', comercial: true, estoqueAtual: 38, estoqueMinimo: 50, estoqueMaximo: 250, reservas: 0, custoUnitario: 9.85, localizacao: 'A-01-04' },
  { produtoId: 5059, depositoId: 1, depositoNome: 'ALTERNATIVA', comercial: true, estoqueAtual: 92, estoqueMinimo: 40, estoqueMaximo: 200, reservas: 0, custoUnitario: 5.90, localizacao: 'A-02-05' },
  { produtoId: 9101, depositoId: 1, depositoNome: 'ALTERNATIVA', comercial: true, estoqueAtual: 145, estoqueMinimo: 80, estoqueMaximo: 300, reservas: 15, custoUnitario: 28.50, localizacao: 'C-01-01' },
  { produtoId: 9102, depositoId: 1, depositoNome: 'ALTERNATIVA', comercial: true, estoqueAtual: 19, estoqueMinimo: 25, estoqueMaximo: 80, reservas: 0, custoUnitario: 142.00, localizacao: 'C-03-02' },
  { produtoId: 9103, depositoId: 2, depositoNome: 'OPD', comercial: true, estoqueAtual: 680, estoqueMinimo: 200, estoqueMaximo: 1000, reservas: 50, custoUnitario: 27.90, localizacao: 'DOCA-01' },
  { produtoId: 9104, depositoId: 1, depositoNome: 'ALTERNATIVA', comercial: true, estoqueAtual: 34, estoqueMinimo: null, estoqueMaximo: null, reservas: 0, custoUnitario: 118.40, localizacao: 'D-02-03' },
  { produtoId: 9105, depositoId: 1, depositoNome: 'ALTERNATIVA', comercial: true, estoqueAtual: 86, estoqueMinimo: 48, estoqueMaximo: 240, reservas: 0, custoUnitario: 14.20, localizacao: 'D-05-01' },
  { produtoId: 9106, depositoId: 1, depositoNome: 'ALTERNATIVA', comercial: true, estoqueAtual: 0, estoqueMinimo: 15, estoqueMaximo: 60, reservas: 0, custoUnitario: 31.00, localizacao: 'E-01-02' },
  { produtoId: 9107, depositoId: 1, depositoNome: 'ALTERNATIVA', comercial: true, estoqueAtual: 62, estoqueMinimo: 24, estoqueMaximo: 120, reservas: 0, custoUnitario: 34.50, localizacao: 'D-04-01' },
  { produtoId: 9108, depositoId: 2, depositoNome: 'OPD', comercial: true, estoqueAtual: 28, estoqueMinimo: null, estoqueMaximo: null, reservas: 0, custoUnitario: 46.80, localizacao: 'C-02-04' },
  { produtoId: 9109, depositoId: 1, depositoNome: 'ALTERNATIVA', comercial: true, estoqueAtual: 0, estoqueMinimo: 10, estoqueMaximo: 40, reservas: 0, custoUnitario: 94.00, localizacao: 'D-01-06' },
  { produtoId: 9109, depositoId: 9, depositoNome: 'AVARIA', comercial: false, estoqueAtual: 2, estoqueMinimo: null, estoqueMaximo: null, reservas: 0, custoUnitario: 94.00, localizacao: 'SETOR-AVARIA' },
  // produtoId 9110 sem saldo em estoque (0)
];

function getDemoMovementsSeed(): DemoMovementSeed[] {
  return [
    { movimentoId: 88011, produtoId: 7565, data: isoDaysOffset(-1), tipo: 'saida', quantidade: -60, saldoAnterior: 245, saldoAtual: 185, documento: '020312260001', historico: 'Venda efetivada OPD', depositoNome: 'OPD', lote: null },
    { movimentoId: 88009, produtoId: 7565, data: isoDaysOffset(-4), tipo: 'entrada', quantidade: 300, saldoAnterior: 120, saldoAtual: 420, documento: '0048912/1', historico: 'Entrada nota de compra', depositoNome: 'ALTERNATIVA', lote: null },
    { movimentoId: 88005, produtoId: 9101, data: isoDaysOffset(-5), tipo: 'entrada', quantidade: 180, saldoAnterior: 15, saldoAtual: 195, documento: '00778231/1', historico: 'Entrada nota de compra', depositoNome: 'ALTERNATIVA', lote: 'QZ-2026-01' },
    { movimentoId: 88006, produtoId: 9101, data: isoDaysOffset(-2), tipo: 'saida', quantidade: -45, saldoAnterior: 195, saldoAtual: 150, documento: '009412', historico: 'Saída por venda', depositoNome: 'ALTERNATIVA', lote: 'QZ-2026-01' },
    { movimentoId: 88007, produtoId: 9101, data: isoDaysOffset(-1), tipo: 'ajuste', quantidade: -5, saldoAnterior: 150, saldoAtual: 145, documento: 'INV-2026-12', historico: 'Ajuste de inventário físico', depositoNome: 'ALTERNATIVA', lote: 'QZ-2026-01' },
    { movimentoId: 88008, produtoId: 9105, data: isoDaysOffset(-12), tipo: 'entrada', quantidade: 144, saldoAnterior: 12, saldoAtual: 156, documento: '0442100/1', historico: 'Entrada nota de compra', depositoNome: 'ALTERNATIVA', lote: 'TB-2510' },
  ];
}

function getDemoLotsSeed(): DemoLotSeed[] {
  return [
    { loteId: 501, produtoId: 9101, lote: 'QZ-2025-11', dataFabricacao: isoDaysOffset(-390), daysOffsetFromToday: -12, quantidadeDisponivel: 22, custoUnitario: 28.50, fornecedorId: 104, fornecedorNome: 'SAINT-GOBAIN QUARTZOLIT LTDA', depositoId: 1, depositoNome: 'ALTERNATIVA' },
    { loteId: 502, produtoId: 9101, lote: 'QZ-2026-01', dataFabricacao: isoDaysOffset(-210), daysOffsetFromToday: 42, quantidadeDisponivel: 123, custoUnitario: 28.50, fornecedorId: 104, fornecedorNome: 'SAINT-GOBAIN QUARTZOLIT LTDA', depositoId: 1, depositoNome: 'ALTERNATIVA' },
    { loteId: 503, produtoId: 9102, lote: 'VD-2026-04', dataFabricacao: isoDaysOffset(-320), daysOffsetFromToday: 5, quantidadeDisponivel: 19, custoUnitario: 142.00, fornecedorId: 105, fornecedorNome: 'VEDACIT OTTO BAUMGART IND.', depositoId: 1, depositoNome: 'ALTERNATIVA' },
    { loteId: 504, produtoId: 9103, lote: 'VT-2026-88', dataFabricacao: isoDaysOffset(-75), daysOffsetFromToday: 12, quantidadeDisponivel: 680, custoUnitario: 27.90, fornecedorId: 106, fornecedorNome: 'VOTORANTIM CIMENTOS S.A.', depositoId: 2, depositoNome: 'OPD' },
    { loteId: 505, produtoId: 9105, lote: 'TB-2510', dataFabricacao: isoDaysOffset(-340), daysOffsetFromToday: 24, quantidadeDisponivel: 86, custoUnitario: 14.20, fornecedorId: 108, fornecedorNome: 'TEKBOND SAINT-GOBAIN', depositoId: 1, depositoNome: 'ALTERNATIVA' },
    { loteId: 506, produtoId: 9107, lote: 'TG-2603', dataFabricacao: isoDaysOffset(-180), daysOffsetFromToday: 55, quantidadeDisponivel: 62, custoUnitario: 34.50, fornecedorId: 101, fornecedorNome: 'TIGRE MATERIAIS E SOLUÇÕES S.A.', depositoId: 1, depositoNome: 'ALTERNATIVA' },
    { loteId: 507, produtoId: 9108, lote: 'PK-2609', dataFabricacao: isoDaysOffset(-90), daysOffsetFromToday: 140, quantidadeDisponivel: 28, custoUnitario: 46.80, fornecedorId: 110, fornecedorNome: 'PORTOKOLL ARGAMASSAS LTDA', depositoId: 2, depositoNome: 'OPD' },
    { loteId: 508, produtoId: 9104, lote: 'SV-2601', dataFabricacao: isoDaysOffset(-120), daysOffsetFromToday: 210, quantidadeDisponivel: 34, custoUnitario: 118.40, fornecedorId: 107, fornecedorNome: 'BASF S.A. (SUVINIL)', depositoId: 1, depositoNome: 'ALTERNATIVA' },
  ];
}

// ============================================================================
// ÁREA 1 DEMO — ÚLTIMAS COMPRAS
// ============================================================================
export function queryDemoProductPurchases(
  query: ProductPurchaseListQuery,
  period: PeriodRangeInfo,
  settings: AppSettings,
): ProductPurchasesResponse {
  const purchases = getDemoPurchasesSeed();

  const kpiRows = purchases.filter((p) => {
    if (query.dataInicio && p.data < `${query.dataInicio}T00:00:00`) return false;
    if (query.dataFim && p.data > `${query.dataFim}T23:59:59.999Z`) return false;
    if (query.fornecedorId && query.fornecedorId !== 'todos' && p.fornecedorId !== query.fornecedorId) return false;
    if (query.search?.trim()) {
      const q = query.search.trim().toLowerCase();
      const prod = DEMO_PRODUCTS.find((pr) => pr.produtoId === p.produtoId);
      if (!prod || (!prod.nome.toLowerCase().includes(q) && !prod.codigo.toLowerCase().includes(q))) {
        return false;
      }
    }
    return true;
  });

  const valorTotalComprasPeriodo = Number(
    kpiRows.reduce((acc, r) => acc + r.valorTotal, 0).toFixed(2),
  );
  const produtosCompradosQtd = new Set(kpiRows.map((r) => r.produtoId)).size;
  const numeroFornecedores = new Set(kpiRows.map((r) => r.fornecedorId)).size;
  const quantidadeComprasRealizadas = new Set(kpiRows.map((r) => r.notaCompraId)).size;
  const valorMedioCompras =
    quantidadeComprasRealizadas > 0
      ? Number((valorTotalComprasPeriodo / quantidadeComprasRealizadas).toFixed(2))
      : 0;

  const supAgg = new Map<number, { fornecedorId: number; fornecedorNome: string; valorTotal: number; notas: Set<number> }>();
  for (const r of kpiRows) {
    const cur = supAgg.get(r.fornecedorId) || {
      fornecedorId: r.fornecedorId,
      fornecedorNome: r.fornecedorNome,
      valorTotal: 0,
      notas: new Set<number>(),
    };
    cur.valorTotal += r.valorTotal;
    cur.notas.add(r.notaCompraId);
    supAgg.set(r.fornecedorId, cur);
  }
  const topFornecedoresPeriodo = Array.from(supAgg.values())
    .map((s) => ({
      fornecedorId: s.fornecedorId,
      fornecedorNome: s.fornecedorNome,
      valorTotal: Number(s.valorTotal.toFixed(2)),
      comprasQtd: s.notas.size,
    }))
    .sort((a, b) => b.valorTotal - a.valorTotal)
    .slice(0, 6);

  const fornecedoresMap = new Map<number, ProductSupplierOption>();
  for (const p of purchases) {
    fornecedoresMap.set(p.fornecedorId, { fornecedorId: p.fornecedorId, nome: p.fornecedorNome });
  }
  const fornecedores = Array.from(fornecedoresMap.values()).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));

  const scopedLines = purchases.filter((p) => {
    if (query.scope === 'periodo') {
      if (query.dataInicio && p.data < `${query.dataInicio}T00:00:00`) return false;
      if (query.dataFim && p.data > `${query.dataFim}T23:59:59.999Z`) return false;
    }
    if (query.fornecedorId && query.fornecedorId !== 'todos' && p.fornecedorId !== query.fornecedorId) {
      return false;
    }
    return true;
  });

  const rows: ProductLastPurchaseItem[] = [];
  for (const prod of DEMO_PRODUCTS) {
    const prodLines = scopedLines
      .filter((l) => l.produtoId === prod.produtoId)
      .sort((a, b) => b.data.localeCompare(a.data));
    const latest = prodLines[0] || null;
    if (!query.includeWithoutPurchase && !latest) continue;
    if (query.search?.trim()) {
      const q = query.search.trim().toLowerCase();
      if (!prod.nome.toLowerCase().includes(q) && !prod.codigo.toLowerCase().includes(q)) continue;
    }
    const store = latest ? settings.stores.find((s) => s.lojaId === latest.lojaId) : null;
    rows.push({
      produtoId: prod.produtoId,
      produtoGradeId: prod.produtoGradeId,
      codigo: prod.codigo,
      nome: prod.nome,
      categoria: prod.categoria,
      unidade: prod.unidade,
      dataUltimaCompra: latest ? latest.data : null,
      fornecedorId: latest ? latest.fornecedorId : null,
      fornecedorNome: latest ? latest.fornecedorNome : null,
      quantidadeComprada: latest ? latest.quantidade : null,
      valorUnitario: latest ? latest.valorUnitario : null,
      valorTotalCompra: latest ? latest.valorTotal : null,
      numeroDocumento: latest ? latest.documento : null,
      lojaNome: latest ? store?.nomeExibicao || (latest.lojaId === 1 ? 'ALTERNATIVA' : 'OPD') : null,
      totalComprasHistorico: prodLines.length,
    });
  }

  const dir = query.sortDir === 'asc' ? 1 : -1;
  rows.sort((a, b) => {
    switch (query.sortBy) {
      case 'valor':
        return ((a.valorTotalCompra ?? -1) - (b.valorTotalCompra ?? -1)) * dir;
      case 'quantidade':
        return ((a.quantidadeComprada ?? -1) - (b.quantidadeComprada ?? -1)) * dir;
      case 'nome':
        return a.nome.localeCompare(b.nome, 'pt-BR') * dir;
      case 'data':
      default: {
        if (!a.dataUltimaCompra && !b.dataUltimaCompra) return a.nome.localeCompare(b.nome, 'pt-BR');
        if (!a.dataUltimaCompra) return 1;
        if (!b.dataUltimaCompra) return -1;
        return a.dataUltimaCompra.localeCompare(b.dataUltimaCompra) * dir;
      }
    }
  });

  const pageSize = Math.min(100, Math.max(5, query.pageSize || 20));
  const page = Math.max(1, query.page || 1);
  const total = rows.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const paged = rows.slice((page - 1) * pageSize, page * pageSize);

  return {
    dataSourceMode: 'demo',
    period,
    kpis: {
      valorTotalComprasPeriodo,
      produtosCompradosQtd,
      numeroFornecedores,
      quantidadeComprasRealizadas,
      valorMedioCompras,
    },
    topFornecedoresPeriodo,
    fornecedores,
    items: paged,
    total,
    page,
    pageSize,
    totalPages,
    definicoes: [
      'Considera exclusivamente notas fiscais de entrada de compra efetivas, desconsiderando notas canceladas e transferências internas entre lojas.',
      'Os indicadores superiores refletem o período selecionado; a tabela exibe por padrão a última compra do histórico completo de cada produto.',
      'O valor médio das compras divide o total comprado no período pela quantidade de documentos de compra registrados.',
    ],
  };
}

export function queryDemoProductPurchaseHistory(
  produtoId: number,
  settings: AppSettings,
): ProductPurchaseHistoryResponse | null {
  const prod = DEMO_PRODUCTS.find((p) => p.produtoId === produtoId);
  if (!prod) return null;

  const historico: ProductPurchaseHistoryEntry[] = getDemoPurchasesSeed()
    .filter((p) => p.produtoId === produtoId)
    .sort((a, b) => b.data.localeCompare(a.data))
    .map((p) => {
      const store = settings.stores.find((s) => s.lojaId === p.lojaId);
      return {
        notaCompraId: p.notaCompraId,
        notaCompraProdutoId: p.notaCompraProdutoId,
        data: p.data,
        fornecedorId: p.fornecedorId,
        fornecedorNome: p.fornecedorNome,
        documento: p.documento,
        quantidade: p.quantidade,
        valorUnitario: p.valorUnitario,
        valorTotal: p.valorTotal,
        unidade: prod.unidade,
        lojaNome: store?.nomeExibicao || (p.lojaId === 1 ? 'ALTERNATIVA' : 'OPD'),
      };
    });

  const quantidadeTotalComprada = Number(historico.reduce((acc, h) => acc + h.quantidade, 0).toFixed(4));
  const valorTotalComprado = Number(historico.reduce((acc, h) => acc + h.valorTotal, 0).toFixed(2));
  const latest = historico[0] || null;

  return {
    dataSourceMode: 'demo',
    produto: {
      produtoId: prod.produtoId,
      codigo: prod.codigo,
      nome: prod.nome,
      categoria: prod.categoria,
      marca: prod.marca,
      unidade: prod.unidade,
    },
    resumo: {
      totalCompras: historico.length,
      quantidadeTotalComprada,
      valorTotalComprado,
      dataUltimaCompra: latest ? latest.data : null,
      valorUnitarioUltimaCompra: latest ? latest.valorUnitario : null,
      ultimoFornecedor: latest ? latest.fornecedorNome : null,
    },
    historico,
  };
}

// ============================================================================
// ÁREA 2 DEMO — ÚLTIMAS VENDAS DOS PRODUTOS
// ============================================================================
interface DemoSaleFlatLine {
  produtoId: number;
  produtoGradeId: number | null;
  codigo: string;
  nome: string;
  origem: 'PRE_VENDA' | 'NOTA_VENDA';
  pedidoOrigemId: number;
  data: string;
  clienteId: number | null;
  clienteCodigo: string | null;
  clienteNome: string;
  clienteCpfCnpj: string | null;
  pedidoNumero: string;
  quantidade: number;
  valorUnitario: number;
  valorTotal: number;
  unidade: string;
  lojaId: number;
  origemVendaNome: string;
}

function buildEffectiveDemoProductSales(
  settings: AppSettings,
  billingCodes: string[],
  lojaIdFilter?: number | 'todas',
): DemoSaleFlatLine[] {
  const billingSet = new Set(billingCodes.map((c) => c.toUpperCase()));
  const seeds = getDemoOrderSeeds();
  const lines: DemoSaleFlatLine[] = [];

  for (const s of seeds) {
    if (lojaIdFilter && lojaIdFilter !== 'todas' && s.lojaId !== lojaIdFilter) continue;
    const code = s.statusCodigo.trim().toUpperCase();
    const isCancelado = Boolean(s.dtCancelamento) || code === 'CN' || code === 'CE';
    const isDevolvido = s.devolucaoFlag || s.statusId === 6 || code === 'DV' || code === 'AD';
    if (isCancelado || isDevolvido) continue;
    if (s.lojaId === 1 && !billingSet.has(code)) continue;

    const store = settings.stores.find((st) => st.lojaId === s.lojaId);
    const lojaNome = store?.nomeExibicao || (s.lojaId === 1 ? 'ALTERNATIVA' : 'OPD');

    for (const it of s.itens) {
      const prodMeta = DEMO_PRODUCTS.find((p) => p.produtoId === it.produtoId || p.codigo === it.codigoInterno);
      const pid = prodMeta?.produtoId || it.produtoId || 0;
      if (!pid) continue;
      lines.push({
        produtoId: pid,
        produtoGradeId: it.produtoGradeId,
        codigo: prodMeta?.codigo || it.codigoInterno,
        nome: prodMeta?.nome || it.descricao,
        origem: s.origem,
        pedidoOrigemId: s.pedidoOrigemId,
        data: s.data,
        clienteId: s.clienteId,
        clienteCodigo: s.clienteCodigo,
        clienteNome: s.clienteNome,
        clienteCpfCnpj: s.clienteCpfCnpj,
        pedidoNumero: s.numeroPedido,
        quantidade: it.quantidade,
        valorUnitario: it.valorUnitario,
        valorTotal: it.valorTotal,
        unidade: prodMeta?.unidade || it.unidade,
        lojaId: s.lojaId,
        origemVendaNome: lojaNome,
      });
    }
  }

  // Vendas históricas adicionais para produtos com baixa rotatividade (inatividade 15d..180d)
  const extraHistorical: DemoSaleFlatLine[] = [
    { produtoId: 9101, produtoGradeId: 170101, codigo: '009101', nome: 'ARGAMASSA COLANTE AC-III FLEXIVEL 20KG', origem: 'PRE_VENDA', pedidoOrigemId: 9391, data: isoDaysOffset(-2), clienteId: 58340, clienteCodigo: '058340', clienteNome: 'ENGENHARIA VALE VERDE S/A', clienteCpfCnpj: '33445566000110', pedidoNumero: '010312260008', quantidade: 45, valorUnitario: 42.90, valorTotal: 1930.50, unidade: 'SACO', lojaId: 1, origemVendaNome: settings.stores.find((st) => st.lojaId === 1)?.nomeExibicao || 'ALTERNATIVA' },
    { produtoId: 9102, produtoGradeId: 170102, codigo: '009102', nome: 'IMPERMEABILIZANTE ACRILICO PAREDE 18KG', origem: 'PRE_VENDA', pedidoOrigemId: 9388, data: isoDaysOffset(-22), clienteId: 54905, clienteCodigo: '054905', clienteNome: 'CONSTRUTORA HORIZONTE LTDA', clienteCpfCnpj: '12345678000195', pedidoNumero: '010312260005', quantidade: 8, valorUnitario: 215.00, valorTotal: 1720.00, unidade: 'BALDE', lojaId: 1, origemVendaNome: settings.stores.find((st) => st.lojaId === 1)?.nomeExibicao || 'ALTERNATIVA' },
    { produtoId: 9103, produtoGradeId: 170103, codigo: '009103', nome: 'CIMENTO PORTLAND CP-II-E 50KG', origem: 'NOTA_VENDA', pedidoOrigemId: 10057, data: isoDaysOffset(-3), clienteId: 54905, clienteCodigo: '054905', clienteNome: 'CONSTRUTORA HORIZONTE LTDA', clienteCpfCnpj: '12345678000195', pedidoNumero: '020312260001', quantidade: 120, valorUnitario: 38.90, valorTotal: 4668.00, unidade: 'SACO', lojaId: 2, origemVendaNome: settings.stores.find((st) => st.lojaId === 2)?.nomeExibicao || 'OPD' },
    { produtoId: 9104, produtoGradeId: 170104, codigo: '009104', nome: 'SELADOR ACRILICO PREMIUM 18L', origem: 'PRE_VENDA', pedidoOrigemId: 9382, data: isoDaysOffset(-42), clienteId: 58340, clienteCodigo: '058340', clienteNome: 'ENGENHARIA VALE VERDE S/A', clienteCpfCnpj: '33445566000110', pedidoNumero: '010111260012', quantidade: 6, valorUnitario: 184.00, valorTotal: 1104.00, unidade: 'LATA', lojaId: 1, origemVendaNome: settings.stores.find((st) => st.lojaId === 1)?.nomeExibicao || 'ALTERNATIVA' },
    { produtoId: 9105, produtoGradeId: 170105, codigo: '009105', nome: 'SILICONE ACETICO TRANSPARENTE 280G', origem: 'NOTA_VENDA', pedidoOrigemId: 10051, data: isoDaysOffset(-68), clienteId: 58340, clienteCodigo: '058340', clienteNome: 'ENGENHARIA VALE VERDE S/A', clienteCpfCnpj: '33445566000110', pedidoNumero: '020110260004', quantidade: 24, valorUnitario: 22.50, valorTotal: 540.00, unidade: 'TUBO', lojaId: 2, origemVendaNome: settings.stores.find((st) => st.lojaId === 2)?.nomeExibicao || 'OPD' },
    { produtoId: 9106, produtoGradeId: 170106, codigo: '009106', nome: 'DISCO CORTE DIAMANTADO 110MM PORCELANATO', origem: 'PRE_VENDA', pedidoOrigemId: 9301, data: isoDaysOffset(-105), clienteId: 60112, clienteCodigo: '060112', clienteNome: 'ATELIER ACABAMENTOS EIRELI', clienteCpfCnpj: '44556677000188', pedidoNumero: '010808260019', quantidade: 10, valorUnitario: 49.90, valorTotal: 499.00, unidade: 'PEÇA', lojaId: 1, origemVendaNome: settings.stores.find((st) => st.lojaId === 1)?.nomeExibicao || 'ALTERNATIVA' },
    { produtoId: 9109, produtoGradeId: 170109, codigo: '009109', nome: 'ESMALTE SINTETICO BRANCO BRILHANTE 3,6L', origem: 'PRE_VENDA', pedidoOrigemId: 9150, data: isoDaysOffset(-204), clienteId: 54905, clienteCodigo: '054905', clienteNome: 'CONSTRUTORA HORIZONTE LTDA', clienteCpfCnpj: '12345678000195', pedidoNumero: '010505260003', quantidade: 4, valorUnitario: 148.00, valorTotal: 592.00, unidade: 'GALÃO', lojaId: 1, origemVendaNome: settings.stores.find((st) => st.lojaId === 1)?.nomeExibicao || 'ALTERNATIVA' },
    // produtoId 9107, 9108 e 9110 sem vendas registradas (testa produtos sem venda)
  ];

  for (const ex of extraHistorical) {
    if (lojaIdFilter && lojaIdFilter !== 'todas' && ex.lojaId !== lojaIdFilter) continue;
    if (ex.lojaId === 1 && !billingSet.has('CF') && !billingSet.has('EN')) continue;
    lines.push(ex);
  }

  return lines;
}

export function queryDemoProductSales(
  query: ProductSalesListQuery,
  period: PeriodRangeInfo,
  settings: AppSettings,
  billingCodes: string[],
): ProductSalesResponse {
  const allLines = buildEffectiveDemoProductSales(settings, billingCodes, query.lojaId).filter((l) => {
    if (query.clienteBusca?.trim()) {
      const q = query.clienteBusca.trim().toLowerCase();
      const digits = q.replace(/\D/g, '');
      const matchName = l.clienteNome.toLowerCase().includes(q);
      const matchCode = (l.clienteCodigo || '').toLowerCase().includes(q);
      const matchDoc = digits.length >= 3 && (l.clienteCpfCnpj || '').replace(/\D/g, '').includes(digits);
      if (!matchName && !matchCode && !matchDoc) return false;
    }
    return true;
  });

  const periodLines = allLines.filter((l) => {
    if (query.dataInicio && l.data < `${query.dataInicio}T00:00:00`) return false;
    if (query.dataFim && l.data > `${query.dataFim}T23:59:59.999Z`) return false;
    if (query.search?.trim()) {
      const q = query.search.trim().toLowerCase();
      if (!l.nome.toLowerCase().includes(q) && !l.codigo.toLowerCase().includes(q)) return false;
    }
    return true;
  });

  const faturamentoTotalPeriodo = Number(periodLines.reduce((acc, l) => acc + l.valorTotal, 0).toFixed(2));
  const quantidadeTotalVendida = Number(periodLines.reduce((acc, l) => acc + l.quantidade, 0).toFixed(4));
  const numeroProdutosVendidos = new Set(periodLines.map((l) => l.produtoId)).size;
  const quantidadeClientesCompradores = new Set(
    periodLines.map((l) => (l.clienteId ? `id:${l.clienteId}` : `nm:${l.clienteNome}`)),
  ).size;
  const ticketMedioPorProduto =
    numeroProdutosVendidos > 0
      ? Number((faturamentoTotalPeriodo / numeroProdutosVendidos).toFixed(2))
      : 0;

  const prodPeriodMap = new Map<number, { produtoId: number; codigo: string; nome: string; quantidadeVendida: number; faturamento: number }>();
  for (const l of periodLines) {
    const cur = prodPeriodMap.get(l.produtoId) || {
      produtoId: l.produtoId,
      codigo: l.codigo,
      nome: l.nome,
      quantidadeVendida: 0,
      faturamento: 0,
    };
    cur.quantidadeVendida += l.quantidade;
    cur.faturamento += l.valorTotal;
    prodPeriodMap.set(l.produtoId, cur);
  }
  const topProdutosPeriodo = Array.from(prodPeriodMap.values())
    .map((p) => ({
      ...p,
      quantidadeVendida: Number(p.quantidadeVendida.toFixed(4)),
      faturamento: Number(p.faturamento.toFixed(2)),
    }))
    .sort((a, b) => b.faturamento - a.faturamento)
    .slice(0, 6);

  const catalogById = new Map<number, DemoProductCatalogEntry>();
  for (const p of DEMO_PRODUCTS) catalogById.set(p.produtoId, p);
  for (const l of allLines) {
    if (!catalogById.has(l.produtoId)) {
      catalogById.set(l.produtoId, {
        produtoId: l.produtoId,
        produtoGradeId: l.produtoGradeId || l.produtoId,
        codigo: l.codigo,
        nome: l.nome,
        categoria: 'MATERIAIS DE CONSTRUÇÃO',
        marca: 'DIVERSOS',
        unidade: l.unidade,
        ativo: true,
      });
    }
  }

  const rows: ProductLastSaleItem[] = [];
  for (const prod of catalogById.values()) {
    const prodLines = allLines
      .filter((l) => l.produtoId === prod.produtoId)
      .sort((a, b) => b.data.localeCompare(a.data));
    const latest = prodLines[0] || null;

    if (!query.includeWithoutSales && !latest) continue;
    if (query.search?.trim()) {
      const q = query.search.trim().toLowerCase();
      if (!prod.nome.toLowerCase().includes(q) && !prod.codigo.toLowerCase().includes(q)) continue;
    }
    const diasSemVender = latest ? Math.max(0, diffDaysFromToday(latest.data)) : null;
    if (query.minInactiveDays && query.minInactiveDays > 0) {
      if (diasSemVender === null || diasSemVender <= query.minInactiveDays) continue;
    }
    const pAgg = prodPeriodMap.get(prod.produtoId);
    rows.push({
      produtoId: prod.produtoId,
      produtoGradeId: prod.produtoGradeId,
      codigo: prod.codigo,
      nome: prod.nome,
      categoria: prod.categoria,
      unidade: prod.unidade,
      dataUltimaVenda: latest ? latest.data : null,
      diasSemVender,
      clienteId: latest ? latest.clienteId : null,
      clienteNome: latest ? latest.clienteNome : null,
      quantidadeVendida: latest ? latest.quantidade : null,
      valorUnitario: latest ? latest.valorUnitario : null,
      valorTotalVenda: latest ? latest.valorTotal : null,
      numeroPedido: latest ? latest.pedidoNumero : null,
      origemRegistro: latest ? latest.origem : null,
      pedidoOrigemId: latest ? latest.pedidoOrigemId : null,
      lojaId: latest ? latest.lojaId : null,
      origemVendaNome: latest ? latest.origemVendaNome : null,
      quantidadeNoPeriodo: pAgg ? Number(pAgg.quantidadeVendida.toFixed(4)) : 0,
      faturamentoNoPeriodo: pAgg ? Number(pAgg.faturamento.toFixed(2)) : 0,
    });
  }

  const dir = query.sortDir === 'asc' ? 1 : -1;
  rows.sort((a, b) => {
    switch (query.sortBy) {
      case 'diasSemVender':
        return ((a.diasSemVender ?? -1) - (b.diasSemVender ?? -1)) * dir;
      case 'quantidade':
        return (a.quantidadeNoPeriodo - b.quantidadeNoPeriodo || (a.quantidadeVendida ?? -1) - (b.quantidadeVendida ?? -1)) * dir;
      case 'faturamento':
        return (a.faturamentoNoPeriodo - b.faturamentoNoPeriodo || (a.valorTotalVenda ?? -1) - (b.valorTotalVenda ?? -1)) * dir;
      case 'nome':
        return a.nome.localeCompare(b.nome, 'pt-BR') * dir;
      case 'ultimaVenda':
      default: {
        if (!a.dataUltimaVenda && !b.dataUltimaVenda) return a.nome.localeCompare(b.nome, 'pt-BR');
        if (!a.dataUltimaVenda) return 1;
        if (!b.dataUltimaVenda) return -1;
        return a.dataUltimaVenda.localeCompare(b.dataUltimaVenda) * dir;
      }
    }
  });

  const pageSize = Math.min(100, Math.max(5, query.pageSize || 20));
  const page = Math.max(1, query.page || 1);
  const total = rows.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return {
    dataSourceMode: 'demo',
    period,
    activeBillingStatusesLoja1: billingCodes,
    kpis: {
      faturamentoTotalPeriodo,
      quantidadeTotalVendida,
      numeroProdutosVendidos,
      quantidadeClientesCompradores,
      ticketMedioPorProduto,
    },
    topProdutosPeriodo,
    items: rows.slice((page - 1) * pageSize, page * pageSize),
    total,
    page,
    pageSize,
    totalPages,
    definicoes: [
      'Consolida vendas efetivas da Loja ALTERNATIVA (situações configuradas, sem cancelamentos ou devoluções) e da Loja OPD sem duplicação de pedidos.',
      'Os indicadores e o ranking superior refletem o período selecionado; a última venda e os dias sem vender avaliam todo o histórico comercial.',
      'Ticket médio por produto vendido corresponde ao faturamento total do período dividido pela quantidade de produtos distintos vendidos.',
    ],
  };
}

export function queryDemoProductSaleHistory(
  produtoId: number,
  settings: AppSettings,
  billingCodes: string[],
): ProductSaleHistoryResponse | null {
  const allLines = buildEffectiveDemoProductSales(settings, billingCodes, 'todas');
  const prod = DEMO_PRODUCTS.find((p) => p.produtoId === produtoId) ||
    (() => {
      const hit = allLines.find((l) => l.produtoId === produtoId);
      return hit
        ? {
            produtoId: hit.produtoId,
            produtoGradeId: hit.produtoGradeId || hit.produtoId,
            codigo: hit.codigo,
            nome: hit.nome,
            categoria: 'MATERIAIS DE CONSTRUÇÃO',
            marca: 'DIVERSOS',
            unidade: hit.unidade,
            ativo: true,
          }
        : null;
    })();
  if (!prod) return null;

  const historico: ProductSaleHistoryEntry[] = allLines
    .filter((l) => l.produtoId === produtoId)
    .sort((a, b) => b.data.localeCompare(a.data))
    .map((l) => ({
      origem: l.origem,
      pedidoOrigemId: l.pedidoOrigemId,
      data: l.data,
      clienteId: l.clienteId,
      clienteNome: l.clienteNome,
      pedidoNumero: l.pedidoNumero,
      quantidade: l.quantidade,
      valorUnitario: l.valorUnitario,
      valorTotal: l.valorTotal,
      unidade: l.unidade,
      lojaId: l.lojaId,
      origemVendaNome: l.origemVendaNome,
    }));

  const quantidadeTotalVendida = Number(historico.reduce((acc, h) => acc + h.quantidade, 0).toFixed(4));
  const faturamentoTotal = Number(historico.reduce((acc, h) => acc + h.valorTotal, 0).toFixed(2));
  const latest = historico[0] || null;

  return {
    dataSourceMode: 'demo',
    activeBillingStatusesLoja1: billingCodes,
    produto: {
      produtoId: prod.produtoId,
      codigo: prod.codigo,
      nome: prod.nome,
      categoria: prod.categoria,
      marca: prod.marca,
      unidade: prod.unidade,
    },
    resumo: {
      totalVendas: historico.length,
      quantidadeTotalVendida,
      faturamentoTotal,
      dataUltimaVenda: latest ? latest.data : null,
      diasSemVender: latest ? Math.max(0, diffDaysFromToday(latest.data)) : null,
      ultimoCliente: latest ? latest.clienteNome : null,
    },
    historico,
  };
}

// ============================================================================
// ÁREA 3 DEMO — CONTROLE DE ESTOQUE
// ============================================================================
export function queryDemoProductStock(
  query: ProductStockListQuery,
  _settings: AppSettings,
): ProductStockResponse {
  const depositosMap = new Map<number, ProductStockDepositOption>();
  for (const s of DEMO_STOCK_ROWS) {
    depositosMap.set(s.depositoId, {
      depositoId: s.depositoId,
      nome: s.depositoNome,
      comercial: s.comercial,
    });
  }
  const depositos = Array.from(depositosMap.values()).sort((a, b) => a.depositoId - b.depositoId);
  const categorias = Array.from(new Set(DEMO_PRODUCTS.map((p) => p.categoria))).sort((a, b) =>
    a.localeCompare(b, 'pt-BR'),
  );

  let depositoLabel = 'ALTERNATIVA + OPD';
  if (query.depositoId === 'todos') depositoLabel = 'Todos os depósitos';
  else if (typeof query.depositoId === 'number') {
    depositoLabel = depositosMap.get(query.depositoId)?.nome || `Depósito ${query.depositoId}`;
  }

  const allItems: ProductStockItem[] = [];
  for (const prod of DEMO_PRODUCTS) {
    if (query.onlyActive !== false && !prod.ativo) continue;
    const stockLines = DEMO_STOCK_ROWS.filter((r) => {
      if (r.produtoId !== prod.produtoId) return false;
      if (query.depositoId === 'comerciais' || !query.depositoId) return r.comercial;
      if (query.depositoId === 'todos') return true;
      return r.depositoId === query.depositoId;
    });

    const estoqueAtual = Number(stockLines.reduce((acc, s) => acc + s.estoqueAtual, 0).toFixed(4));
    const hasMin = stockLines.some((s) => s.estoqueMinimo !== null && s.estoqueMinimo > 0);
    const estoqueMinimo = hasMin
      ? Number(stockLines.reduce((acc, s) => acc + (s.estoqueMinimo || 0), 0).toFixed(4))
      : null;
    const hasMax = stockLines.some((s) => s.estoqueMaximo !== null && s.estoqueMaximo > 0);
    const estoqueMaximo = hasMax
      ? Number(stockLines.reduce((acc, s) => acc + (s.estoqueMaximo || 0), 0).toFixed(4))
      : null;
    const reservas = Number(stockLines.reduce((acc, s) => acc + s.reservas, 0).toFixed(4));
    const valorTotalEstoque = Number(
      stockLines
        .reduce((acc, s) => acc + (s.estoqueAtual > 0 ? s.estoqueAtual * s.custoUnitario : 0), 0)
        .toFixed(2),
    );
    const custoUnitario =
      estoqueAtual > 0 && valorTotalEstoque > 0
        ? Number((valorTotalEstoque / estoqueAtual).toFixed(4))
        : stockLines[0]?.custoUnitario ?? null;
    const localizacao = stockLines.find((s) => s.localizacao)?.localizacao || null;
    const sit = classifyStock(estoqueAtual, estoqueMinimo);

    allItems.push({
      produtoId: prod.produtoId,
      produtoGradeId: prod.produtoGradeId,
      codigo: prod.codigo,
      nome: prod.nome,
      categoria: prod.categoria,
      unidade: prod.unidade,
      ativo: prod.ativo,
      estoqueAtual,
      estoqueMinimo,
      estoqueMaximo,
      custoUnitario,
      valorTotalEstoque,
      depositoNome: depositoLabel,
      localizacao,
      reservas,
      situacaoEstoque: sit,
      situacaoLabel: STOCK_STATUS_LABELS[sit],
    });
  }

  const filtered = allItems.filter((it) => {
    if (query.search?.trim()) {
      const q = query.search.trim().toLowerCase();
      if (!it.nome.toLowerCase().includes(q) && !it.codigo.toLowerCase().includes(q)) return false;
    }
    if (query.categoria && query.categoria !== 'todas' && it.categoria !== query.categoria) {
      return false;
    }
    if (query.situacao && query.situacao !== 'todas' && it.situacaoEstoque !== query.situacao) {
      return false;
    }
    return true;
  });

  const dir = query.sortDir === 'asc' ? 1 : -1;
  filtered.sort((a, b) => {
    switch (query.sortBy) {
      case 'valorTotal':
        return (a.valorTotalEstoque - b.valorTotalEstoque) * dir;
      case 'nome':
        return a.nome.localeCompare(b.nome, 'pt-BR') * dir;
      case 'codigo':
        return a.codigo.localeCompare(b.codigo, 'pt-BR') * dir;
      case 'quantidade':
      default:
        return (a.estoqueAtual - b.estoqueAtual) * dir;
    }
  });

  const pageSize = Math.min(100, Math.max(5, query.pageSize || 20));
  const page = Math.max(1, query.page || 1);
  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return {
    dataSourceMode: 'demo',
    posicaoAtualEm: new Date().toISOString(),
    kpis: {
      totalProdutosCadastrados: filtered.length,
      produtosComEstoque: filtered.filter((i) => i.estoqueAtual > 0).length,
      produtosEstoqueBaixo: filtered.filter((i) => i.situacaoEstoque === 'baixo').length,
      produtosSemEstoque: filtered.filter((i) => i.situacaoEstoque === 'sem_estoque').length,
      valorTotalEstimadoEstoque: Number(
        filtered.reduce((acc, i) => acc + i.valorTotalEstoque, 0).toFixed(2),
      ),
    },
    categorias,
    depositos,
    items: filtered.slice((page - 1) * pageSize, page * pageSize),
    total,
    page,
    pageSize,
    totalPages,
    definicoes: [
      'Os valores exibidos representam a posição atual do estoque (independente de filtro de período).',
      'Classificação automática: Sem estoque (saldo igual ou menor que zero), Estoque baixo (saldo positivo igual ou abaixo do mínimo), Estoque normal (acima do mínimo) e Sem estoque mínimo definido (saldo positivo sem parâmetro mínimo cadastrado).',
      'Valor total do estoque multiplicado pelo custo médio cadastrado (ou custo da última compra quando aplicável), considerando apenas saldos positivos.',
    ],
  };
}

export function queryDemoProductStockDetail(produtoId: number): ProductStockDetailResponse | null {
  const prod = DEMO_PRODUCTS.find((p) => p.produtoId === produtoId);
  if (!prod) return null;

  const depositos: ProductStockDepositBalance[] = DEMO_STOCK_ROWS.filter(
    (r) => r.produtoId === produtoId,
  ).map((r) => {
    const sit = classifyStock(r.estoqueAtual, r.estoqueMinimo);
    return {
      depositoId: r.depositoId,
      depositoNome: r.depositoNome,
      estoqueAtual: r.estoqueAtual,
      estoqueMinimo: r.estoqueMinimo,
      estoqueMaximo: r.estoqueMaximo,
      reservas: r.reservas,
      custoUnitario: r.custoUnitario,
      valorTotalEstoque: r.estoqueAtual > 0 ? Number((r.estoqueAtual * r.custoUnitario).toFixed(2)) : 0,
      localizacao: r.localizacao,
      situacaoEstoque: sit,
      situacaoLabel: STOCK_STATUS_LABELS[sit],
    };
  });

  const base = depositos.filter((d) => d.depositoId === 1 || d.depositoId === 2);
  const summaryRows = base.length > 0 ? base : depositos;

  const estoqueAtualTotal = Number(summaryRows.reduce((acc, d) => acc + d.estoqueAtual, 0).toFixed(4));
  const hasMin = summaryRows.some((d) => d.estoqueMinimo !== null && d.estoqueMinimo > 0);
  const estoqueMinimoTotal = hasMin
    ? Number(summaryRows.reduce((acc, d) => acc + (d.estoqueMinimo || 0), 0).toFixed(4))
    : null;
  const hasMax = summaryRows.some((d) => d.estoqueMaximo !== null && d.estoqueMaximo > 0);
  const estoqueMaximoTotal = hasMax
    ? Number(summaryRows.reduce((acc, d) => acc + (d.estoqueMaximo || 0), 0).toFixed(4))
    : null;
  const valorTotalEstimado = Number(summaryRows.reduce((acc, d) => acc + d.valorTotalEstoque, 0).toFixed(2));
  const custoUnitarioMedio =
    estoqueAtualTotal > 0 && valorTotalEstimado > 0
      ? Number((valorTotalEstimado / estoqueAtualTotal).toFixed(4))
      : summaryRows[0]?.custoUnitario ?? null;
  const sit = classifyStock(estoqueAtualTotal, estoqueMinimoTotal);

  const movimentacoes: ProductStockMovementEntry[] = getDemoMovementsSeed()
    .filter((m) => m.produtoId === produtoId)
    .sort((a, b) => b.data.localeCompare(a.data))
    .map((m) => ({
      movimentoId: m.movimentoId,
      data: m.data,
      tipo: m.tipo,
      tipoLabel: m.tipo === 'entrada' ? 'Entrada' : m.tipo === 'saida' ? 'Saída' : 'Ajuste',
      quantidade: m.quantidade,
      saldoAnterior: m.saldoAnterior,
      saldoAtual: m.saldoAtual,
      documento: m.documento,
      historico: m.historico,
      depositoNome: m.depositoNome,
      lote: m.lote,
    }));

  return {
    dataSourceMode: 'demo',
    produto: {
      produtoId: prod.produtoId,
      codigo: prod.codigo,
      nome: prod.nome,
      categoria: prod.categoria,
      marca: prod.marca,
      unidade: prod.unidade,
      ativo: prod.ativo,
    },
    resumo: {
      estoqueAtualTotal,
      estoqueMinimoTotal,
      estoqueMaximoTotal,
      custoUnitarioMedio,
      valorTotalEstimado,
      situacaoEstoque: sit,
      situacaoLabel: STOCK_STATUS_LABELS[sit],
    },
    depositos,
    movimentacoesDisponiveis: true,
    movimentacoes,
  };
}

// ============================================================================
// ÁREA 4 DEMO — CONTROLE DE VALIDADES
// ============================================================================
function buildDemoValidityLots(): ProductValidityLotItem[] {
  return getDemoLotsSeed().map((seed) => {
    const prod = DEMO_PRODUCTS.find((p) => p.produtoId === seed.produtoId)!;
    const dataValidade = isoDaysOffset(seed.daysOffsetFromToday);
    const diasParaVencer = diffDaysFromToday(dataValidade);
    const sit = classifyValidity(diasParaVencer);
    return {
      loteId: seed.loteId,
      produtoId: prod.produtoId,
      produtoGradeId: prod.produtoGradeId,
      codigo: prod.codigo,
      nome: prod.nome,
      unidade: prod.unidade,
      lote: seed.lote,
      dataFabricacao: seed.dataFabricacao,
      dataValidade,
      diasParaVencer,
      quantidadeDisponivel: seed.quantidadeDisponivel,
      custoUnitario: seed.custoUnitario,
      valorTotalLote: Number((seed.quantidadeDisponivel * seed.custoUnitario).toFixed(2)),
      fornecedorId: seed.fornecedorId,
      fornecedorNome: seed.fornecedorNome,
      depositoId: seed.depositoId,
      depositoNome: seed.depositoNome,
      situacaoValidade: sit,
      situacaoLabel: VALIDITY_STATUS_LABELS[sit],
    };
  });
}

export function queryDemoProductValidity(
  query: ProductValidityListQuery,
): ProductValidityResponse {
  const allLots = buildDemoValidityLots();

  const fornecedoresMap = new Map<number, ProductSupplierOption>();
  const depositosMap = new Map<number, ProductStockDepositOption>();
  for (const l of allLots) {
    if (l.fornecedorId && l.fornecedorNome) {
      fornecedoresMap.set(l.fornecedorId, { fornecedorId: l.fornecedorId, nome: l.fornecedorNome });
    }
    depositosMap.set(l.depositoId, {
      depositoId: l.depositoId,
      nome: l.depositoNome,
      comercial: l.depositoId === 1 || l.depositoId === 2,
    });
  }

  const filtered = allLots.filter((l) => {
    if (!query.includeZeroBalance && l.quantidadeDisponivel <= 0) return false;
    if (query.depositoId === 'comerciais' && l.depositoId !== 1 && l.depositoId !== 2) return false;
    if (typeof query.depositoId === 'number' && l.depositoId !== query.depositoId) return false;
    if (query.search?.trim()) {
      const q = query.search.trim().toLowerCase();
      if (!l.nome.toLowerCase().includes(q) && !l.codigo.toLowerCase().includes(q)) return false;
    }
    if (query.lote?.trim() && !l.lote.toLowerCase().includes(query.lote.trim().toLowerCase())) {
      return false;
    }
    if (query.fornecedorId && query.fornecedorId !== 'todos' && l.fornecedorId !== query.fornecedorId) {
      return false;
    }
    if (query.dataInicio && l.dataValidade && l.dataValidade < `${query.dataInicio}T00:00:00`) {
      return false;
    }
    if (query.dataFim && l.dataValidade && l.dataValidade > `${query.dataFim}T23:59:59.999Z`) {
      return false;
    }
    if (query.situacao && query.situacao !== 'todas' && l.situacaoValidade !== query.situacao) {
      return false;
    }
    return true;
  });

  const dir = query.sortDir === 'desc' ? -1 : 1;
  filtered.sort((a, b) => {
    switch (query.sortBy) {
      case 'quantidade':
        return (a.quantidadeDisponivel - b.quantidadeDisponivel) * dir;
      case 'valor':
        return (a.valorTotalLote - b.valorTotalLote) * dir;
      case 'nome':
        return a.nome.localeCompare(b.nome, 'pt-BR') * dir;
      case 'validade':
      default:
        return (a.dataValidade || '').localeCompare(b.dataValidade || '') * dir;
    }
  });

  const kpis = {
    produtosVencidos: filtered.filter((l) => (l.diasParaVencer ?? 999) < 0).length,
    vencem7Dias: filtered.filter((l) => (l.diasParaVencer ?? 999) >= 0 && (l.diasParaVencer ?? 999) <= 7).length,
    vencem15Dias: filtered.filter((l) => (l.diasParaVencer ?? 999) >= 0 && (l.diasParaVencer ?? 999) <= 15).length,
    vencem30Dias: filtered.filter((l) => (l.diasParaVencer ?? 999) >= 0 && (l.diasParaVencer ?? 999) <= 30).length,
    vencem60Dias: filtered.filter((l) => (l.diasParaVencer ?? 999) >= 0 && (l.diasParaVencer ?? 999) <= 60).length,
    valorFinanceiroEmRisco: Number(
      filtered
        .filter((l) => (l.diasParaVencer ?? 999) <= 30)
        .reduce((acc, l) => acc + l.valorTotalLote, 0)
        .toFixed(2),
    ),
  };

  const pageSize = Math.min(100, Math.max(5, query.pageSize || 20));
  const page = Math.max(1, query.page || 1);
  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return {
    dataSourceMode: 'demo',
    disponivelNoBanco: true,
    kpis,
    fornecedores: Array.from(fornecedoresMap.values()).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')),
    depositos: Array.from(depositosMap.values()).sort((a, b) => a.depositoId - b.depositoId),
    items: filtered.slice((page - 1) * pageSize, page * pageSize),
    total,
    page,
    pageSize,
    totalPages,
    definicoes: [
      'Validade monitorada individualmente por lote em estoque com saldo disponível.',
      'As faixas de 7, 15, 30 e 60 dias são acumulativas a partir da data atual para planejamento preventivo de giro.',
      'Valor financeiro em risco soma o custo estimado dos lotes já vencidos e dos que vencem nos próximos 30 dias.',
    ],
  };
}

export function queryDemoProductValidityDetail(produtoId: number): ProductValidityDetailResponse | null {
  const prod = DEMO_PRODUCTS.find((p) => p.produtoId === produtoId);
  if (!prod) return null;

  const lotes = buildDemoValidityLots()
    .filter((l) => l.produtoId === produtoId)
    .sort((a, b) => (a.dataValidade || '').localeCompare(b.dataValidade || ''));

  const activeLots = lotes.filter((l) => l.quantidadeDisponivel > 0);

  return {
    dataSourceMode: 'demo',
    disponivelNoBanco: true,
    produto: {
      produtoId: prod.produtoId,
      codigo: prod.codigo,
      nome: prod.nome,
      categoria: prod.categoria,
      marca: prod.marca,
      unidade: prod.unidade,
    },
    resumo: {
      totalLotes: lotes.length,
      quantidadeTotalLotes: Number(activeLots.reduce((acc, l) => acc + l.quantidadeDisponivel, 0).toFixed(4)),
      valorTotalLotes: Number(activeLots.reduce((acc, l) => acc + l.valorTotalLote, 0).toFixed(2)),
      lotesVencidos: activeLots.filter((l) => l.situacaoValidade === 'vencido').length,
      lotesProximosVencimento: activeLots.filter(
        (l) =>
          l.situacaoValidade === 'ate_7' ||
          l.situacaoValidade === 'de_8_a_15' ||
          l.situacaoValidade === 'de_16_a_30',
      ).length,
    },
    lotes,
  };
}
