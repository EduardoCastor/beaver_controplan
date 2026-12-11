import type {
  AppSettings,
  CatalogosMeta,
  OrderFilters,
  OrigemPedido,
  PedidoDetalhe,
  PedidoItem,
  PedidoResumo,
  StatusCatalogoItem,
} from '../../src/types/erp.ts';
import { classifyStatusRow, resolveOrderSituacao } from './statusClassifier.ts';

// Catálogo real de dbo.status extraído do levantamento do SQL Server (24 códigos)
const RAW_DEMO_STATUS: Array<{ id: number; cd: string; ds: string }> = [
  { id: 1, cd: 'PD', ds: 'PENDENTE' },
  { id: 2, cd: 'SP', ds: 'SEPARADO' },
  { id: 3, cd: 'EF', ds: 'EM FALTA' },
  { id: 4, cd: 'CN', ds: 'CANCELADO' },
  { id: 5, cd: 'AD', ds: 'A DEVOLVER' },
  { id: 6, cd: 'DV', ds: 'DEVOLVIDO' },
  { id: 7, cd: 'TF', ds: 'TRANSFERIDO' },
  { id: 8, cd: 'ET', ds: 'EM TRANSITO' },
  { id: 9, cd: 'EN', ds: 'ENTREGUE' },
  { id: 10, cd: 'CF', ds: 'CUPOM FISCAL' },
  { id: 11, cd: 'TR', ds: 'EM TRANSFERENCIA' },
  { id: 12, cd: 'RE', ds: 'RECEBIDO' },
  { id: 13, cd: 'OR', ds: 'ORCAMENTO' },
  { id: 14, cd: 'EC', ds: 'ENCOMENDA' },
  { id: 15, cd: 'CO', ds: 'ENCOMENDA FEITA' },
  { id: 16, cd: 'CE', ds: 'ENCOMENDA CANC' },
  { id: 17, cd: 'LF', ds: 'LIBERACAO FINANCEIRA' },
  { id: 18, cd: 'BF', ds: 'BLOQUEIO FINANCEIRO' },
  { id: 19, cd: 'OF', ds: 'OFF-LINE' },
  { id: 20, cd: 'SC', ds: 'SINCRONIZADO' },
  { id: 21, cd: 'SE', ds: 'SEPARADO PARCIAL' },
  { id: 22, cd: 'PA', ds: 'PEDIDO EM ANALISE' },
  { id: 23, cd: 'PE', ds: 'PENDENTE AUDITORIA' },
  { id: 24, cd: 'EP', ds: 'ORIGEM ENT. PARCIAL' },
];

interface DemoOrderSeed {
  origem: OrigemPedido;
  lojaId: number;
  pedidoOrigemId: number;
  preVendaNotaId: number | null;
  notaVendaId: number | null;
  notaFiscalId: number | null;
  numeroPedido: string;
  serieVenda: string | null;
  davNumero: string | null;
  data: string;
  dtAlteracao: string | null;
  dtCancelamento: string | null;
  motivoCancelamento: string | null;
  devolucaoFlag: boolean;
  statusId: number;
  statusCodigo: string;
  statusDescricao: string;
  clienteId: number | null;
  clienteCodigo: string | null;
  clienteNome: string;
  clienteCpfCnpj: string | null;
  clienteEmail: string | null;
  clienteTelefone: string | null;
  cidade: string;
  uf: string;
  vendedorId: number;
  vendedorNome: string;
  ehMarketplace: boolean;
  marketplaceOrderId: string | null;
  marketplaceOrigem: string | null;
  transportadoraNome: string | null;
  nfNumero: string | null;
  nfSerie: string | null;
  nfChave: string | null;
  observacao: string | null;
  itens: PedidoItem[];
  pagamentos: Array<{
    modalidadeId: number;
    codigo: string;
    descricao: string;
    valor: number;
    dtVcto: string;
    pago: boolean;
    faturado: boolean;
  }>;
}

// Dados representativos usados APENAS quando DB_HOST não está acessível/configurado
const DEMO_SEED_ORDERS: DemoOrderSeed[] = [
  {
    origem: 'NOTA_VENDA',
    lojaId: 2,
    pedidoOrigemId: 10057,
    preVendaNotaId: null,
    notaVendaId: 10057,
    notaFiscalId: 10813,
    numeroPedido: '020312260001',
    serieVenda: 'SAL',
    davNumero: '0000000001733',
    data: '2026-12-03T12:29:03.000Z',
    dtAlteracao: null,
    dtCancelamento: null,
    motivoCancelamento: null,
    devolucaoFlag: false,
    statusId: 10,
    statusCodigo: 'CF',
    statusDescricao: 'CUPOM FISCAL',
    clienteId: 54905,
    clienteCodigo: '054905',
    clienteNome: 'CONSTRUTORA HORIZONTE LTDA',
    clienteCpfCnpj: '12345678000195',
    clienteEmail: 'compras@horizonteobras.example.br',
    clienteTelefone: '(31) 3344-9010',
    cidade: 'Belo Horizonte',
    uf: 'MG',
    vendedorId: 32,
    vendedorNome: 'MARCELO RIBEIRO',
    ehMarketplace: false,
    marketplaceOrderId: null,
    marketplaceOrigem: null,
    transportadoraNome: 'FROTA PROPRIA OPD',
    nfNumero: '00010813',
    nfSerie: '1',
    nfChave: '31261242471154000101550010000108131000108135',
    observacao: 'Entrega programada para obra centro - portaria B.',
    itens: [
      {
        itemOrigemId: 47474,
        origem: 'NOTA_VENDA',
        produtoGradeId: 166994,
        produtoId: 7565,
        codigoInterno: '007565',
        ean: '7897079075656',
        descricao: 'JOELHO 90 GRAUS ESGOTO 100MM REFORCADO',
        marca: 'TIGRE',
        unidade: 'PECA',
        quantidade: 60,
        valorUnitario: 14.41,
        desconto: 0,
        valorTotal: 864.6,
        observacao: null,
      },
      {
        itemOrigemId: 47472,
        origem: 'NOTA_VENDA',
        produtoGradeId: 164179,
        produtoId: 4849,
        codigoInterno: '004849',
        ean: '7897079048490',
        descricao: 'REGISTRO ESFERA SOLDAVEL 50MM',
        marca: 'TIGRE',
        unidade: 'PECA',
        quantidade: 20,
        valorUnitario: 50.16,
        desconto: 0,
        valorTotal: 1003.2,
        observacao: null,
      },
      {
        itemOrigemId: 47469,
        origem: 'NOTA_VENDA',
        produtoGradeId: 162754,
        produtoId: 8122,
        codigoInterno: '008122',
        ean: '7897079081220',
        descricao: 'TUBO SOLDAVEL MARROM 50MM 6M',
        marca: 'AMANCO',
        unidade: 'PECA',
        quantidade: 150,
        valorUnitario: 21.36,
        desconto: 0,
        valorTotal: 3204.0,
        observacao: null,
      },
    ],
    pagamentos: [
      { modalId: 21, codigo: '000005', descricao: 'BOLETO OPD CDP CONTA 1', valor: 2535.9, dtVcto: '2026-12-24T03:00:00.000Z', pago: true, faturado: true },
      { modalId: 21, codigo: '000005', descricao: 'BOLETO OPD CDP CONTA 1', valor: 2535.9, dtVcto: '2027-01-07T03:00:00.000Z', pago: true, faturado: true },
    ].map((p) => ({ modalidadeId: p.modalId, ...p })),
  },
  {
    origem: 'NOTA_VENDA',
    lojaId: 2,
    pedidoOrigemId: 10055,
    preVendaNotaId: null,
    notaVendaId: 10055,
    notaFiscalId: null,
    numeroPedido: '020212260003',
    serieVenda: 'SAL',
    davNumero: '0000000001731',
    data: '2026-12-02T15:11:29.000Z',
    dtAlteracao: null,
    dtCancelamento: '2026-12-02T16:05:00.000Z',
    motivoCancelamento: 'Duplicidade de lançamento no faturamento OPD',
    devolucaoFlag: false,
    statusId: 10,
    statusCodigo: 'CF',
    statusDescricao: 'CUPOM FISCAL',
    clienteId: 55921,
    clienteCodigo: '055921',
    clienteNome: 'ALVORADA ENGENHARIA E INSTALACOES',
    clienteCpfCnpj: '23456789000112',
    clienteEmail: 'suprimentos@alvorada.example.br',
    clienteTelefone: '(31) 3222-1800',
    cidade: 'Contagem',
    uf: 'MG',
    vendedorId: 32,
    vendedorNome: 'MARCELO RIBEIRO',
    ehMarketplace: false,
    marketplaceOrderId: null,
    marketplaceOrigem: null,
    transportadoraNome: null,
    nfNumero: null,
    nfSerie: null,
    nfChave: null,
    observacao: 'Venda cancelada após emissão do cupom fiscal.',
    itens: [
      {
        itemOrigemId: 47451,
        origem: 'NOTA_VENDA',
        produtoGradeId: 166426,
        produtoId: 5059,
        codigoInterno: '005059',
        ean: '7897079081183',
        descricao: 'ADAPTADOR SOLDAVEL CURTO 50MM',
        marca: 'TIGRE',
        unidade: 'PECA',
        quantidade: 30,
        valorUnitario: 12.26,
        desconto: 0,
        valorTotal: 367.8,
        observacao: null,
      },
    ],
    pagamentos: [
      {
        modalidadeId: 47,
        codigo: '000031',
        descricao: 'BOLETO OPD CT 2',
        valor: 367.8,
        dtVcto: '2027-01-14T03:00:00.000Z',
        pago: true,
        faturado: true,
      },
    ],
  },
  {
    origem: 'PRE_VENDA',
    lojaId: 1,
    pedidoOrigemId: 9391,
    preVendaNotaId: 9391,
    notaVendaId: 10048,
    notaFiscalId: 10805,
    numeroPedido: '012511260001',
    serieVenda: 'ECF',
    davNumero: '0000000023220',
    data: '2026-11-25T19:07:38.000Z',
    dtAlteracao: '2026-11-25T19:44:03.327Z',
    dtCancelamento: null,
    motivoCancelamento: null,
    devolucaoFlag: false,
    statusId: 8,
    statusCodigo: 'ET',
    statusDescricao: 'EM TRANSITO',
    clienteId: 54905,
    clienteCodigo: '054905',
    clienteNome: 'CONSTRUTORA HORIZONTE LTDA',
    clienteCpfCnpj: '12345678000195',
    clienteEmail: 'compras@horizonteobras.example.br',
    clienteTelefone: '(31) 3344-9010',
    cidade: 'Belo Horizonte',
    uf: 'MG',
    vendedorId: 48,
    vendedorNome: 'FERNANDA COSTA',
    ehMarketplace: false,
    marketplaceOrderId: null,
    marketplaceOrigem: null,
    transportadoraNome: 'EXPRESSO MINAS CARGAS',
    nfNumero: '00010805',
    nfSerie: '1',
    nfChave: '31261142471154000101550010000108051000108052',
    observacao: 'Pré-venda da Loja 1 convertida em venda efetivada.',
    itens: [
      {
        itemOrigemId: 25315,
        origem: 'PRE_VENDA',
        produtoGradeId: 165109,
        produtoId: 3742,
        codigoInterno: '003742',
        ean: '7891000037421',
        descricao: 'ABRACADEIRA ACO GALVANIZADO 3/4',
        marca: 'VONDER',
        unidade: 'PC',
        quantidade: 360,
        valorUnitario: 2.29,
        desconto: 122.4,
        valorTotal: 702.0,
        observacao: null,
      },
      {
        itemOrigemId: 25302,
        origem: 'PRE_VENDA',
        produtoGradeId: 162658,
        produtoId: 1291,
        codigoInterno: '001291',
        ean: '7897079081145',
        descricao: 'TE REDUCAO SOLDAVEL 50X25MM',
        marca: 'TIGRE',
        unidade: 'PC',
        quantidade: 30,
        valorUnitario: 27.15,
        desconto: 122.1,
        valorTotal: 692.4,
        observacao: null,
      },
    ],
    pagamentos: [
      {
        modalidadeId: 44,
        codigo: '000028',
        descricao: 'BOLETO 30/45/60',
        valor: 464.8,
        dtVcto: '2026-12-25T03:00:00.000Z',
        pago: false,
        faturado: true,
      },
      {
        modalidadeId: 44,
        codigo: '000028',
        descricao: 'BOLETO 30/45/60',
        valor: 464.8,
        dtVcto: '2027-01-09T03:00:00.000Z',
        pago: false,
        faturado: true,
      },
      {
        modalidadeId: 44,
        codigo: '000028',
        descricao: 'BOLETO 30/45/60',
        valor: 464.8,
        dtVcto: '2027-01-24T03:00:00.000Z',
        pago: false,
        faturado: true,
      },
    ],
  },
  {
    origem: 'PRE_VENDA',
    lojaId: 1,
    pedidoOrigemId: 9388,
    preVendaNotaId: 9388,
    notaVendaId: 10016,
    notaFiscalId: 10790,
    numeroPedido: '012010260005',
    serieVenda: 'ECF',
    davNumero: '0000000023180',
    data: '2026-11-28T12:45:00.000Z',
    dtAlteracao: '2026-11-28T12:47:19.117Z',
    dtCancelamento: null,
    motivoCancelamento: null,
    devolucaoFlag: false,
    statusId: 8,
    statusCodigo: 'ET',
    statusDescricao: 'EM TRANSITO',
    clienteId: 60753,
    clienteCodigo: '060753',
    clienteNome: 'RAFAEL MENDES OLIVEIRA',
    clienteCpfCnpj: '39184729011',
    clienteEmail: 'rafael.mendes@cliente.example.br',
    clienteTelefone: '(11) 98812-4022',
    cidade: 'São Paulo',
    uf: 'SP',
    vendedorId: 29,
    vendedorNome: 'EQUIPE E-COMMERCE',
    ehMarketplace: true,
    marketplaceOrderId: '167718698',
    marketplaceOrigem: 'MERCADO LIVRE',
    transportadoraNome: 'JADLOG LOGISTICA LTDA',
    nfNumero: '00010790',
    nfSerie: '1',
    nfChave: '31261142471154000101550010000107901000107909',
    observacao: 'Pedido importado de marketplace com envio expresso.',
    itens: [
      {
        itemOrigemId: 25290,
        origem: 'PRE_VENDA',
        produtoGradeId: 163486,
        produtoId: 2119,
        codigoInterno: '002119',
        ean: '7891234002119',
        descricao: 'FITA ISOLANTE ALTA TENSAO 20M',
        marca: '3M',
        unidade: 'RL',
        quantidade: 10,
        valorUnitario: 12.52,
        desconto: 18.8,
        valorTotal: 106.4,
        observacao: null,
      },
    ],
    pagamentos: [
      {
        modalidadeId: 18,
        codigo: '000004',
        descricao: 'FATURADO',
        valor: 106.4,
        dtVcto: '2026-12-03T12:45:00.000Z',
        pago: true,
        faturado: true,
      },
    ],
  },
  {
    origem: 'PRE_VENDA',
    lojaId: 1,
    pedidoOrigemId: 9395,
    preVendaNotaId: 9395,
    notaVendaId: null,
    notaFiscalId: null,
    numeroPedido: '010412260002',
    serieVenda: null,
    davNumero: null,
    data: '2026-12-04T10:15:00.000Z',
    dtAlteracao: '2026-12-04T10:40:12.000Z',
    dtCancelamento: null,
    motivoCancelamento: null,
    devolucaoFlag: false,
    statusId: 2,
    statusCodigo: 'SP',
    statusDescricao: 'SEPARADO',
    clienteId: 58340,
    clienteCodigo: '058340',
    clienteNome: 'HIDRAULICA CENTRAL COMERCIO LTDA',
    clienteCpfCnpj: '45891203000140',
    clienteEmail: 'pedidos@hidraulicacentral.example.br',
    clienteTelefone: '(31) 3491-7700',
    cidade: 'Betim',
    uf: 'MG',
    vendedorId: 48,
    vendedorNome: 'FERNANDA COSTA',
    ehMarketplace: false,
    marketplaceOrderId: null,
    marketplaceOrigem: null,
    transportadoraNome: null,
    nfNumero: null,
    nfSerie: null,
    nfChave: null,
    observacao: 'Pedido separado aguardando emissão de NF.',
    itens: [
      {
        itemOrigemId: 25330,
        origem: 'PRE_VENDA',
        produtoGradeId: 162640,
        produtoId: 1273,
        codigoInterno: '001273',
        ean: '7897079001273',
        descricao: 'CAIXA SIFONADA QUADRADA 150X150X50MM',
        marca: 'TIGRE',
        unidade: 'PC',
        quantidade: 24,
        valorUnitario: 21.38,
        desconto: 0,
        valorTotal: 513.12,
        observacao: null,
      },
    ],
    pagamentos: [
      {
        modalidadeId: 23,
        codigo: '000007',
        descricao: 'PIX MP',
        valor: 513.12,
        dtVcto: '2026-12-04T10:15:00.000Z',
        pago: true,
        faturado: false,
      },
    ],
  },
  {
    origem: 'PRE_VENDA',
    lojaId: 1,
    pedidoOrigemId: 9396,
    preVendaNotaId: 9396,
    notaVendaId: null,
    notaFiscalId: null,
    numeroPedido: '010512260004',
    serieVenda: null,
    davNumero: null,
    data: '2026-12-05T14:22:10.000Z',
    dtAlteracao: '2026-12-05T14:22:10.000Z',
    dtCancelamento: null,
    motivoCancelamento: null,
    devolucaoFlag: false,
    statusId: 1,
    statusCodigo: 'PD',
    statusDescricao: 'PENDENTE',
    clienteId: null,
    clienteCodigo: null,
    clienteNome: 'PEDRO HENRIQUE BALCAO',
    clienteCpfCnpj: '08491234609',
    clienteEmail: null,
    clienteTelefone: '(31) 99123-8800',
    cidade: 'Belo Horizonte',
    uf: 'MG',
    vendedorId: 48,
    vendedorNome: 'FERNANDA COSTA',
    ehMarketplace: true,
    marketplaceOrderId: '167990112',
    marketplaceOrigem: 'SHOPEE',
    transportadoraNome: 'TOTAL EXPRESS',
    nfNumero: null,
    nfSerie: null,
    nfChave: null,
    observacao: 'Pedido marketplace pendente de confirmação de separação.',
    itens: [
      {
        itemOrigemId: 25340,
        origem: 'PRE_VENDA',
        produtoGradeId: 162652,
        produtoId: 1285,
        codigoInterno: '001285',
        ean: '7897079001285',
        descricao: 'VALVULA RETENCÃO PVC 50MM',
        marca: 'KRONA',
        unidade: 'PC',
        quantidade: 8,
        valorUnitario: 16.15,
        desconto: 0,
        valorTotal: 129.2,
        observacao: null,
      },
    ],
    pagamentos: [
      {
        modalidadeId: 23,
        codigo: '000007',
        descricao: 'PIX MP',
        valor: 129.2,
        dtVcto: '2026-12-05T14:22:10.000Z',
        pago: true,
        faturado: false,
      },
    ],
  },
  {
    origem: 'PRE_VENDA',
    lojaId: 1,
    pedidoOrigemId: 9382,
    preVendaNotaId: 9382,
    notaVendaId: 10004,
    notaFiscalId: 10761,
    numeroPedido: '011310260001',
    serieVenda: 'ECF',
    davNumero: '0000000023100',
    data: '2026-11-13T14:58:32.000Z',
    dtAlteracao: '2026-11-13T15:02:26.850Z',
    dtCancelamento: null,
    motivoCancelamento: null,
    devolucaoFlag: true,
    statusId: 6,
    statusCodigo: 'DV',
    statusDescricao: 'DEVOLVIDO',
    clienteId: 60661,
    clienteCodigo: '060661',
    clienteNome: 'MARINA ALVES CONSTRUCOES',
    clienteCpfCnpj: '55112233000180',
    clienteEmail: 'marina@alvesconstrucoes.example.br',
    clienteTelefone: '(31) 3555-2211',
    cidade: 'Nova Lima',
    uf: 'MG',
    vendedorId: 29,
    vendedorNome: 'EQUIPE E-COMMERCE',
    ehMarketplace: false,
    marketplaceOrderId: null,
    marketplaceOrigem: null,
    transportadoraNome: null,
    nfNumero: '00010761',
    nfSerie: '1',
    nfChave: '31261142471154000101550010000107611000107610',
    observacao: 'Pedido devolvido integralmente pelo cliente.',
    itens: [
      {
        itemOrigemId: 25250,
        origem: 'PRE_VENDA',
        produtoGradeId: 162664,
        produtoId: 1297,
        codigoInterno: '001297',
        ean: '7897079001297',
        descricao: 'LUVA DE CORRER ESGOTO 100MM',
        marca: 'KRONA',
        unidade: 'PC',
        quantidade: 12,
        valorUnitario: 12.36,
        desconto: 0,
        valorTotal: 148.32,
        observacao: null,
      },
    ],
    pagamentos: [
      {
        modalidadeId: 18,
        codigo: '000004',
        descricao: 'FATURADO',
        valor: 148.32,
        dtVcto: '2026-11-18T03:00:00.000Z',
        pago: true,
        faturado: true,
      },
    ],
  },
  {
    origem: 'NOTA_VENDA',
    lojaId: 2,
    pedidoOrigemId: 10061,
    preVendaNotaId: null,
    notaVendaId: 10061,
    notaFiscalId: 10819,
    numeroPedido: '020712260001',
    serieVenda: 'SAL',
    davNumero: '0000000001740',
    data: '2026-12-07T09:12:00.000Z',
    dtAlteracao: null,
    dtCancelamento: null,
    motivoCancelamento: null,
    devolucaoFlag: false,
    statusId: 10,
    statusCodigo: 'CF',
    statusDescricao: 'CUPOM FISCAL',
    clienteId: 58340,
    clienteCodigo: '058340',
    clienteNome: 'HIDRAULICA CENTRAL COMERCIO LTDA',
    clienteCpfCnpj: '45891203000140',
    clienteEmail: 'pedidos@hidraulicacentral.example.br',
    clienteTelefone: '(31) 3491-7700',
    cidade: 'Betim',
    uf: 'MG',
    vendedorId: 32,
    vendedorNome: 'MARCELO RIBEIRO',
    ehMarketplace: false,
    marketplaceOrderId: null,
    marketplaceOrigem: null,
    transportadoraNome: 'FROTA PROPRIA OPD',
    nfNumero: '00010819',
    nfSerie: '1',
    nfChave: '31261242471154000101550010000108191000108192',
    observacao: 'Venda direta OPD com faturamento imediato.',
    itens: [
      {
        itemOrigemId: 47495,
        origem: 'NOTA_VENDA',
        produtoGradeId: 166425,
        produtoId: 8124,
        codigoInterno: '008124',
        ean: '7897079081244',
        descricao: 'VALVULA DE PE COM CRIVO 50MM',
        marca: 'TIGRE',
        unidade: 'PECA',
        quantidade: 40,
        valorUnitario: 33.14,
        desconto: 0,
        valorTotal: 1325.6,
        observacao: null,
      },
    ],
    pagamentos: [
      {
        modalidadeId: 21,
        codigo: '000005',
        descricao: 'BOLETO OPD CDP CONTA 1',
        valor: 1325.6,
        dtVcto: '2027-01-06T03:00:00.000Z',
        pago: true,
        faturado: true,
      },
    ],
  },
  {
    origem: 'PRE_VENDA',
    lojaId: 1,
    pedidoOrigemId: 9401,
    preVendaNotaId: 9401,
    notaVendaId: 10064,
    notaFiscalId: 10824,
    numeroPedido: '010612260003',
    serieVenda: 'ECF',
    davNumero: '0000000023290',
    data: '2026-12-06T11:20:00.000Z',
    dtAlteracao: '2026-12-06T14:15:00.000Z',
    dtCancelamento: null,
    motivoCancelamento: null,
    devolucaoFlag: false,
    statusId: 9,
    statusCodigo: 'EN',
    statusDescricao: 'ENTREGUE',
    clienteId: 54905,
    clienteCodigo: '054905',
    clienteNome: 'CONSTRUTORA HORIZONTE LTDA',
    clienteCpfCnpj: '12345678000195',
    clienteEmail: 'compras@horizonteobras.example.br',
    clienteTelefone: '(31) 3344-9010',
    cidade: 'Belo Horizonte',
    uf: 'MG',
    vendedorId: 48,
    vendedorNome: 'FERNANDA COSTA',
    ehMarketplace: false,
    marketplaceOrderId: null,
    marketplaceOrigem: null,
    transportadoraNome: 'EXPRESSO MINAS CARGAS',
    nfNumero: '00010824',
    nfSerie: '1',
    nfChave: '31261242471154000101550010000108241000108240',
    observacao: 'Pedido Loja 1 entregue com confirmação de recebimento.',
    itens: [
      {
        itemOrigemId: 25380,
        origem: 'PRE_VENDA',
        produtoGradeId: 166994,
        produtoId: 7565,
        codigoInterno: '007565',
        ean: '7897079075656',
        descricao: 'JOELHO 90 GRAUS ESGOTO 100MM REFORCADO',
        marca: 'TIGRE',
        unidade: 'PECA',
        quantidade: 80,
        valorUnitario: 14.41,
        desconto: 0,
        valorTotal: 1152.8,
        observacao: null,
      },
    ],
    pagamentos: [
      {
        modalidadeId: 18,
        codigo: '000004',
        descricao: 'FATURADO',
        valor: 1152.8,
        dtVcto: '2027-01-05T03:00:00.000Z',
        pago: true,
        faturado: true,
      },
    ],
  },
  {
    origem: 'PRE_VENDA',
    lojaId: 1,
    pedidoOrigemId: 9402,
    preVendaNotaId: 9402,
    notaVendaId: 10066,
    notaFiscalId: 10827,
    numeroPedido: '010812260002',
    serieVenda: 'ECF',
    davNumero: '0000000023305',
    data: '2026-12-08T16:10:00.000Z',
    dtAlteracao: '2026-12-08T16:40:00.000Z',
    dtCancelamento: null,
    motivoCancelamento: null,
    devolucaoFlag: false,
    statusId: 10,
    statusCodigo: 'CF',
    statusDescricao: 'CUPOM FISCAL',
    clienteId: 60910,
    clienteCodigo: '060910',
    clienteNome: 'METALURGICA SUL MINAS LTDA',
    clienteCpfCnpj: '33445566000177',
    clienteEmail: 'compras@sulminas.example.br',
    clienteTelefone: '(35) 3421-4400',
    cidade: 'Pouso Alegre',
    uf: 'MG',
    vendedorId: 29,
    vendedorNome: 'EQUIPE E-COMMERCE',
    ehMarketplace: true,
    marketplaceOrderId: '168204550',
    marketplaceOrigem: 'MERCADO LIVRE',
    transportadoraNome: 'JADLOG LOGISTICA LTDA',
    nfNumero: '00010827',
    nfSerie: '1',
    nfChave: '31261242471154000101550010000108271000108273',
    observacao: 'Pedido e-commerce com cupom fiscal emitido.',
    itens: [
      {
        itemOrigemId: 25395,
        origem: 'PRE_VENDA',
        produtoGradeId: 162754,
        produtoId: 8122,
        codigoInterno: '008122',
        ean: '7897079081220',
        descricao: 'TUBO SOLDAVEL MARROM 50MM 6M',
        marca: 'AMANCO',
        unidade: 'PECA',
        quantidade: 45,
        valorUnitario: 21.36,
        desconto: 0,
        valorTotal: 961.2,
        observacao: null,
      },
    ],
    pagamentos: [
      {
        modalidadeId: 23,
        codigo: '000007',
        descricao: 'PIX MP',
        valor: 961.2,
        dtVcto: '2026-12-08T16:10:00.000Z',
        pago: true,
        faturado: true,
      },
    ],
  },
  {
    origem: 'PRE_VENDA',
    lojaId: 1,
    pedidoOrigemId: 9320,
    preVendaNotaId: 9320,
    notaVendaId: 9912,
    notaFiscalId: 10690,
    numeroPedido: '010411260004',
    serieVenda: 'ECF',
    davNumero: '0000000022980',
    data: '2026-11-04T13:30:00.000Z',
    dtAlteracao: '2026-11-04T15:00:00.000Z',
    dtCancelamento: null,
    motivoCancelamento: null,
    devolucaoFlag: false,
    statusId: 9,
    statusCodigo: 'EN',
    statusDescricao: 'ENTREGUE',
    clienteId: 58340,
    clienteCodigo: '058340',
    clienteNome: 'HIDRAULICA CENTRAL COMERCIO LTDA',
    clienteCpfCnpj: '45891203000140',
    clienteEmail: 'pedidos@hidraulicacentral.example.br',
    clienteTelefone: '(31) 3491-7700',
    cidade: 'Betim',
    uf: 'MG',
    vendedorId: 48,
    vendedorNome: 'FERNANDA COSTA',
    ehMarketplace: false,
    marketplaceOrderId: null,
    marketplaceOrigem: null,
    transportadoraNome: 'EXPRESSO MINAS CARGAS',
    nfNumero: '00010690',
    nfSerie: '1',
    nfChave: '31261142471154000101550010000106901000106901',
    observacao: 'Pedido do período anterior entregue para comparação.',
    itens: [
      {
        itemOrigemId: 25101,
        origem: 'PRE_VENDA',
        produtoGradeId: 164179,
        produtoId: 4849,
        codigoInterno: '004849',
        ean: '7897079048490',
        descricao: 'REGISTRO ESFERA SOLDAVEL 50MM',
        marca: 'TIGRE',
        unidade: 'PECA',
        quantidade: 35,
        valorUnitario: 50.16,
        desconto: 0,
        valorTotal: 1755.6,
        observacao: null,
      },
    ],
    pagamentos: [
      {
        modalidadeId: 18,
        codigo: '000004',
        descricao: 'FATURADO',
        valor: 1755.6,
        dtVcto: '2026-12-04T03:00:00.000Z',
        pago: true,
        faturado: true,
      },
    ],
  },
];

export type { DemoOrderSeed };

export function getDemoOrderSeeds(): DemoOrderSeed[] {
  return DEMO_SEED_ORDERS;
}

export function getDemoStatusCatalog(settings: AppSettings): StatusCatalogoItem[] {
  return RAW_DEMO_STATUS.map((s) => classifyStatusRow(s.id, s.cd, s.ds, settings.statusOverrides));
}

export function getDemoCatalogs(settings: AppSettings, message: string, configured: boolean): CatalogosMeta {
  return {
    dataSourceMode: 'demo',
    sqlServerConfigured: configured,
    sqlServerReachable: false,
    sqlServerMessage: message,
    lojas: settings.stores,
    vendedores: [
      { vendedorId: 29, nome: 'EQUIPE E-COMMERCE', lojaId: 1 },
      { vendedorId: 32, nome: 'MARCELO RIBEIRO', lojaId: 2 },
      { vendedorId: 48, nome: 'FERNANDA COSTA', lojaId: 1 },
    ],
    statusCatalogo: getDemoStatusCatalog(settings),
    transportadoras: [
      { nome: 'EXPRESSO MINAS CARGAS' },
      { nome: 'FROTA PROPRIA OPD' },
      { nome: 'JADLOG LOGISTICA LTDA' },
      { nome: 'TOTAL EXPRESS' },
    ],
  };
}

function toPedidoResumo(seed: DemoOrderSeed, settings: AppSettings): PedidoResumo {
  const storeMeta = settings.stores.find((s) => s.lojaId === seed.lojaId);
  const lojaNome = storeMeta?.nomeExibicao || (seed.lojaId === 1 ? 'ALTERNATIVA' : 'OPD');
  const valorProdutos = seed.itens.reduce((acc, it) => acc + it.valorUnitario * it.quantidade, 0);
  const valorDesconto = seed.itens.reduce((acc, it) => acc + it.desconto, 0);
  const valorTotal = seed.itens.reduce((acc, it) => acc + it.valorTotal, 0);

  const situacaoRes = resolveOrderSituacao({
    origem: seed.origem,
    statusId: seed.statusId,
    cdStatus: seed.statusCodigo,
    dtCancelamento: seed.dtCancelamento,
    devolucaoFlag: seed.devolucaoFlag,
    notaFiscalId: seed.notaFiscalId,
    nfCancelada: false,
    overrides: settings.statusOverrides,
  });

  return {
    idLogico: `${seed.lojaId}-${seed.origem}-${seed.pedidoOrigemId}`,
    origem: seed.origem,
    pedidoOrigemId: seed.pedidoOrigemId,
    preVendaNotaId: seed.preVendaNotaId,
    notaVendaId: seed.notaVendaId,
    notaFiscalId: seed.notaFiscalId,
    lojaId: seed.lojaId,
    lojaNome,
    numeroPedido: seed.numeroPedido,
    serieVenda: seed.serieVenda,
    davNumero: seed.davNumero,
    data: seed.data,
    dtAlteracao: seed.dtAlteracao,
    dtCancelamento: seed.dtCancelamento,
    cancelado: situacaoRes.cancelado,
    motivoCancelamento: seed.motivoCancelamento,
    statusId: seed.statusId,
    statusCodigo: seed.statusCodigo,
    statusDescricao: seed.statusDescricao,
    situacaoCategoria: situacaoRes.categoria,
    situacaoLabel: situacaoRes.label,
    clienteId: seed.clienteId,
    clienteCodigo: seed.clienteCodigo,
    clienteNome: seed.clienteNome,
    clienteCpfCnpj: seed.clienteCpfCnpj,
    vendedorId: seed.vendedorId,
    vendedorNome: seed.vendedorNome,
    quantidadeItens: seed.itens.length,
    valorProdutos: Number(valorProdutos.toFixed(2)),
    valorDesconto: Number(valorDesconto.toFixed(2)),
    valorAcrescimo: 0,
    valorFrete: 0,
    valorTotal: Number(valorTotal.toFixed(2)),
    ehMarketplace: seed.ehMarketplace,
    marketplaceOrderId: seed.marketplaceOrderId,
    marketplaceOrigem: seed.marketplaceOrigem,
    transportadoraNome: seed.transportadoraNome,
    possuiNotaFiscal: Boolean(seed.notaFiscalId),
    nfNumero: seed.nfNumero,
    nfSerie: seed.nfSerie,
    situacaoFiscal: seed.notaFiscalId ? 'Autorizada (Demo)' : 'Sem NF',
    integracao: {
      situacao: 'NAO_CONFIGURADO',
      destinoPedidoId: null,
      ultimaSincronizacao: null,
      mensagemRetorno: 'Sincronização automática externa prevista para próxima etapa.',
    },
  };
}

export function queryDemoOrders(filters: OrderFilters, settings: AppSettings): {
  items: PedidoResumo[];
  itemsMap: Map<string, PedidoItem[]>;
} {
  const itemsMap = new Map<string, PedidoItem[]>();
  const filtered = DEMO_SEED_ORDERS.filter((seed) => {
    const r = toPedidoResumo(seed, settings);

    if (filters.dataInicio && r.data < `${filters.dataInicio}T00:00:00`) return false;
    if (filters.dataFim && r.data > `${filters.dataFim}T23:59:59.999Z`) return false;
    if (filters.lojaId && filters.lojaId !== 'todas' && r.lojaId !== filters.lojaId) return false;
    if (filters.origem && filters.origem !== 'todas' && r.origem !== filters.origem) return false;

    if (filters.clienteBusca?.trim()) {
      const q = filters.clienteBusca.trim().toLowerCase();
      const qDigits = q.replace(/\D/g, '');
      const nameMatch = r.clienteNome.toLowerCase().includes(q);
      const docMatch = qDigits.length >= 3 && (r.clienteCpfCnpj || '').replace(/\D/g, '').includes(qDigits);
      const codeMatch = (r.clienteCodigo || '').toLowerCase().includes(q);
      if (!nameMatch && !docMatch && !codeMatch) return false;
    }

    if (filters.clienteCodigo?.trim() && !(r.clienteCodigo || '').includes(filters.clienteCodigo.trim())) return false;

    if (filters.pedidoNumero?.trim()) {
      const q = filters.pedidoNumero.trim().toLowerCase();
      if (
        !r.numeroPedido.toLowerCase().includes(q) &&
        !(r.davNumero || '').toLowerCase().includes(q) &&
        !(r.marketplaceOrderId || '').toLowerCase().includes(q)
      ) {
        return false;
      }
    }

    if (filters.pedidoId?.trim()) {
      const q = filters.pedidoId.trim().toLowerCase();
      if (
        !r.idLogico.toLowerCase().includes(q) &&
        String(r.pedidoOrigemId) !== q &&
        String(r.notaVendaId || '') !== q
      ) {
        return false;
      }
    }

    if (filters.situacao && filters.situacao !== 'todas' && r.situacaoCategoria !== filters.situacao) return false;
    if (filters.statusId && filters.statusId !== 'todos' && r.statusId !== filters.statusId) return false;
    if (filters.vendedorId && filters.vendedorId !== 'todos' && r.vendedorId !== filters.vendedorId) return false;

    if (filters.marketplace === 'sim' && !r.ehMarketplace) return false;
    if (filters.marketplace === 'nao' && r.ehMarketplace) return false;

    if (
      filters.transportadoraBusca?.trim() &&
      !(r.transportadoraNome || '').toLowerCase().includes(filters.transportadoraBusca.trim().toLowerCase())
    ) {
      return false;
    }

    if (filters.comNotaFiscal === 'sim' && !r.possuiNotaFiscal) return false;
    if (filters.comNotaFiscal === 'nao' && r.possuiNotaFiscal) return false;

    if (filters.comVendaEfetivada === 'sim' && !r.notaVendaId) return false;
    if (filters.comVendaEfetivada === 'nao' && Boolean(r.notaVendaId)) return false;

    if (filters.produtoBusca?.trim()) {
      const q = filters.produtoBusca.trim().toLowerCase();
      const hasProd = seed.itens.some(
        (it) => it.codigoInterno.toLowerCase().includes(q) || it.descricao.toLowerCase().includes(q),
      );
      if (!hasProd) return false;
    }

    if (filters.eanBusca?.trim()) {
      const q = filters.eanBusca.trim();
      if (!seed.itens.some((it) => (it.ean || '').includes(q))) return false;
    }

    return true;
  });

  for (const s of filtered) {
    itemsMap.set(`${s.origem}-${s.pedidoOrigemId}`, s.itens);
  }

  const mapped = filtered.map((s) => toPedidoResumo(s, settings));
  const sortBy = filters.sortBy || 'data';
  const dir = filters.sortDir === 'asc' ? 1 : -1;
  mapped.sort((a, b) => {
    if (sortBy === 'valorTotal') return (a.valorTotal - b.valorTotal) * dir;
    if (sortBy === 'numeroPedido') return a.numeroPedido.localeCompare(b.numeroPedido) * dir;
    return a.data.localeCompare(b.data) * dir;
  });

  return { items: mapped, itemsMap };
}

export function getDemoOrderDetail(
  origem: OrigemPedido,
  pedidoOrigemId: number,
  settings: AppSettings,
): PedidoDetalhe | null {
  const seed = DEMO_SEED_ORDERS.find((o) => o.origem === origem && o.pedidoOrigemId === pedidoOrigemId);
  if (!seed) return null;
  const resumo = toPedidoResumo(seed, settings);
  const totalParcelas = seed.pagamentos.length;

  return {
    resumo,
    observacoes: seed.observacao,
    itens: seed.itens,
    pagamentos: seed.pagamentos.map((p, idx) => ({
      pgtoOrigemId: idx + 1,
      origem: seed.origem,
      modalidadeId: p.modalidadeId,
      codigoModalidade: p.codigo,
      descricaoModalidade: p.descricao,
      valorBruto: p.valor,
      valorDesconto: 0,
      valorLiquido: p.valor,
      parcelasTotalPedido: totalParcelas,
      dataVencimento: p.dtVcto,
      pagoNoErp: p.pago,
      situacaoPagamentoLabel: p.pago
        ? p.faturado
          ? 'Fechado no PDV (título faturado)'
          : 'Confirmado'
        : p.faturado
          ? 'Título faturado a vencer'
          : 'Pendente',
      observacaoSemantica:
        seed.origem === 'PRE_VENDA'
          ? 'Na pré-venda, boletos faturados podem permanecer em aberto até a compensação financeira.'
          : 'Na venda efetivada, o indicador refere-se à confirmação da forma de pagamento no fechamento.',
    })),
    cliente: {
      clienteId: seed.clienteId,
      codigo: seed.clienteCodigo,
      nome: seed.clienteNome,
      fantasia: seed.clienteNome,
      cpfCnpj: seed.clienteCpfCnpj,
      inscricaoEstadual: seed.clienteCpfCnpj && seed.clienteCpfCnpj.length === 14 ? '0621234560018' : 'ISENTO',
      pessoaFisica: seed.clienteCpfCnpj ? seed.clienteCpfCnpj.length === 11 : null,
      email: seed.clienteEmail,
      telefone: seed.clienteTelefone,
      logradouro: 'Av. dos Engenheiros',
      numero: '450',
      complemento: 'Galpão 2',
      bairro: 'Castelo',
      cidade: seed.cidade,
      uf: seed.uf,
      cep: '30840-300',
      pontoReferencia: 'Próximo ao anel rodoviário',
      clienteBalcao: seed.clienteId === null,
    },
    documentoFiscal: {
      notaFiscalId: seed.notaFiscalId,
      numero: seed.nfNumero,
      serie: seed.nfSerie,
      dataEmissao: seed.notaFiscalId ? seed.data : null,
      chaveNfe: seed.nfChave,
      situacaoSefazId: seed.notaFiscalId ? 1 : null,
      situacaoSefazDescricao: seed.notaFiscalId ? 'Autorizada o uso da NF-e (Demo)' : null,
      dtCancelamentoNf: null,
      transportadoraNome: seed.transportadoraNome,
      transportadoraCnpj: seed.transportadoraNome ? '17155730000164' : null,
      modalidadeFrete: seed.transportadoraNome ? '0 - Por conta do emitente' : null,
      valorNota: seed.notaFiscalId ? resumo.valorTotal : null,
    },
    historico: {
      origem: seed.origem,
      dataCriacao: seed.data,
      dtAlteracao: seed.dtAlteracao,
      dtAlteracaoDisponivel: seed.origem === 'PRE_VENDA',
      dtCancelamento: seed.dtCancelamento,
      motivoCancelamento: seed.motivoCancelamento,
      preVendaNotaId: seed.preVendaNotaId,
      notaVendaId: seed.notaVendaId,
      notaVendaNumero: seed.notaVendaId ? seed.numeroPedido : null,
      notaVendaSerie: seed.serieVenda,
      notaVendaData: seed.notaVendaId ? seed.dtAlteracao || seed.data : null,
      notaVendaStatusDescricao: seed.notaVendaId ? seed.statusDescricao : null,
      notaVendaCancelada: Boolean(seed.dtCancelamento),
      observacaoConsolidacao:
        seed.origem === 'PRE_VENDA'
          ? seed.notaVendaId
            ? 'Pré-venda da Loja 1 vinculada à venda efetivada sem somatória duplicada.'
            : 'Pré-venda da Loja 1 sem venda efetivada vinculada.'
          : 'Venda direta da Loja 2 (OPD) registrada diretamente no faturamento da loja.',
    },
  };
}
