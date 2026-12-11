import ExcelJS from 'exceljs';
import type { PedidoItem, PedidoResumo } from '../../src/types/erp.ts';

export type ExportScope = 'orders_only' | 'orders_with_items' | 'consolidated_report';
export type ExportFormat = 'xlsx' | 'csv';

function formatCsvValue(val: string | number | boolean | null | undefined): string {
  if (val === null || val === undefined) return '';
  const str = String(val);
  if (/[;"\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function formatDateBr(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });
}

export function generateCsvBuffer(
  orders: PedidoResumo[],
  itemsMap: Map<string, PedidoItem[]>,
  scope: ExportScope,
): Buffer {
  const lines: string[] = [];

  if (scope === 'orders_with_items') {
    const header = [
      'ID_LOGICO',
      'ORIGEM',
      'LOJA',
      'NUMERO_PEDIDO',
      'DATA_HORA',
      'SITUACAO',
      'CLIENTE',
      'CPF_CNPJ',
      'VENDEDOR',
      'MARKETPLACE_ID',
      'NF_NUMERO',
      'CODIGO_PRODUTO',
      'EAN',
      'DESCRICAO_PRODUTO',
      'MARCA',
      'UNIDADE',
      'QTD',
      'VALOR_UNITARIO',
      'DESCONTO_ITEM',
      'TOTAL_ITEM',
    ];
    lines.push(header.join(';'));

    for (const o of orders) {
      const items = itemsMap.get(`${o.origem}-${o.pedidoOrigemId}`) || [];
      if (items.length === 0) {
        lines.push(
          [
            o.idLogico,
            o.origem,
            o.lojaNome,
            `'${o.numeroPedido}`,
            formatDateBr(o.data),
            o.situacaoLabel,
            o.clienteNome,
            o.clienteCpfCnpj ? `'${o.clienteCpfCnpj}` : '',
            o.vendedorNome || '',
            o.marketplaceOrderId || '',
            o.nfNumero || '',
            '',
            '',
            '',
            '',
            '',
            0,
            0,
            0,
            o.valorTotal,
          ]
            .map(formatCsvValue)
            .join(';'),
        );
      } else {
        for (const it of items) {
          lines.push(
            [
              o.idLogico,
              o.origem,
              o.lojaNome,
              `'${o.numeroPedido}`,
              formatDateBr(o.data),
              o.situacaoLabel,
              o.clienteNome,
              o.clienteCpfCnpj ? `'${o.clienteCpfCnpj}` : '',
              o.vendedorNome || '',
              o.marketplaceOrderId || '',
              o.nfNumero || '',
              it.codigoInterno,
              it.ean || '',
              it.descricao,
              it.marca || '',
              it.unidade,
              it.quantidade,
              it.valorUnitario,
              it.desconto,
              it.valorTotal,
            ]
              .map(formatCsvValue)
              .join(';'),
          );
        }
      }
    }
  } else {
    const header = [
      'ID_LOGICO',
      'ORIGEM',
      'LOJA',
      'NUMERO_PEDIDO',
      'DATA_HORA',
      'SITUACAO',
      'STATUS_ERP',
      'CLIENTE',
      'CPF_CNPJ',
      'VENDEDOR',
      'QTD_ITENS',
      'VALOR_TOTAL',
      'VENDA_EFETIVADA_ID',
      'MARKETPLACE',
      'MARKETPLACE_ID',
      'TRANSPORTADORA',
      'SITUACAO_FISCAL',
      'NF_NUMERO',
      'CANCELADO',
    ];
    lines.push(header.join(';'));
    for (const o of orders) {
      lines.push(
        [
          o.idLogico,
          o.origem,
          o.lojaNome,
          o.numeroPedido,
          formatDateBr(o.data),
          o.situacaoLabel,
          `${o.statusCodigo} - ${o.statusDescricao}`,
          o.clienteNome,
          o.clienteCpfCnpj || '',
          o.vendedorNome || '',
          o.quantidadeItens,
          o.valorTotal.toFixed(2).replace('.', ','),
          o.notaVendaId || '',
          o.ehMarketplace ? 'Sim' : 'Não',
          o.marketplaceOrderId || '',
          o.transportadoraNome || '',
          o.situacaoFiscal,
          o.nfNumero || '',
          o.cancelado ? 'Sim' : 'Não',
        ]
          .map(formatCsvValue)
          .join(';'),
      );
    }
  }

  // UTF-8 BOM para abertura correta de acentos e caracteres no Excel PT-BR
  return Buffer.from('\uFEFF' + lines.join('\r\n'), 'utf8');
}

export async function generateExcelBuffer(
  orders: PedidoResumo[],
  itemsMap: Map<string, PedidoItem[]>,
  scope: ExportScope,
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Central de Pedidos — Alternativa & OPD';
  workbook.created = new Date();

  const ordersSheet = workbook.addWorksheet('Pedidos', {
    views: [{ state: 'frozen', ySplit: 1 }],
  });

  ordersSheet.columns = [
    { header: 'ID Lógico', key: 'idLogico', width: 24 },
    { header: 'Origem', key: 'origem', width: 14 },
    { header: 'Loja', key: 'lojaNome', width: 16 },
    { header: 'Nº Pedido', key: 'numeroPedido', width: 18 },
    { header: 'Data', key: 'data', width: 20 },
    { header: 'Situação', key: 'situacaoLabel', width: 22 },
    { header: 'Status ERP', key: 'statusErp', width: 24 },
    { header: 'Cliente', key: 'clienteNome', width: 34 },
    { header: 'CPF / CNPJ', key: 'clienteCpfCnpj', width: 20 },
    { header: 'Vendedor', key: 'vendedorNome', width: 24 },
    { header: 'Qtd. Itens', key: 'quantidadeItens', width: 12 },
    { header: 'Valor Total (R$)', key: 'valorTotal', width: 18 },
    { header: 'Código Venda Efetivada', key: 'notaVendaId', width: 22 },
    { header: 'Marketplace', key: 'marketplace', width: 14 },
    { header: 'Pedido Site ID', key: 'marketplaceOrderId', width: 18 },
    { header: 'Transportadora', key: 'transportadoraNome', width: 26 },
    { header: 'Situação Fiscal', key: 'situacaoFiscal', width: 22 },
    { header: 'Nº NF', key: 'nfNumero', width: 14 },
  ];

  ordersSheet.getRow(1).font = { bold: true };

  for (const o of orders) {
    const row = ordersSheet.addRow({
      idLogico: o.idLogico,
      origem: o.origem,
      lojaNome: o.lojaNome,
      numeroPedido: o.numeroPedido,
      data: new Date(o.data),
      situacaoLabel: o.situacaoLabel,
      statusErp: `${o.statusCodigo} - ${o.statusDescricao}`,
      clienteNome: o.clienteNome,
      clienteCpfCnpj: o.clienteCpfCnpj || '',
      vendedorNome: o.vendedorNome || '',
      quantidadeItens: o.quantidadeItens,
      valorTotal: o.valorTotal,
      notaVendaId: o.notaVendaId ?? '',
      marketplace: o.ehMarketplace ? 'Sim' : 'Não',
      marketplaceOrderId: o.marketplaceOrderId || '',
      transportadoraNome: o.transportadoraNome || '',
      situacaoFiscal: o.situacaoFiscal,
      nfNumero: o.nfNumero || '',
    });

    // Preservar zeros à esquerda em texto explícito
    row.getCell('numeroPedido').numFmt = '@';
    row.getCell('clienteCpfCnpj').numFmt = '@';
    row.getCell('nfNumero').numFmt = '@';
    row.getCell('marketplaceOrderId').numFmt = '@';
    // Data como data real
    row.getCell('data').numFmt = 'dd/mm/yyyy hh:mm';
    // Valores monetários como número real
    row.getCell('valorTotal').numFmt = '#,##0.00';
    row.getCell('quantidadeItens').numFmt = '#,##0';
  }

  if (scope === 'orders_with_items' || scope === 'consolidated_report') {
    const itemsSheet = workbook.addWorksheet('Itens dos Pedidos', {
      views: [{ state: 'frozen', ySplit: 1 }],
    });
    itemsSheet.columns = [
      { header: 'ID Lógico Pedido', key: 'idLogico', width: 24 },
      { header: 'Loja', key: 'lojaNome', width: 16 },
      { header: 'Nº Pedido', key: 'numeroPedido', width: 18 },
      { header: 'Código Produto', key: 'codigoInterno', width: 16 },
      { header: 'EAN', key: 'ean', width: 18 },
      { header: 'Descrição', key: 'descricao', width: 38 },
      { header: 'Marca', key: 'marca', width: 18 },
      { header: 'Unidade', key: 'unidade', width: 10 },
      { header: 'Quantidade', key: 'quantidade', width: 14 },
      { header: 'Valor Unitário', key: 'valorUnitario', width: 16 },
      { header: 'Desconto', key: 'desconto', width: 14 },
      { header: 'Total Item', key: 'valorTotal', width: 16 },
    ];
    itemsSheet.getRow(1).font = { bold: true };

    for (const o of orders) {
      const items = itemsMap.get(`${o.origem}-${o.pedidoOrigemId}`) || [];
      for (const it of items) {
        const r = itemsSheet.addRow({
          idLogico: o.idLogico,
          lojaNome: o.lojaNome,
          numeroPedido: o.numeroPedido,
          codigoInterno: it.codigoInterno,
          ean: it.ean || '',
          descricao: it.descricao,
          marca: it.marca || '',
          unidade: it.unidade,
          quantidade: it.quantidade,
          valorUnitario: it.valorUnitario,
          desconto: it.desconto,
          valorTotal: it.valorTotal,
        });
        r.getCell('numeroPedido').numFmt = '@';
        r.getCell('codigoInterno').numFmt = '@';
        r.getCell('ean').numFmt = '@';
        r.getCell('quantidade').numFmt = '#,##0.###';
        r.getCell('valorUnitario').numFmt = '#,##0.00';
        r.getCell('desconto').numFmt = '#,##0.00';
        r.getCell('valorTotal').numFmt = '#,##0.00';
      }
    }
  }

  if (scope === 'consolidated_report') {
    const summarySheet = workbook.addWorksheet('Resumo Consolidado', {
      views: [{ state: 'frozen', ySplit: 1 }],
    });
    summarySheet.columns = [
      { header: 'Indicador', key: 'indicador', width: 42 },
      { header: 'Valor', key: 'valor', width: 22 },
    ];
    summarySheet.getRow(1).font = { bold: true };

    const valid = orders.filter((o) => !o.cancelado && o.situacaoCategoria !== 'devolvido');
    const totalVal = valid.reduce((acc, o) => acc + o.valorTotal, 0);
    const ticket = valid.length ? totalVal / valid.length : 0;

    const rows: Array<{ indicador: string; valor: number; isCurrency?: boolean }> = [
      { indicador: 'Total de Pedidos Filtrados', valor: orders.length },
      { indicador: 'Pedidos Loja 1 (ALTERNATIVA)', valor: orders.filter((o) => o.lojaId === 1).length },
      { indicador: 'Pedidos Loja 2 (OPD)', valor: orders.filter((o) => o.lojaId === 2).length },
      { indicador: 'Pedidos Cancelados', valor: orders.filter((o) => o.cancelado).length },
      { indicador: 'Pedidos Marketplace / E-commerce', valor: orders.filter((o) => o.ehMarketplace).length },
      { indicador: 'Pedidos com Nota Fiscal', valor: orders.filter((o) => o.possuiNotaFiscal && !o.cancelado).length },
      { indicador: 'Valor Total Válido (R$)', valor: totalVal, isCurrency: true },
      { indicador: 'Ticket Médio Válido (R$)', valor: ticket, isCurrency: true },
    ];

    for (const item of rows) {
      const r = summarySheet.addRow({ indicador: item.indicador, valor: item.valor });
      r.getCell('valor').numFmt = item.isCurrency ? '#,##0.00' : '#,##0';
    }
  }

  const buf = await workbook.xlsx.writeBuffer();
  return Buffer.from(buf);
}
